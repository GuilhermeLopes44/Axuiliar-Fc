import { useSyncExternalStore } from 'react'
import type { Career } from './domain/types'
import { normalizeCareer } from './domain/normalize'
import { claudeApi } from './platform'
import { useStore } from './store'

// Sincronização com o banco do artefato no Claude. Estrutura:
//   careers/<carreira>                    dados da carreira, sem as temporadas
//   careers/<carreira>/seasons/<temporada>  uma temporada inteira (elenco, negócios, alvos)
// Um documento por temporada mantém cada gravação pequena e deixa o Claude ler ou escrever
// uma temporada sem tocar nas outras.

export type CloudStatus = 'navegador' | 'conectando' | 'conta' | 'falhou'

interface Snap { id: string; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } }
interface QuerySnap { docs: Snap[]; metadata: { fromCache: boolean } }
interface Db {
  doc(path: string): { set(data: Record<string, unknown>): Promise<void>; delete(): Promise<void> }
  collection(path: string): { get(): Promise<QuerySnap> }
}

let status: CloudStatus = 'navegador'
const listeners = new Set<() => void>()
const setStatus = (s: CloudStatus) => { status = s; listeners.forEach((l) => l()) }
export const useCloudStatus = (): CloudStatus =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => status)

const safe = (id: string) => id.replace(/[^A-Za-z0-9_.~:@+-]/g, '_')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Caminho → conteúdo de tudo que deve existir na nuvem para estas carreiras. */
function docsOf(careers: Career[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const c of careers) {
    const { seasons, ...meta } = c
    out.set(`careers/${safe(c.id)}`, JSON.stringify(meta))
    for (const s of seasons) out.set(`careers/${safe(c.id)}/seasons/${safe(s.id)}`, JSON.stringify(s))
  }
  return out
}

/** Lê tudo. undefined = a nuvem ainda não respondeu de verdade (cópia em cache não conta). */
async function readAll(db: Db): Promise<Career[] | undefined> {
  const snap = await db.collection('careers').get()
  if (snap.metadata.fromCache) return undefined
  const out: Career[] = []
  for (const d of snap.docs) {
    const meta = d.data()
    if (!meta) continue
    const seasons = await db.collection(`careers/${d.id}/seasons`).get()
    if (seasons.metadata.fromCache) return undefined
    const career = normalizeCareer({ id: d.id, ...meta, seasons: seasons.docs.flatMap((s) => s.data() ?? []) })
    if (career) out.push(career)
  }
  return out
}

// Ids que já estiveram na nuvem a partir deste navegador: se um deles sumir de lá, foi excluído em outro aparelho.
const KEY = 'auxiliar-fc/synced'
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
    if (cloud) { merged.push(cloud.updatedAt > local.updatedAt ? cloud : local); fromCloud.delete(local.id) }
    else if (!known.has(local.id)) merged.push(local)
  }
  merged.push(...fromCloud.values())

  const { careerId, seasonId } = useStore.getState()
  const current = merged.find((c) => c.id === careerId)
  useStore.setState({
    careers: merged,
    careerId: current?.id,
    seasonId: current ? (current.seasons.find((s) => s.id === seasonId) ?? current.seasons[current.seasons.length - 1]).id : undefined,
  })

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
        // Apaga primeiro as temporadas (caminhos mais longos), depois a carreira.
        const gone = [...pushed.keys()].filter((p) => !want.has(p)).sort((a, b) => b.length - a.length)
        for (const path of gone) { await db.doc(path).delete(); pushed.delete(path) }
        saveSynced(careers.map((c) => c.id))
      } while (again)
      setStatus('conta')
    } catch {
      pushed = new Map(pushed)
      setStatus('falhou')
    } finally {
      running = false
    }
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  useStore.subscribe((state, prev) => {
    if (state.careers === prev.careers) return
    clearTimeout(timer)
    timer = setTimeout(flush, 1200)
  })
  await flush()
}
