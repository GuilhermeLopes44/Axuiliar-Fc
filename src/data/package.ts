import { TABLE_NAMES, isTableName } from '../domain/schema'
import { emptyDb, type Career, type Database, type Row } from '../domain/model'
import { planImport, type ImportPlan } from '../domain/importPlan'
import { readJson, type ReadResult } from './readers'
import { uid } from '../domain/format'

// Um pacote é uma carreira inteira em um arquivo. Ele entra pelo mesmo plano de importação que qualquer
// outro arquivo, partindo de um banco vazio: se tiver erro de integridade, a carreira não é criada.

export interface Opened { career: Career; plan: ImportPlan; notes: string[] }

export function careerFromRead(read: ReadResult, fallbackName: string, now = new Date()): Opened {
  const plan = planImport(emptyDb(), read.tables, 'mesclar')
  if (plan.novosErros.length) throw new Error(`O arquivo tem ${plan.novosErros.length} erro(s) de integridade (por exemplo: ${plan.novosErros[0].message}). Corrija o arquivo ou importe as tabelas pela Central de dados.`)
  if (plan.mudancas === 0) throw new Error('O arquivo não tem registros válidos.')
  const meta = read.carreira ?? {}
  const iso = now.toISOString()
  const id = typeof (meta as { id?: unknown }).id === 'string' ? (meta as { id: string }).id : uid()
  const recusadas = plan.problems.filter((p) => p.level === 'erro').length
  return {
    plan, notes: read.notes,
    career: {
      id, nome: meta.nome?.trim() || fallbackName, jogo: meta.jogo?.trim() || 'EA SPORTS FC', origem: meta.origem === 'teste' ? 'teste' : 'save', descricao: meta.descricao?.trim() || undefined,
      criadaEm: iso, atualizadaEm: iso, db: plan.result,
      log: [{ em: iso, acao: 'importação', detalhe: `Carreira criada a partir de "${fallbackName}": ${plan.mudancas} registros${recusadas ? `, ${recusadas} linhas recusadas` : ''}.` }],
    },
  }
}

export interface ShelfItem { file: string; nome: string; origem?: string; descricao?: string }

/** Carreiras que acompanham o app (pasta public/careers). Devolve lista vazia se não houver. */
export async function shelf(): Promise<ShelfItem[]> {
  try {
    const res = await fetch('./careers/index.json', { cache: 'no-cache' })
    if (!res.ok) return []
    const list = (await res.json()) as unknown
    return Array.isArray(list) ? list.filter((x): x is ShelfItem => !!x && typeof x.file === 'string' && /^[\w.-]+\.json$/.test(x.file) && typeof x.nome === 'string') : []
  } catch { return [] }
}

export async function openShelf(item: ShelfItem): Promise<Opened> {
  const res = await fetch(`./careers/${item.file}`, { cache: 'no-cache' })
  if (!res.ok) throw new Error('Não consegui baixar o acervo.')
  return careerFromRead(readJson(await res.text(), item.file), item.nome)
}

/** Carreiras de um arquivo de backup, com as tabelas conferidas. Carreira com erro de integridade é recusada. */
export function careersFromBackup(list: unknown[]): { careers: Career[]; recusadas: string[] } {
  const careers: Career[] = [], recusadas: string[] = []
  for (const item of list) {
    const c = item as Partial<Career> & { db?: Record<string, unknown> }
    if (!c || typeof c.nome !== 'string' || !c.db) { recusadas.push('(carreira sem nome ou sem tabelas)'); continue }
    const raw: Record<string, Row[]> = {}
    for (const [k, v] of Object.entries(c.db)) if (isTableName(k) && Array.isArray(v)) raw[k] = v as Row[]
    const plan = planImport(emptyDb(), raw, 'mesclar')
    if (plan.novosErros.length || plan.problems.some((p) => p.level === 'erro')) { recusadas.push(c.nome); continue }
    const db: Database = plan.result
    careers.push({ id: typeof c.id === 'string' ? c.id : uid(), nome: c.nome, jogo: c.jogo ?? '', origem: c.origem === 'teste' ? 'teste' : 'save', descricao: c.descricao, criadaEm: c.criadaEm ?? new Date().toISOString(), atualizadaEm: c.atualizadaEm ?? new Date().toISOString(), db, log: Array.isArray(c.log) ? c.log : [], leituras: c.leituras })
  }
  return { careers, recusadas }
}

export const tableCount = (db: Database): number => TABLE_NAMES.filter((t) => (db[t] ?? []).length > 0).length
