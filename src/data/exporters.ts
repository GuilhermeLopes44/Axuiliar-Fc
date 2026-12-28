import { strToU8, zipSync } from 'fflate'
import writeExcelFile from 'write-excel-file/universal'
import type { SqlJsStatic } from 'sql.js'
import { TABLE_NAMES, TABLES, type Column, type TableName } from '../domain/schema'
import type { Career, Database, Row, Value } from '../domain/model'

// Exportadores. Todos escrevem o esquema completo, com os mesmos nomes de tabela e coluna, para que
// o arquivo exportado entre de volta pela importação sem perder nada.

export const PACKAGE_FORMAT = 'auxiliar-fc/pacote'
export const BACKUP_FORMAT = 'auxiliar-fc/backup'
export const FORMAT_VERSION = 2

export interface PackageFile {
  formato: typeof PACKAGE_FORMAT
  versao: number
  exportadoEm?: string
  carreira: { id?: string; nome: string; jogo: string; origem: string; descricao?: string }
  tabelas: Record<TableName, Row[]>
}

const ordered = (db: Database) => Object.fromEntries(TABLE_NAMES.map((t) => [t, (db[t] ?? []).map((r) => Object.fromEntries(TABLES[t].columns.map((c) => [c.name, r[c.name] ?? null])))])) as Record<TableName, Row[]>

export function toPackage(career: Career, now = new Date()): PackageFile {
  return { formato: PACKAGE_FORMAT, versao: FORMAT_VERSION, exportadoEm: now.toISOString(), carreira: { id: career.id, nome: career.nome, jogo: career.jogo, origem: career.origem, descricao: career.descricao }, tabelas: ordered(career.db) }
}

export const toJson = (career: Career): string => JSON.stringify(toPackage(career), null, 1)

export const toBackup = (careers: Career[], now = new Date()): string =>
  JSON.stringify({ formato: BACKUP_FORMAT, versao: FORMAT_VERSION, exportadoEm: now.toISOString(), carreiras: careers.map((c) => ({ ...c, db: ordered(c.db) })) })

const csvCell = (v: Value): string => {
  if (v == null) return ''
  const s = String(v)
  return /[",\n\r;]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s
}

/** Uma tabela em CSV: vírgula como separador, ponto decimal, célula vazia para o que não foi informado. */
export function toCsv(table: TableName, list: Row[]): string {
  const cols = TABLES[table].columns
  return [cols.map((c) => c.name).join(','), ...list.map((r) => cols.map((c) => csvCell(r[c.name] ?? null)).join(','))].join('\r\n') + '\r\n'
}

/** Um .zip com um CSV por tabela e o pacote JSON completo. */
export function toCsvZip(career: Career): Uint8Array {
  const files: Record<string, Uint8Array> = { 'pacote.json': strToU8(toJson(career)) }
  for (const t of TABLE_NAMES) files[`${t}.csv`] = strToU8('\uFEFF' + toCsv(t, career.db[t] ?? []))
  return zipSync(files, { level: 6 })
}

const sqlType = (c: Column) => (c.type === 'num' ? 'REAL' : c.type === 'int' || c.type === 'money' || c.type === 'bool01' ? 'INTEGER' : 'TEXT')
const sqlValue = (v: Value) => (v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`)

export function toSchemaSql(): string {
  return TABLE_NAMES.map((t) => {
    const def = TABLES[t]
    const cols = def.columns.map((c) => `  "${c.name}" ${sqlType(c)}${c.name === def.pk ? ' PRIMARY KEY' : c.required ? ' NOT NULL' : ''}${c.ref ? ` REFERENCES "${c.ref}"("${TABLES[c.ref].pk}")` : ''}`)
    return `CREATE TABLE "${t}" (\n${cols.join(',\n')}\n);`
  }).join('\n\n')
}

/** Script SQL completo (esquema + dados), aceito por SQLite e fácil de adaptar a outros bancos. */
export function toSql(db: Database): string {
  const inserts = TABLE_NAMES.flatMap((t) => (db[t] ?? []).map((r) => `INSERT INTO "${t}" (${TABLES[t].columns.map((c) => `"${c.name}"`).join(', ')}) VALUES (${TABLES[t].columns.map((c) => sqlValue(r[c.name] ?? null)).join(', ')});`))
  return `PRAGMA foreign_keys = ON;\nBEGIN;\n\n${toSchemaSql()}\n\n${inserts.join('\n')}\n\nCOMMIT;\n`
}

export function toSqlite(SQL: SqlJsStatic, db: Database): Uint8Array {
  const sqlite = new SQL.Database()
  try { sqlite.run(toSql(db)); return sqlite.export() } finally { sqlite.close() }
}

/** Planilha com uma aba por tabela. Abas vazias saem só com o cabeçalho, para servir de modelo. */
export async function toXlsx(db: Database): Promise<Blob> {
  const sheets = TABLE_NAMES.map((t) => ({ sheet: t, stickyRowsCount: 1, data: [TABLES[t].columns.map((c) => ({ value: c.name, fontWeight: 'bold' as const })), ...(db[t] ?? []).map((r) => TABLES[t].columns.map((c) => r[c.name] ?? null))] }))
  return (writeExcelFile(sheets as never, { worker: false } as never) as unknown as { toBlob(): Promise<Blob> }).toBlob()
}
