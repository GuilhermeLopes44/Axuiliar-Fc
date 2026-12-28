import type { Player, Pos } from './types'
import { IMPOSSIBLE, penalty } from './positions'
import { slotsOf } from './formations'

export interface Pick {
  slot: number
  pos: Pos
  player?: Player
  /** GER efetivo na vaga (GER base − perda por posição). */
  rating: number
  penalty: number
}

export interface Lineup {
  formation: string
  picks: Pick[]
  /** Média do GER efetivo das vagas preenchidas. */
  avg: number
}

/** Quem pode ser escalado: elenco principal e emprestados para nós. */
export function selectable(players: Player[]): Player[] {
  return players.filter((p) => p.status === 'elenco' || p.status === 'emprestadoPraNos')
}

/**
 * Melhor escalação possível na formação: escolhe quem joga em cada vaga para maximizar a soma do GER efetivo.
 * Resolução exata por programação dinâmica sobre o conjunto de vagas (2^11 estados).
 */
export function bestLineup(players: Player[], formation: string): Lineup {
  const slots = slotsOf(formation)
  const n = slots.length
  const full = 1 << n
  const FILL = 1000 // preencher uma vaga vale mais do que qualquer diferença de GER
  let dp = new Float64Array(full).fill(-Infinity)
  dp[0] = 0
  const choice: Int8Array[] = []

  for (const p of players) {
    const next = dp.slice()
    const ch = new Int8Array(full).fill(-1)
    for (let mask = 0; mask < full; mask++) {
      const base = dp[mask]
      if (base === -Infinity) continue
      for (let s = 0; s < n; s++) {
        const bit = 1 << s
        if (mask & bit) continue
        const pen = penalty(p.positions, slots[s].pos)
        if (pen >= IMPOSSIBLE) continue
        const cand = base + FILL + p.ovr - pen
        if (cand > next[mask | bit]) {
          next[mask | bit] = cand
          ch[mask | bit] = s
        }
      }
    }
    dp = next
    choice.push(ch)
  }

  let mask = 0
  for (let m = 1; m < full; m++) if (dp[m] > dp[mask]) mask = m

  const picks: Pick[] = slots.map((sl, i) => ({ slot: i, pos: sl.pos, rating: 0, penalty: 0 }))
  for (let i = players.length - 1; i >= 0; i--) {
    const s = choice[i][mask]
    if (s < 0) continue
    const p = players[i]
    const pen = penalty(p.positions, slots[s].pos)
    picks[s] = { slot: s, pos: slots[s].pos, player: p, rating: p.ovr - pen, penalty: pen }
    mask ^= 1 << s
  }
  const filled = picks.filter((k) => k.player)
  const avg = filled.length ? filled.reduce((a, k) => a + k.rating, 0) / filled.length : 0
  return { formation, picks, avg }
}
