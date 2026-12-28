import { TABLE_NAMES, TABLES, type TableName } from './schema'
import { emptyDb, pkOf, rows, slug, upsert, type Career, type Database, type LogEntry, type Origem, type Row } from './model'

// Ciclo de vida de uma carreira: criar, abrir temporada nova, trocar de clube ou de treinador.
// Funções puras: recebem um banco e devolvem outro.

export const LOG_LIMIT = 300

export const logged = (career: Career, acao: string, detalhe: string, now = new Date()): Career => ({
  ...career, atualizadaEm: now.toISOString(), log: [{ em: now.toISOString(), acao, detalhe } as LogEntry, ...career.log].slice(0, LOG_LIMIT),
})

export interface NewCareer { nome: string; jogo: string; origem: Origem; clube: string; pais?: string; cor?: string; treinador: string; temporada: string; descricao?: string }

/** "2028/29" ou "2028-2029" → "2028-29". Texto livre vira um identificador simples. */
export const seasonId = (label: string): string => {
  const m = label.trim().match(/^(\d{4})\s*[/\-–]\s*(\d{2}|\d{4})$/)
  return m ? `${m[1]}-${m[2].slice(-2)}` : slug(label).replace(/_/g, '-')
}

export const nextSeasonId = (id: string): string => {
  const m = id.match(/^(\d{4})-(\d{2})$/)
  return m ? `${Number(m[1]) + 1}-${String((Number(m[2]) + 1) % 100).padStart(2, '0')}` : ''
}

const FONTE_MANUAL = { fonte_id: 'MANUAL', descricao: 'Registro digitado na plataforma', localizador: null, tipo: 'Digitação' }

export function newCareer(input: NewCareer, id: string, now = new Date()): Career {
  let db = emptyDb()
  const clube_id = slug(input.clube) || 'clube', treinador_id = slug(input.treinador) || 'treinador'
  db = upsert(db, 'fontes', FONTE_MANUAL)
  db = upsert(db, 'clubes', { clube_id, nome: input.clube.trim(), pais: input.pais?.trim() || null, cor: input.cor || null })
  db = upsert(db, 'treinadores', { treinador_id, nome: input.treinador.trim() })
  db = upsert(db, 'temporadas', { temporada_id: seasonId(input.temporada), clube_id, treinador_id, status: 'ativa', fonte_id: 'MANUAL' })
  const iso = now.toISOString()
  return { id, nome: input.nome.trim(), jogo: input.jogo.trim(), origem: input.origem, descricao: input.descricao?.trim() || undefined, criadaEm: iso, atualizadaEm: iso, db, log: [{ em: iso, acao: 'criação', detalhe: `Carreira criada com ${input.clube.trim()} em ${input.temporada.trim()}.` }] }
}

export interface NewSeason { temporada: string; nome?: string; clube_id: string; treinador_id: string; copiarElencoDe?: string; encerrarAnteriores: boolean }

/**
 * Abre uma temporada. Se pedir, leva o elenco da anterior: mesmos jogadores, um ano mais velhos, com overall,
 * potencial e contrato mantidos como ponto de partida, e os números de jogo em branco (ainda não aconteceram).
 */
export function openSeason(db: Database, input: NewSeason): Database {
  const tid = seasonId(input.temporada)
  if (!tid) throw new Error('Informe a temporada, por exemplo 2028/29.')
  if (rows(db, 'temporadas').some((t) => t.temporada_id === tid)) throw new Error(`A temporada ${tid} já existe nesta carreira.`)
  let next: Database = input.encerrarAnteriores ? { ...db, temporadas: db.temporadas.map((t) => (t.status === 'ativa' ? { ...t, status: 'encerrada' } : t)) } : db
  if (!next.fontes.some((f) => f.fonte_id === 'MANUAL')) next = upsert(next, 'fontes', FONTE_MANUAL)
  next = upsert(next, 'temporadas', { temporada_id: tid, nome: input.nome?.trim() || null, clube_id: input.clube_id, treinador_id: input.treinador_id, status: 'ativa', fonte_id: 'MANUAL' })
  if (input.copiarElencoDe) {
    for (const e of rows(db, 'elenco').filter((x) => x.temporada_id === input.copiarElencoDe && !/emprest|vendid|saiu/i.test(x.situacao ?? ''))) {
      next = upsert(next, 'elenco', {
        elenco_id: `${tid}_${e.jogador_id}`, temporada_id: tid, jogador_id: e.jogador_id, camisa: e.camisa, overall_base: e.overall_base, overall_exibido: e.overall_exibido, potencial: e.potencial,
        idade: e.idade != null ? e.idade + 1 : null, valor_eur: e.valor_eur, salario_eur: e.salario_eur, contrato_fim: e.contrato_fim, fonte_id: 'MANUAL', observacao: `Ponto de partida copiado de ${input.copiarElencoDe}.`,
      })
    }
  }
  return next
}

