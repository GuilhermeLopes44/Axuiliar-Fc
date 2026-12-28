import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { TableName } from '../domain/schema'
import { TABLES } from '../domain/schema'
import { countRows, emptyDb, pkOf, remove, upsert, type Career, type Database, type Row } from '../domain/model'
import { dependentsOf, logged, newCareer, openSeason, type NewCareer, type NewSeason } from '../domain/career'
import { seasonsOf } from '../domain/analytics'
import { uid } from '../domain/format'

// Estado do app: as carreiras, qual está aberta e os pontos de restauração.
// Tudo o que muda dados passa por aqui e deixa uma linha no registro da carreira.

export interface RestorePoint { id: string; em: string; motivo: string; carreira: Career }
const POINTS_KEY = 'auxiliar-fc/pontos-v2'
export const POINTS_LIMIT = 6

const loadPoints = (): RestorePoint[] => { try { return JSON.parse(localStorage.getItem(POINTS_KEY) ?? '[]') as RestorePoint[] } catch { return [] } }
function savePoints(points: RestorePoint[]): RestorePoint[] {
  let list = points.slice(0, POINTS_LIMIT)
  // Se o navegador recusar por falta de espaço, abre mão dos pontos mais antigos até caber.
  for (;;) {
    try { localStorage.setItem(POINTS_KEY, JSON.stringify(list)); return list } catch { if (list.length === 0) return list; list = list.slice(0, -1) }
  }
}

interface State {
  careers: Career[]
  careerId?: string
  seasonId?: string
  points: RestorePoint[]
  selectCareer: (id?: string) => void
  selectSeason: (id: string) => void
  createCareer: (input: NewCareer) => string
  /** Inclui uma carreira pronta (pacote, backup, conjunto de teste). Com o mesmo id, substitui a existente, depois de guardar um ponto de restauração. */
  addCareer: (career: Career, motivo: string) => void
  updateCareer: (patch: Partial<Pick<Career, 'nome' | 'jogo' | 'descricao' | 'origem' | 'leituras'>>) => void
  deleteCareer: (id: string) => void
  /** Troca o banco da carreira aberta. `ponto` guarda o estado anterior para poder voltar. */
  commit: (db: Database, acao: string, detalhe: string, ponto?: boolean) => void
  saveRow: (table: TableName, row: Row, previousId?: string) => void
  /** Devolve o motivo quando a exclusão é recusada. */
  deleteRow: (table: TableName, id: string) => string | undefined
  startSeason: (input: NewSeason) => void
  restore: (pointId: string) => void
  dropPoint: (pointId: string) => void
  replaceAll: (careers: Career[], motivo: string) => void
}

const lastSeason = (c?: Career) => { const s = c ? seasonsOf(c.db) : []; return (s.find((x) => x.status === 'ativa') ?? s[s.length - 1])?.temporada_id }

