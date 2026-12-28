import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Career, Player, Season } from './domain/types'
import { DEFAULT_FORMATION } from './domain/formations'
import { endYearOf, nameKey, nextLabel, uid } from './domain/format'

interface State {
  careers: Career[]
  careerId?: string
  seasonId?: string
  selectCareer: (id?: string) => void
  selectSeason: (id: string) => void
  createCareer: (input: { name: string; club: string; game: string; currency: string; color: string; firstSeason: string }) => void
  updateCareer: (patch: Partial<Career>) => void
  deleteCareer: (id: string) => void
  /** Adiciona ou substitui (mesmo id) uma carreira vinda de arquivo. */
  importCareer: (career: Career) => void
  addSeason: (label: string, copyFrom?: string) => void
  updateSeason: (patch: Partial<Season>) => void
  deleteSeason: (id: string) => void
  savePlayer: (p: Player) => void
  removePlayer: (id: string) => void
  /** 'substituir' troca o elenco; 'atualizar' sobrescreve quem já existe e acrescenta os novos. */
  importPlayers: (players: Player[], mode: 'substituir' | 'atualizar') => void
}

const touch = (c: Career): Career => ({ ...c, updatedAt: new Date().toISOString() })

export const useStore = create<State>()(
  persist(
    (set, get) => {
      const editCareer = (fn: (c: Career) => Career) =>
        set((s) => ({ careers: s.careers.map((c) => (c.id === s.careerId ? touch(fn(c)) : c)) }))
      const editSeason = (fn: (s: Season) => Season) =>
        editCareer((c) => ({ ...c, seasons: c.seasons.map((s) => (s.id === get().seasonId ? fn(s) : s)) }))

      return {
        careers: [],
        selectCareer: (id) => {
          const c = get().careers.find((x) => x.id === id)
          set({ careerId: c?.id, seasonId: c?.seasons[c.seasons.length - 1]?.id })
        },
        selectSeason: (id) => set({ seasonId: id }),
        createCareer: (input) => {
          const now = new Date().toISOString()
          const season: Season = {
            id: uid(), label: input.firstSeason, endYear: endYearOf(input.firstSeason), formation: DEFAULT_FORMATION,
            players: [], competitions: [], transfers: [], targets: [],
          }
          const career: Career = {
            id: uid(), name: input.name, club: input.club, game: input.game, currency: input.currency, color: input.color,
            seasons: [season], createdAt: now, updatedAt: now,
          }
          set((s) => ({ careers: [...s.careers, career], careerId: career.id, seasonId: season.id }))
        },
        updateCareer: (patch) => editCareer((c) => ({ ...c, ...patch })),
        deleteCareer: (id) =>
          set((s) => ({
            careers: s.careers.filter((c) => c.id !== id),
            careerId: s.careerId === id ? undefined : s.careerId,
            seasonId: s.careerId === id ? undefined : s.seasonId,
          })),
        importCareer: (career) =>
          set((s) => ({
            careers: s.careers.some((c) => c.id === career.id) ? s.careers.map((c) => (c.id === career.id ? career : c)) : [...s.careers, career],
            careerId: career.id,
            seasonId: career.seasons[career.seasons.length - 1]?.id,
          })),
        addSeason: (label, copyFrom) => {
          const career = get().careers.find((c) => c.id === get().careerId)
          const src = career?.seasons.find((s) => s.id === copyFrom)
          const season: Season = {
            id: uid(), label, endYear: endYearOf(label), formation: src?.formation ?? DEFAULT_FORMATION,
            // Virada de temporada: todo mundo um ano mais velho, estatísticas zeradas, empréstimos de entrada devolvidos.
            players: (src?.players ?? [])
              .filter((p) => p.status !== 'emprestadoPraNos')
              .map((p) => ({ ...p, age: p.age + 1, stats: undefined, dynOvr: undefined, form: undefined, fitness: undefined })),
            competitions: [], transfers: [], targets: src?.targets ?? [],
          }
          editCareer((c) => ({ ...c, seasons: [...c.seasons, season].sort((a, b) => a.endYear - b.endYear) }))
          set({ seasonId: season.id })
        },
        updateSeason: (patch) => editSeason((s) => ({ ...s, ...patch, endYear: patch.label ? endYearOf(patch.label) : s.endYear })),
        deleteSeason: (id) => {
          editCareer((c) => ({ ...c, seasons: c.seasons.filter((s) => s.id !== id) }))
          const c = get().careers.find((x) => x.id === get().careerId)
          if (get().seasonId === id) set({ seasonId: c?.seasons[c.seasons.length - 1]?.id })
        },
        savePlayer: (p) =>
          editSeason((s) => ({ ...s, players: s.players.some((x) => x.id === p.id) ? s.players.map((x) => (x.id === p.id ? p : x)) : [...s.players, p] })),
        removePlayer: (id) => editSeason((s) => ({ ...s, players: s.players.filter((p) => p.id !== id) })),
        importPlayers: (players, mode) =>
          editSeason((s) => {
            if (mode === 'substituir') return { ...s, players }
            const incoming = new Map(players.map((p) => [p.id, p]))
            const kept = s.players.map((p) => {
              const n = incoming.get(p.id)
              if (!n) return p
              incoming.delete(p.id)
              // Só sobrescreve o que veio preenchido na planilha.
              const filled = Object.fromEntries(Object.entries(n).filter(([, v]) => v != null && v !== 0))
              return { ...p, ...filled, stats: n.stats ? { ...p.stats, ...n.stats } : p.stats } as Player
            })
            return { ...s, players: [...kept, ...incoming.values()] }
          }),
      }
    },
    { name: 'auxiliar-fc/v1', partialize: (s) => ({ careers: s.careers, careerId: s.careerId, seasonId: s.seasonId }) },
  ),
)

export function useCareer(): Career | undefined {
  return useStore((s) => s.careers.find((c) => c.id === s.careerId))
}

export function useSeason(): Season | undefined {
  return useStore((s) => s.careers.find((c) => c.id === s.careerId)?.seasons.find((x) => x.id === s.seasonId))
}

/** Nome → id de todos os jogadores já vistos na carreira (qualquer temporada). */
export function knownPlayers(career: Career | undefined): Map<string, string> {
  const map = new Map<string, string>()
  for (const s of career?.seasons ?? []) for (const p of s.players) map.set(nameKey(p.name), p.id)
  return map
}

export { nextLabel }
