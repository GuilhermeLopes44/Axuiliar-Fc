import { unzipSync, strFromU8 } from 'fflate'
import readExcelFile from 'read-excel-file/universal'
import type { SqlJsStatic } from 'sql.js'
import { TABLE_NAMES, TABLES, guessTable, headerKey, isTableName, type TableName } from '../domain/schema'
import { mapHeaders, type RawTables } from '../domain/importPlan'

// Leitores de arquivo. Cada um devolve a mesma coisa: linhas cruas por tabela e avisos sobre o que não coube.
// Nenhum deles valida conteúdo: isso é trabalho do plano de importação, no domínio.

export interface ReadResult {
  tables: RawTables
  notes: string[]
  /** Presente quando o arquivo é um pacote de carreira ou um backup, com os dados de identificação. */
  carreira?: { nome?: string; jogo?: string; origem?: string; descricao?: string }
  backup?: unknown[]
}

type Records = Record<string, unknown>[]

/** Texto delimitado (vírgula, ponto e vírgula ou tabulação) → linhas de células, respeitando aspas. */
export function parseDelimited(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '')
  const head = src.slice(0, src.indexOf('\n') < 0 ? src.length : src.indexOf('\n'))
  const count = (ch: string) => head.split(ch).length - 1
  const sep = count('\t') > 0 ? '\t' : count(';') > count(',') ? ';' : ','
  const out: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === sep) { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some((c) => c.trim() !== '')) out.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c.trim() !== '')) out.push(row)
  return out
}

const toRecords = (grid: unknown[][]): Records => {
  const [head, ...body] = grid
  const headers = (head ?? []).map((h) => String(h ?? '').trim())
  return body.filter((r) => r.some((c) => c != null && String(c).trim() !== '')).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? null]).filter(([h]) => h !== '')))
}

/** O nome de uma aba, arquivo ou tabela SQL corresponde a qual tabela do esquema? */
export function tableFromName(name: string): TableName | undefined {
  const key = headerKey(name.replace(/\.[a-z0-9]+$/i, '').split(/[\\/]/).pop() ?? '')
  if (isTableName(key)) return key
  return TABLE_NAMES.find((t) => headerKey(TABLES[t].label) === key) ?? ({ estatisticas: 'estatisticas_competicao', metricas: 'metricas_partida', estat: 'estatisticas_competicao' } as Record<string, TableName>)[key]
}

function addTable(out: ReadResult, label: string, records: Records, hint?: TableName) {
  if (records.length === 0) return
  const table = hint ?? guessTable(Object.keys(records[0]))
  if (!table) { out.notes.push(`"${label}": não reconheci a tabela pelos cabeçalhos (${Object.keys(records[0]).slice(0, 5).join(', ')}…).`); return }
  const { rows, desconhecidas } = mapHeaders(table, records)
  if (desconhecidas.length) out.notes.push(`${TABLES[table].label}: colunas ignoradas por não existirem no esquema: ${desconhecidas.join(', ')}.`)
  out.tables[table] = [...(out.tables[table] ?? []), ...rows]
}

export function readCsv(text: string, name = 'arquivo.csv', hint?: TableName): ReadResult {
  const out: ReadResult = { tables: {}, notes: [] }
  addTable(out, name, toRecords(parseDelimited(text)), hint ?? tableFromName(name))
  return out
}

export function readJson(text: string, name = 'arquivo.json', hint?: TableName): ReadResult {
  const out: ReadResult = { tables: {}, notes: [] }
  let data: unknown
  try { data = JSON.parse(text) } catch { throw new Error('O arquivo não é um JSON válido.') }
  if (Array.isArray(data)) { addTable(out, name, data as Records, hint ?? tableFromName(name)); return out }
  const obj = data as Record<string, unknown>
  if (obj && Array.isArray(obj.carreiras)) return { tables: {}, notes: [], backup: obj.carreiras as unknown[] }
  const tabelas = (obj?.tabelas ?? obj) as Record<string, unknown>
  if (obj?.carreira && typeof obj.carreira === 'object') out.carreira = obj.carreira as ReadResult['carreira']
  let found = false
  for (const [key, value] of Object.entries(tabelas ?? {})) {
    if (!Array.isArray(value)) continue
    const table = tableFromName(key)
    if (!table) { out.notes.push(`"${key}" não é uma tabela conhecida e foi ignorada.`); continue }
    found = true
    addTable(out, key, value as Records, table)
  }
  if (!found && out.notes.length === 0) throw new Error('O JSON não tem tabelas reconhecíveis. Use o formato de exportação da plataforma ou um array de linhas.')
  return out
}

