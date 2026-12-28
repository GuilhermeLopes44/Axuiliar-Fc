import { TABLE_NAMES, TABLES, type TableName } from './schema'
import { byId, rows, type Database } from './model'

// Auditoria de cobertura: confronta os totais oficiais de cada campanha (o "controle") com o que o
// registro de partidas consegue somar (o "log"). Diferença não é erro: é partida que falta registrar.

export type CoverageState = 'Conciliado' | 'Cobertura parcial' | 'Sem total de referência' | 'Divergente'

export interface CoverageRow {
  campanha_id: string
  temporada_id: string
  competicao_id: string
  controle: { jogos: number | null; gols_pro: number | null; gols_contra: number | null; vitorias: number | null }
  log: { jogos: number; gols_pro: number; gols_contra: number; vitorias: number; registradas: number; inferidas: number; semPlacar: number }
  estado: CoverageState
}

export function coverage(db: Database): CoverageRow[] {
  const partidas = rows(db, 'partidas')
  return rows(db, 'campanhas').map((c) => {
    const all = partidas.filter((p) => p.temporada_id === c.temporada_id && p.competicao_id === c.competicao_id)
    const scored = all.filter((p) => p.gols_pro != null && p.gols_contra != null)
    const log = {
      jogos: scored.length,
      gols_pro: scored.reduce((n, p) => n + (p.gols_pro ?? 0), 0),
      gols_contra: scored.reduce((n, p) => n + (p.gols_contra ?? 0), 0),
      vitorias: scored.filter((p) => p.resultado === 'V').length,
      registradas: all.length,
      inferidas: all.filter((p) => p.qualidade_placar === 'Inferido').length,
      semPlacar: all.length - scored.length,
    }
    const controle = { jogos: c.jogos, gols_pro: c.gols_pro, gols_contra: c.gols_contra, vitorias: c.vitorias }
    const pairs: [number | null, number][] = [[c.jogos, log.jogos], [c.gols_pro, log.gols_pro], [c.gols_contra, log.gols_contra], [c.vitorias, log.vitorias]]
    const estado: CoverageState = pairs.every(([a]) => a == null) ? 'Sem total de referência'
      : pairs.some(([a, b]) => a != null && b > a) ? 'Divergente'
      : pairs.every(([a, b]) => a == null || a === b) ? 'Conciliado' : 'Cobertura parcial'
    return { campanha_id: c.campanha_id, temporada_id: c.temporada_id, competicao_id: c.competicao_id, controle, log, estado }
  })
}

export interface SourceUse { fonte_id: string; descricao: string; tipo: string | null; total: number; porTabela: Partial<Record<TableName, number>> }

/** Quantos registros cada fonte sustenta, e quantos não citam fonte nenhuma. */
export function provenance(db: Database): { fontes: SourceUse[]; semFonte: Partial<Record<TableName, number>>; totalSemFonte: number } {
  const fontes = byId(db, 'fontes')
  const use = new Map<string, SourceUse>()
  for (const f of fontes.values()) use.set(f.fonte_id, { fonte_id: f.fonte_id, descricao: f.descricao, tipo: f.tipo, total: 0, porTabela: {} })
  const semFonte: Partial<Record<TableName, number>> = {}
  let totalSemFonte = 0
  for (const t of TABLE_NAMES) {
    if (!TABLES[t].columns.some((c) => c.name === 'fonte_id')) continue
    for (const r of db[t] ?? []) {
      const u = r.fonte_id == null ? undefined : use.get(String(r.fonte_id))
      if (u) { u.total++; u.porTabela[t] = (u.porTabela[t] ?? 0) + 1 }
      else { semFonte[t] = (semFonte[t] ?? 0) + 1; totalSemFonte++ }
    }
  }
  return { fontes: [...use.values()].sort((a, b) => b.total - a.total), semFonte, totalSemFonte }
}

export interface FillRow { table: TableName; linhas: number; preenchimento: number; colunasVazias: { column: string; label: string; vazias: number }[] }

/** Quanto de cada tabela está preenchido, e em que colunas estão os vazios. */
export function fillReport(db: Database): FillRow[] {
  return TABLE_NAMES.filter((t) => (db[t] ?? []).length > 0).map((t) => {
    const list = db[t]
    const cols = TABLES[t].columns.filter((c) => c.name !== 'observacao')
    const colunasVazias = cols.map((c) => ({ column: c.name, label: c.label, vazias: list.filter((r) => r[c.name] == null).length })).filter((x) => x.vazias > 0).sort((a, b) => b.vazias - a.vazias)
    const cells = list.length * cols.length
    return { table: t, linhas: list.length, preenchimento: cells ? 1 - colunasVazias.reduce((n, x) => n + x.vazias, 0) / cells : 1, colunasVazias }
  })
}
