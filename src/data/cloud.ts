import { useSyncExternalStore } from 'react'
import { TABLE_NAMES, isTableName } from '../domain/schema'
import { emptyDb, type Career, type Row } from '../domain/model'
import { seasonsOf } from '../domain/analytics'
import { claudeApi } from './platform'
import { useStore } from './store'

// Sincronização com o banco do artefato no Claude, quando o app está aberto lá. Estrutura:
//   carreiras/<carreira>                   identificação, registro de alterações e leituras da IA
//   carreiras/<carreira>/tabelas/<tabela>  todas as linhas de uma tabela
// Um documento por tabela mantém cada gravação pequena: editar uma partida regrava só "partidas".
// A coleção "careers", usada pela primeira versão do app, não é lida nem apagada.

export type CloudStatus = 'navegador' | 'conectando' | 'conta' | 'falhou'

interface Snap { id: string; data(): Record<string, unknown> | undefined }
interface QuerySnap { docs: Snap[]; metadata: { fromCache: boolean } }
interface Db {
  doc(path: string): { set(data: Record<string, unknown>): Promise<void>; delete(): Promise<void> }
  collection(path: string): { get(): Promise<QuerySnap> }
}

let status: CloudStatus = 'navegador'
const listeners = new Set<() => void>()
const setStatus = (s: CloudStatus) => { status = s; listeners.forEach((l) => l()) }
export const useCloudStatus = (): CloudStatus => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => status)

const ROOT = 'carreiras'
const safe = (id: string) => id.replace(/[^A-Za-z0-9_.~:@+-]/g, '_')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Caminho → conteúdo de tudo que deve existir na conta para estas carreiras. */
export function docsOf(careers: Career[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const c of careers) {
    const { db, ...meta } = c
    out.set(`${ROOT}/${safe(c.id)}`, JSON.stringify({ ...meta, formato: 2 }))
    for (const t of TABLE_NAMES) if ((db[t] ?? []).length) out.set(`${ROOT}/${safe(c.id)}/tabelas/${t}`, JSON.stringify({ linhas: db[t] }))
  }
  return out
}

/** Lê tudo. undefined = a conta ainda não respondeu de verdade (cópia em cache não conta). */
async function readAll(db: Db): Promise<Career[] | undefined> {
  const snap = await db.collection(ROOT).get()
  if (snap.metadata.fromCache) return undefined
  const out: Career[] = []
  for (const d of snap.docs) {
    const meta = d.data() as (Partial<Career> & { formato?: number }) | undefined
    if (!meta || meta.formato !== 2 || typeof meta.nome !== 'string') continue
    const tables = await db.collection(`${ROOT}/${d.id}/tabelas`).get()
    if (tables.metadata.fromCache) return undefined
    const data = emptyDb()
    for (const t of tables.docs) { const linhas = t.data()?.linhas; if (isTableName(t.id) && Array.isArray(linhas)) data[t.id] = linhas as Row[] }
    out.push({ id: meta.id ?? d.id, nome: meta.nome, jogo: meta.jogo ?? '', origem: meta.origem === 'teste' ? 'teste' : 'save', descricao: meta.descricao, criadaEm: meta.criadaEm ?? '', atualizadaEm: meta.atualizadaEm ?? '', log: Array.isArray(meta.log) ? meta.log : [], leituras: meta.leituras, db: data })
  }
  return out
}

// Ids que já estiveram na conta a partir deste navegador: se um deles sumir de lá, foi excluído em outro aparelho.
const KEY = 'auxiliar-fc/sincronizadas-v2'
const loadSynced = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]')) } catch { return new Set() } }
const saveSynced = (ids: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(ids)) } catch { /* sem armazenamento local */ } }

let started = false

export async function startCloud(): Promise<void> {
  const api = claudeApi()
  if (!api || started) return
  started = true
  setStatus('conectando')

  let db: Db | null = null
  try { db = (await api.use('db')) as Db | null } catch { /* sem banco nesta visualização */ }
  if (!db) { setStatus('navegador'); return }

  let remote: Career[] | undefined
  for (let attempt = 0; attempt < 5 && !remote; attempt++) {
    try { remote = await readAll(db) } catch { /* tenta de novo */ }
    if (!remote) await sleep(1500 * (attempt + 1))
  }
  // Sem leitura confirmada não gravamos nada: poderíamos apagar o que está salvo na conta.
  if (!remote) { setStatus('falhou'); return }

  const known = loadSynced()
  const fromCloud = new Map(remote.map((c) => [c.id, c]))
  const merged: Career[] = []
  for (const local of useStore.getState().careers) {
    const cloud = fromCloud.get(local.id)
    if (cloud) { merged.push(cloud.atualizadaEm > local.atualizadaEm ? cloud : local); fromCloud.delete(local.id) }
    else if (!known.has(local.id)) merged.push(local)
  }
  merged.push(...fromCloud.values())

  const { careerId, seasonId } = useStore.getState()
  const current = merged.find((c) => c.id === careerId)
  const seasons = current ? seasonsOf(current.db) : []
  useStore.setState({ careers: merged, careerId: current?.id, seasonId: seasons.find((s) => s.temporada_id === seasonId)?.temporada_id ?? seasons[seasons.length - 1]?.temporada_id })

  let pushed = docsOf(remote)
  let running = false
  let again = false
  const flush = async () => {
    if (running) { again = true; return }
    running = true
    try {
      do {
        again = false
        const careers = useStore.getState().careers
        const want = docsOf(careers)
        for (const [path, json] of want) {
          if (pushed.get(path) === json) continue
          await db.doc(path).set(JSON.parse(json))
          pushed.set(path, json)
        }
        // Apaga primeiro as tabelas (caminhos mais longos), depois a carreira.
        const gone = [...pushed.keys()].filter((p) => !want.has(p)).sort((a, b) => b.length - a.length)
        for (const path of gone) { await db.doc(path).delete(); pushed.delete(path) }
        saveSynced(careers.map((c) => c.id))
      } while (again)
      setStatus('conta')
    } catch {
      pushed = new Map(pushed)
      setStatus('falhou')
    } finally { running = false }
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  useStore.subscribe((state, prev) => {
    if (state.careers === prev.careers) return
    clearTimeout(timer)
    timer = setTimeout(flush, 1200)
  })
  await flush()
}