export const useStore = create<State>()(
  persist(
    (set, get) => {
      const point = (career: Career, motivo: string) => set((s) => ({ points: savePoints([{ id: uid(), em: new Date().toISOString(), motivo, carreira: career }, ...s.points]) }))
      const edit = (fn: (c: Career) => Career) => set((s) => ({ careers: s.careers.map((c) => (c.id === s.careerId ? fn(c) : c)) }))
      const current = () => get().careers.find((c) => c.id === get().careerId)

      return {
        careers: [],
        points: loadPoints(),
        selectCareer: (id) => { const c = get().careers.find((x) => x.id === id); set({ careerId: c?.id, seasonId: lastSeason(c) }) },
        selectSeason: (id) => set({ seasonId: id }),
        createCareer: (input) => {
          const career = newCareer(input, uid())
          set((s) => ({ careers: [...s.careers, career], careerId: career.id, seasonId: lastSeason(career) }))
          return career.id
        },
        addCareer: (career, motivo) => {
          const old = get().careers.find((c) => c.id === career.id)
          if (old) point(old, `Antes de substituir "${old.nome}" (${motivo})`)
          const ready = logged({ ...career, db: { ...emptyDb(), ...career.db }, log: career.log ?? [] }, old ? 'substituição' : 'inclusão', `${motivo}: ${countRows(career.db)} registros.`)
          set((s) => ({ careers: old ? s.careers.map((c) => (c.id === career.id ? ready : c)) : [...s.careers, ready], careerId: ready.id, seasonId: lastSeason(ready) }))
        },
        updateCareer: (patch) => edit((c) => ({ ...c, ...patch, atualizadaEm: new Date().toISOString() })),
        deleteCareer: (id) => {
          const old = get().careers.find((c) => c.id === id)
          if (!old) return
          point(old, `Antes de excluir a carreira "${old.nome}"`)
          set((s) => ({ careers: s.careers.filter((c) => c.id !== id), careerId: s.careerId === id ? undefined : s.careerId, seasonId: s.careerId === id ? undefined : s.seasonId }))
        },
        commit: (db, acao, detalhe, ponto) => {
          const c = current()
          if (!c) return
          if (ponto) point(c, `Antes de: ${detalhe}`)
          edit((x) => logged({ ...x, db }, acao, detalhe))
          const seasons = seasonsOf(db)
          if (!seasons.some((t) => t.temporada_id === get().seasonId)) set({ seasonId: lastSeason({ ...c, db }) })
        },
        saveRow: (table, row, previousId) => {
          const c = current()
          if (!c) return
          const id = pkOf(table, row)
          const existed = c.db[table].some((r) => pkOf(table, r) === (previousId ?? id))
          let db = c.db
          if (previousId && previousId !== id) db = remove(db, table, previousId)
          get().commit(upsert(db, table, row), existed ? 'edição' : 'inclusão', `${TABLES[table].singular} "${id}" ${existed ? 'alterado' : 'incluído'} em ${TABLES[table].label}.`)
        },
        deleteRow: (table, id) => {
          const c = current()
          if (!c) return 'Nenhuma carreira aberta.'
          const deps = dependentsOf(c.db, table, id)
          if (deps.length) return `Outros registros dependem deste: ${deps.map((d) => `${d.count} em ${TABLES[d.table].label}`).join(', ')}. Exclua ou altere esses primeiro.`
          get().commit(remove(c.db, table, id), 'exclusão', `${TABLES[table].singular} "${id}" excluído de ${TABLES[table].label}.`, true)
          return undefined
        },
        startSeason: (input) => {
          const c = current()
          if (!c) return
          const db = openSeason(c.db, input)
          get().commit(db, 'nova temporada', `Temporada ${input.temporada} aberta${input.copiarElencoDe ? `, com o elenco de ${input.copiarElencoDe} como ponto de partida` : ''}.`)
          set({ seasonId: lastSeason({ ...c, db }) })
        },
        restore: (pointId) => {
          const p = get().points.find((x) => x.id === pointId)
          if (!p) return
          const now = get().careers.find((c) => c.id === p.carreira.id)
          if (now) point(now, `Antes de restaurar o ponto de ${new Date(p.em).toLocaleString('pt-BR')}`)
          const back = logged(p.carreira, 'restauração', `Carreira restaurada para o estado de ${new Date(p.em).toLocaleString('pt-BR')} (${p.motivo}).`)
          set((s) => ({ careers: now ? s.careers.map((c) => (c.id === back.id ? back : c)) : [...s.careers, back], careerId: back.id, seasonId: lastSeason(back) }))
        },
        dropPoint: (pointId) => set((s) => ({ points: savePoints(s.points.filter((p) => p.id !== pointId)) })),
        replaceAll: (careers, motivo) => {
          for (const c of get().careers) point(c, `Antes de restaurar o backup (${motivo})`)
          const ready = careers.map((c) => logged({ ...c, db: { ...emptyDb(), ...c.db }, log: c.log ?? [] }, 'restauração de backup', motivo))
          set({ careers: ready, careerId: ready[0]?.id, seasonId: lastSeason(ready[0]) })
        },
      }
    },
    {
      name: 'auxiliar-fc/v2',
      partialize: (s) => ({ careers: s.careers, careerId: s.careerId, seasonId: s.seasonId }),
    },
  ),
)

export const useCareer = (): Career | undefined => useStore((s) => s.careers.find((c) => c.id === s.careerId))
