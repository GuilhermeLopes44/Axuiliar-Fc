import { TABLE_NAMES, TABLES, headerKey, matchColumn, type TableName } from './schema'
import { pkOf, shape, slug, type Database, type Row } from './model'
import { checkDb, coerceRow, errorsOf, type Issue } from './integrity'

// Importação em duas etapas: primeiro um plano (o que entraria, o que seria recusado e por quê),
// depois a aplicação. Nada muda no banco até o usuário aceitar o plano.

export type RawTables = Partial<Record<TableName, Record<string, unknown>[]>>
export type ImportMode = 'mesclar' | 'so_novos' | 'substituir'

export const MODE_LABEL: Record<ImportMode, string> = {
  mesclar: 'Mesclar: incluir os novos e atualizar os que mudaram',
  so_novos: 'Só novos: incluir o que não existe e manter o resto como está',
  substituir: 'Substituir: trocar por completo as tabelas que vieram no arquivo',
}

export interface PlanProblem { level: 'erro' | 'aviso'; table: TableName; linha: number; id?: string; message: string }
export interface PlanTable { table: TableName; total: number; novos: number; atualizados: number; identicos: number; ignorados: number; invalidos: number; removidos: number }
export interface ImportPlan {
  mode: ImportMode
  tables: PlanTable[]
  problems: PlanProblem[]
  /** Como o banco fica se o plano for aplicado. */
  result: Database
  /** Erros de integridade que não existiam antes e passariam a existir. Com algum, o plano fica bloqueado. */
  novosErros: Issue[]
  mudancas: number
}

/** Troca os cabeçalhos do arquivo pelos nomes de coluna do esquema; devolve também os que não foram reconhecidos. */
export function mapHeaders(table: TableName, records: Record<string, unknown>[]): { rows: Record<string, unknown>[]; desconhecidas: string[] } {
  const headers = [...new Set(records.flatMap((r) => Object.keys(r)))]
  const map = new Map(headers.map((h) => [h, matchColumn(table, h)]))
  const rows = records.map((r) => {
    const out: Record<string, unknown> = {}
    for (const [h, v] of Object.entries(r)) { const col = map.get(h); if (col && out[col] == null) out[col] = v }
    return out
  })
  return { rows, desconhecidas: headers.filter((h) => !map.get(h) && headerKey(h) !== '') }
}

const isAdversario = (v: unknown) => /advers|oponent|opponent|rival/.test(headerKey(String(v ?? '')))

/**
 * Compatibilidade com o acervo original: aceita temporadas com o nome do treinador ou do clube em vez do ID
 * (criando o cadastro que faltar) e o lado dos eventos escrito com o nome do time.
 */
export function applyCompat(raw: RawTables, db: Database): RawTables {
  const out: RawTables = { ...raw }
  const ensure = (table: 'treinadores' | 'clubes', pkCol: string, value: unknown): string | null => {
    const text = String(value ?? '').trim()
    if (!text) return null
    const all = [...(db[table] ?? []), ...((out[table] ?? []) as Row[])]
    const hit = all.find((r) => String(r[pkCol]) === text) ?? all.find((r) => slug(String(r.nome ?? '')) === slug(text))
    if (hit) return String(hit[pkCol])
    const id = slug(text)
    out[table] = [...(out[table] ?? []), { [pkCol]: id, nome: text }]
    return id
  }
  if (out.temporadas) out.temporadas = out.temporadas.map((r) => ({ ...r, treinador_id: ensure('treinadores', 'treinador_id', r.treinador_id), clube_id: ensure('clubes', 'clube_id', r.clube_id) }))
  for (const t of ['eventos', 'metricas_partida'] as const) {
    if (out[t]) out[t] = out[t]!.map((r) => (r.lado == null || r.lado === '' ? r : { ...r, lado: isAdversario(r.lado) ? 'adversario' : 'clube' }))
  }
  return out
}

const same = (table: TableName, a: Row, b: Row) => JSON.stringify(shape(table, a)) === JSON.stringify(shape(table, b))
const issueKey = (i: Issue) => `${i.table}|${i.id}|${i.column}|${i.code}`

export function planImport(db: Database, input: RawTables, mode: ImportMode): ImportPlan {
  const raw = applyCompat(input, db)
  const result: Database = { ...db }
  const problems: PlanProblem[] = []
  const tables: PlanTable[] = []
  const ids = Object.fromEntries(TABLE_NAMES.map((t) => [t, new Set((db[t] ?? []).map((r) => pkOf(t, r)))])) as Record<TableName, Set<string>>

  for (const table of TABLE_NAMES) {
    const records = raw[table]
    if (!records) continue
    const def = TABLES[table]
    const base = mode === 'substituir' ? [] : db[table] ?? []
    const current = new Map(base.map((r) => [pkOf(table, r), r]))
    const before = new Map((db[table] ?? []).map((r) => [pkOf(table, r), r]))
    const natural = new Map<string, string>()
    const naturalKey = (r: Row) => (def.natural && def.natural.every((k) => r[k] != null) ? def.natural.map((k) => headerKey(String(r[k]))).join('|') : undefined)
    for (const r of base) { const k = naturalKey(r); if (k) natural.set(k, pkOf(table, r)) }
    const seen = new Set<string>()
    const stat: PlanTable = { table, total: records.length, novos: 0, atualizados: 0, identicos: 0, ignorados: 0, invalidos: 0, removidos: 0 }

    records.forEach((record, i) => {
      const linha = i + 1
      // Arquivo parcial só mexe nas colunas que trouxe: o resto do registro existente fica como está.
      const known = mode === 'so_novos' ? undefined : current.get(String(record[def.pk] ?? '').trim())
      const { row, errors } = coerceRow(table, known ? { ...known, ...record } : record)
      const id = pkOf(table, row)
      const fail = (message: string) => { stat.invalidos++; problems.push({ level: 'erro', table, linha, id: id || undefined, message }) }
      if (errors.length) return fail(errors.map((e) => `${e.column}: ${e.message}`).join('; '))
      if (seen.has(id)) return fail(`${def.pk} "${id}" aparece mais de uma vez no arquivo`)
      for (const col of def.columns) {
        const v = row[col.name]
        if (col.ref && v != null && !ids[col.ref].has(String(v))) return fail(`${col.label}: "${v}" não existe em ${TABLES[col.ref].label}`)
      }
      seen.add(id)
      const existing = current.get(id)
      const old = before.get(id)
      if (existing && mode === 'so_novos') { stat.ignorados++; return }
      if (old && same(table, old, row)) stat.identicos++
      else if (old) stat.atualizados++
      else {
        stat.novos++
        const k = naturalKey(row)
        const twin = k ? natural.get(k) : undefined
        if (twin && twin !== id) problems.push({ level: 'aviso', table, linha, id, message: `parece o mesmo registro de "${twin}" (mesmo ${def.natural!.join(' + ')})` })
        if (k) natural.set(k, id)
      }
      current.set(id, row)
    })
    if (mode === 'substituir') stat.removidos = [...before.keys()].filter((id) => !current.has(id)).length
    result[table] = [...current.values()]
    ids[table] = new Set(current.keys())
    tables.push(stat)
  }

  const had = new Set(errorsOf(checkDb(db)).map(issueKey))
  const novosErros = errorsOf(checkDb(result)).filter((i) => !had.has(issueKey(i)))
  return { mode, tables, problems, result, novosErros, mudancas: tables.reduce((n, t) => n + t.novos + t.atualizados + t.removidos, 0) }
}