export async function readXlsx(data: Blob | ArrayBuffer | Uint8Array): Promise<ReadResult> {
  const out: ReadResult = { tables: {}, notes: [] }
  const sheets = (await readExcelFile(data as Blob, { worker: false } as never)) as unknown as { sheet: string; data: unknown[][] }[]
  for (const s of sheets) {
    const grid = s.data.map((r) => r.map((c) => (c instanceof Date ? c.toISOString().slice(0, 10) : c)))
    const records = toRecords(grid)
    if (records.length === 0) continue
    addTable(out, `aba ${s.sheet}`, records, tableFromName(s.sheet))
  }
  if (Object.keys(out.tables).length === 0 && out.notes.length === 0) out.notes.push('A planilha não tem abas com dados.')
  return out
}

export function readSqlite(SQL: SqlJsStatic, bytes: Uint8Array): ReadResult {
  const out: ReadResult = { tables: {}, notes: [] }
  const sqlite = new SQL.Database(bytes)
  try {
    const names = (sqlite.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")[0]?.values ?? []).map((v) => String(v[0]))
    for (const name of names) {
      const table = tableFromName(name)
      if (!table) { out.notes.push(`Tabela "${name}" do SQLite não existe no esquema e foi ignorada.`); continue }
      const res = sqlite.exec(`SELECT * FROM "${name.replace(/"/g, '""')}"`)[0]
      if (!res) continue
      addTable(out, name, res.values.map((v) => Object.fromEntries(res.columns.map((c, i) => [c, v[i] as unknown]))), table)
    }
  } finally { sqlite.close() }
  return out
}

const merge = (into: ReadResult, from: ReadResult) => {
  for (const [t, list] of Object.entries(from.tables)) into.tables[t as TableName] = [...(into.tables[t as TableName] ?? []), ...(list ?? [])]
  into.notes.push(...from.notes)
  into.carreira ??= from.carreira
}

/** Pacote .zip com um arquivo por tabela (CSV ou JSON), como o acervo original é distribuído. */
export function readZip(bytes: Uint8Array): ReadResult {
  const out: ReadResult = { tables: {}, notes: [] }
  const files = unzipSync(bytes)
  const names = Object.keys(files).filter((n) => !n.endsWith('/') && !n.includes('__MACOSX'))
  const jsonPackage = names.find((n) => /\.json$/i.test(n))
  const csvs = names.filter((n) => /\.(csv|tsv|txt)$/i.test(n) && tableFromName(n))
  if (csvs.length) for (const n of csvs) merge(out, readCsv(strFromU8(files[n]), n))
  else if (jsonPackage) merge(out, readJson(strFromU8(files[jsonPackage]), jsonPackage))
  else out.notes.push('O .zip não tem arquivos CSV com nome de tabela nem um JSON de pacote.')
  return out
}

export type FileKind = 'csv' | 'json' | 'xlsx' | 'sqlite' | 'zip'

export function kindOf(name: string, head: Uint8Array): FileKind | undefined {
  const ext = name.toLowerCase().split('.').pop() ?? ''
  const magic = String.fromCharCode(...head.slice(0, 15))
  if (magic.startsWith('SQLite format 3')) return 'sqlite'
  if (head[0] === 0x50 && head[1] === 0x4b) return ext === 'xlsx' || ext === 'xlsm' ? 'xlsx' : ext === 'zip' ? 'zip' : 'xlsx'
  if (['sqlite', 'sqlite3', 'db'].includes(ext)) return 'sqlite'
  if (ext === 'json') return 'json'
  if (['csv', 'tsv', 'txt'].includes(ext)) return 'csv'
  const first = new TextDecoder().decode(head.slice(0, 40)).trimStart()[0]
  return first === '{' || first === '[' ? 'json' : first ? 'csv' : undefined
}

/** Lê qualquer um dos formatos aceitos. O SQLite só é carregado quando o arquivo pede. */
export async function readFile(name: string, bytes: Uint8Array, opts: { hint?: TableName; sql?: () => Promise<SqlJsStatic> } = {}): Promise<ReadResult & { kind: FileKind }> {
  const kind = kindOf(name, bytes)
  if (!kind) throw new Error('Formato não reconhecido. Use CSV, JSON, Excel (.xlsx), SQLite ou um .zip com CSVs.')
  // Dentro do Claude o banco SQLite é baixado em um .zip: abre o banco que está lá dentro.
  if (kind === 'zip') {
    const inner = Object.entries(unzipSync(bytes, { filter: (f) => /\.(sqlite3?|db)$/i.test(f.name) && !f.name.includes('__MACOSX') }))[0]
    if (inner) return readFile(inner[0], inner[1], opts)
  }
  const text = () => new TextDecoder('utf-8').decode(bytes)
  if (kind === 'csv') return { ...readCsv(text(), name, opts.hint), kind }
  if (kind === 'json') return { ...readJson(text(), name, opts.hint), kind }
  if (kind === 'xlsx') return { ...(await readXlsx(bytes)), kind }
  if (kind === 'zip') return { ...readZip(bytes), kind }
  if (!opts.sql) throw new Error('Leitor de SQLite indisponível neste ambiente.')
  return { ...readSqlite(await opts.sql(), bytes), kind }
}
