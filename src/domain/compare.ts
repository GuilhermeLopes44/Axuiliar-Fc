import type { Player, Season } from './types'
import { analyze, potOf } from './analysis'

export interface PlayerDelta {
  id: string
  name: string
  before: Player
  after: Player
  dOvr: number
  dPot: number
  dValue?: number
}

export interface SeasonComparison {
  stayed: PlayerDelta[]
  arrived: Player[]
  left: Player[]
}

const inClub = (_p: Player) => true

export function compareSeasons(a: Season, b: Season): SeasonComparison {
  const before = new Map(a.players.filter(inClub).map((p) => [p.id, p]))
  const after = new Map(b.players.filter(inClub).map((p) => [p.id, p]))
  const stayed: PlayerDelta[] = []
  const arrived: Player[] = []
  for (const p of after.values()) {
    const old = before.get(p.id)
    if (!old) { arrived.push(p); continue }
    stayed.push({
      id: p.id, name: p.name, before: old, after: p,
      dOvr: p.ovr - old.ovr,
      dPot: potOf(p) - potOf(old),
      dValue: p.value != null && old.value != null ? p.value - old.value : undefined,
    })
  }
  const left = [...before.values()].filter((p) => !after.has(p.id))
  stayed.sort((x, y) => y.dOvr - x.dOvr || y.after.ovr - x.after.ovr)
  arrived.sort((x, y) => y.ovr - x.ovr)
  left.sort((x, y) => y.ovr - x.ovr)
  return { stayed, arrived, left }
}

export interface SeasonPoint {
  label: string
  xiAvg: number
  squadAge: number
  totalValue: number
  wageBill: number
  weakest: number
}

/** Uma linha por temporada, para os gráficos de evolução da carreira. */
export function careerTrend(seasons: Season[], targetOvr?: number): SeasonPoint[] {
  return seasons
    .filter((s) => s.players.length > 0)
    .map((s) => {
      const a = analyze(s, { targetOvr })
      return {
        label: s.label,
        xiAvg: a.kpis.xiAvg,
        squadAge: a.kpis.squadAge,
        totalValue: a.kpis.totalValue,
        wageBill: a.kpis.wageBill,
        weakest: a.positions.length ? Math.min(...a.positions.map((p) => p.health)) : 0,
      }
    })
}
