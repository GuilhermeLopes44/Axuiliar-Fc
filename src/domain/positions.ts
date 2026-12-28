import type { Pos } from './types'

export const ALL_POS: Pos[] = ['GK', 'RB', 'CB', 'LB', 'CDM', 'CM', 'CAM', 'RM', 'LM', 'RW', 'LW', 'ST']

/** Siglas como aparecem no jogo em português. */
export const POS_LABEL: Record<Pos, string> = {
  GK: 'GOL', RB: 'LD', CB: 'ZAG', LB: 'LE', CDM: 'VOL', CM: 'MC', CAM: 'MEI',
  RM: 'MD', LM: 'ME', RW: 'PD', LW: 'PE', ST: 'ATA',
}

export const POS_NAME: Record<Pos, string> = {
  GK: 'Goleiro', RB: 'Lateral direito', CB: 'Zagueiro', LB: 'Lateral esquerdo', CDM: 'Volante',
  CM: 'Meio-campista', CAM: 'Meia ofensivo', RM: 'Meia direita', LM: 'Meia esquerda',
  RW: 'Ponta direita', LW: 'Ponta esquerda', ST: 'Atacante',
}

export type Line = 'GOL' | 'DEF' | 'MEI' | 'ATA'
export const POS_LINE: Record<Pos, Line> = {
  GK: 'GOL', RB: 'DEF', CB: 'DEF', LB: 'DEF', CDM: 'MEI', CM: 'MEI', CAM: 'MEI',
  RM: 'MEI', LM: 'MEI', RW: 'ATA', LW: 'ATA', ST: 'ATA',
}
export const LINE_NAME: Record<Line, string> = { GOL: 'Gol', DEF: 'Defesa', MEI: 'Meio-campo', ATA: 'Ataque' }

/** Idade a partir da qual o titular da posição já pede um sucessor. */
export const AGE_LIMIT: Record<Pos, number> = {
  GK: 34, CB: 32, CDM: 32, CM: 31, CAM: 31, ST: 31, RB: 30, LB: 30, RM: 30, LM: 30, RW: 30, LW: 30,
}

// Sinônimos aceitos na importação: siglas em inglês, português e posições antigas (alas, segundo atacante).
const ALIASES: Record<string, Pos> = {
  GK: 'GK', GOL: 'GK', GL: 'GK', G: 'GK', GOLEIRO: 'GK',
  RB: 'RB', LD: 'RB', RWB: 'RB', ADD: 'RB', ALD: 'RB',
  LB: 'LB', LE: 'LB', LWB: 'LB', ADE: 'LB', ALE: 'LB',
  CB: 'CB', ZAG: 'CB', ZC: 'CB', DC: 'CB', RCB: 'CB', LCB: 'CB',
  CDM: 'CDM', VOL: 'CDM', MDC: 'CDM', DM: 'CDM',
  CM: 'CM', MC: 'CM', RCM: 'CM', LCM: 'CM',
  CAM: 'CAM', MEI: 'CAM', MCO: 'CAM', AM: 'CAM',
  RM: 'RM', MD: 'RM', LM: 'LM', ME: 'LM',
  RW: 'RW', PD: 'RW', RF: 'RW', LW: 'LW', PE: 'LW', LF: 'LW',
  ST: 'ST', ATA: 'ST', CF: 'ST', SA: 'ST', PL: 'ST', CA: 'ST',
}

export function parsePos(raw: string): Pos | undefined {
  return ALIASES[raw.trim().toUpperCase().replace(/[^A-Z]/g, '')]
}

/** "ATA / PE, MEI" → ['ST','LW','CAM'] (sem repetir, no máximo 7). */
export function parsePositions(raw: string): Pos[] {
  const out: Pos[] = []
  for (const part of raw.split(/[\s,;/|·•-]+/)) {
    const p = parsePos(part)
    if (p && !out.includes(p)) out.push(p)
  }
  return out.slice(0, 7)
}

// Improviso: quanto de GER o jogador perde jogando numa posição que não é dele mas é parecida.
const NEAR: [Pos, Pos, number][] = [
  ['RB', 'LB', 3], ['RB', 'RM', 4], ['LB', 'LM', 4], ['RB', 'CB', 5], ['LB', 'CB', 5],
  ['CB', 'CDM', 4], ['CDM', 'CM', 2], ['CM', 'CAM', 3], ['CM', 'RM', 4], ['CM', 'LM', 4],
  ['RM', 'RW', 1], ['LM', 'LW', 1], ['RM', 'LM', 2], ['RW', 'LW', 2], ['RM', 'LW', 3], ['LM', 'RW', 3],
  ['CAM', 'RW', 3], ['CAM', 'LW', 3], ['CAM', 'RM', 3], ['CAM', 'LM', 3],
  ['CAM', 'ST', 4], ['RW', 'ST', 4], ['LW', 'ST', 4],
]
const NEAR_MAP = new Map<string, number>()
for (const [a, b, c] of NEAR) { NEAR_MAP.set(a + b, c); NEAR_MAP.set(b + a, c) }

export const IMPROVISED = 12
export const IMPOSSIBLE = 60

/**
 * Perda de GER de um jogador numa posição.
 * Principal: 0. Secundária: 1 (o FC 27 não pune secundárias; o 1 só desempata a favor da principal).
 */
export function penalty(positions: Pos[], slot: Pos): number {
  if (positions[0] === slot) return 0
  if (positions.includes(slot)) return 1
  if (slot === 'GK' || positions[0] === 'GK') return IMPOSSIBLE
  let best = IMPROVISED
  for (const p of positions) best = Math.min(best, NEAR_MAP.get(p + slot) ?? IMPROVISED)
  return best
}