/** Quem aponta para este registro. Enquanto houver dependentes, ele não pode ser excluído. */
export function dependentsOf(db: Database, table: TableName, id: string): { table: TableName; column: string; count: number }[] {
  const out: { table: TableName; column: string; count: number }[] = []
  for (const t of TABLE_NAMES) for (const col of TABLES[t].columns) {
    if (col.ref !== table) continue
    const count = (db[t] ?? []).filter((r: Row) => String(r[col.name] ?? '') === id).length
    if (count) out.push({ table: t, column: col.name, count })
  }
  return out
}

/** Sugestão de chave para um registro novo, no padrão que o acervo usa em cada tabela. */
export function suggestId(db: Database, table: TableName, draft: Row): string {
  const used = new Set((db[table] ?? []).map((r) => pkOf(table, r)))
  const free = (base: string) => { if (!base) return ''; let id = base, n = 2; while (used.has(id)) id = `${base}_${n++}`; return id }
  const s = (k: string) => (draft[k] == null ? '' : String(draft[k]))
  const numbered = (prefix: string, width: number) => {
    let max = 0
    for (const id of used) { const m = id.match(new RegExp(`^${prefix}(\\d+)$`)); if (m) max = Math.max(max, Number(m[1])) }
    return prefix + String(max + 1).padStart(width, '0')
  }
  const seq = (base: string) => { if (!base.replace(/_/g, '')) return ''; let n = (db[table] ?? []).filter((r) => pkOf(table, r).startsWith(base + '_')).length + 1; let id = `${base}_${String(n).padStart(2, '0')}`; while (used.has(id)) id = `${base}_${String(++n).padStart(2, '0')}`; return id }
  switch (table) {
    case 'clubes': case 'treinadores': case 'jogadores': return free(slug(s('nome')))
    case 'fontes': return free(slug(s('descricao')).toUpperCase().slice(0, 16))
    case 'competicoes': return free(slug(s('nome')).split('_').map((w) => w[0]).join('').toUpperCase())
    case 'temporadas': return free(seasonId(s('nome')))
    case 'campanhas': return s('temporada_id') && s('competicao_id') ? free(`${s('temporada_id')}_${s('competicao_id')}`) : ''
    case 'elenco': return s('temporada_id') && s('jogador_id') ? free(`${s('temporada_id')}_${s('jogador_id')}`) : ''
    case 'estatisticas_competicao': return s('temporada_id') && s('competicao_id') && s('jogador_id') ? free(`${s('temporada_id')}_${s('competicao_id')}_${s('jogador_id')}`) : ''
    case 'partidas': case 'confrontos': case 'classificacao': case 'rankings': return s('temporada_id') && s('competicao_id') ? seq(`${s('temporada_id')}_${s('competicao_id')}`) : ''
    case 'boletins': return s('temporada_id') ? seq(`${s('temporada_id')}_B`) : ''
    case 'objetivos': return s('temporada_id') ? seq(`${s('temporada_id')}_O`) : ''
    case 'escalacoes': return s('partida_id') && s('jogador_id') ? free(`${s('partida_id')}_E_${s('jogador_id')}`) : ''
    case 'notas': return s('partida_id') && s('jogador_id') ? free(`${s('partida_id')}_${s('jogador_id')}`) : ''
    case 'eventos': return numbered('EV', 4)
    case 'metricas_partida': return numbered('MP', 3)
    case 'transferencias': return numbered('TR', 3)
    case 'lesoes': return numbered('L', 3)
    case 'premios': return numbered('PR', 3)
  }
}
