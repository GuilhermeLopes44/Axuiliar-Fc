import type { Pos } from './types'

export interface Slot { pos: Pos; x: number; y: number }

// x: 0 = esquerda, 100 = direita. y: 0 = nosso gol, 100 = gol adversário.
const s = (pos: Pos, x: number, y: number): Slot => ({ pos, x, y })
const GK = s('GK', 50, 3)
const back4 = [s('LB', 12, 28), s('CB', 36, 23), s('CB', 64, 23), s('RB', 88, 28)]
const back3 = [s('CB', 26, 24), s('CB', 50, 22), s('CB', 74, 24)]
const back5 = [s('LB', 8, 34), s('CB', 28, 24), s('CB', 50, 22), s('CB', 72, 24), s('RB', 92, 34)]

export const FORMATIONS: Record<string, Slot[]> = {
  '4-3-3': [GK, ...back4, s('CM', 28, 50), s('CM', 50, 46), s('CM', 72, 50), s('LW', 14, 78), s('ST', 50, 86), s('RW', 86, 78)],
  '4-3-3 (volante)': [GK, ...back4, s('CDM', 50, 40), s('CM', 30, 54), s('CM', 70, 54), s('LW', 14, 78), s('ST', 50, 86), s('RW', 86, 78)],
  '4-3-3 (meia)': [GK, ...back4, s('CM', 32, 46), s('CM', 68, 46), s('CAM', 50, 64), s('LW', 14, 78), s('ST', 50, 88), s('RW', 86, 78)],
  '4-2-3-1': [GK, ...back4, s('CDM', 36, 44), s('CDM', 64, 44), s('LM', 14, 66), s('CAM', 50, 66), s('RM', 86, 66), s('ST', 50, 88)],
  '4-4-2': [GK, ...back4, s('LM', 12, 54), s('CM', 37, 50), s('CM', 63, 50), s('RM', 88, 54), s('ST', 37, 84), s('ST', 63, 84)],
  '4-4-2 (volantes)': [GK, ...back4, s('LM', 12, 58), s('CDM', 37, 44), s('CDM', 63, 44), s('RM', 88, 58), s('ST', 37, 84), s('ST', 63, 84)],
  '4-1-2-1-2': [GK, ...back4, s('CDM', 50, 38), s('CM', 28, 54), s('CM', 72, 54), s('CAM', 50, 68), s('ST', 37, 86), s('ST', 63, 86)],
  '4-1-4-1': [GK, ...back4, s('CDM', 50, 38), s('LM', 12, 60), s('CM', 37, 56), s('CM', 63, 56), s('RM', 88, 60), s('ST', 50, 86)],
  '4-2-2-2': [GK, ...back4, s('CDM', 37, 42), s('CDM', 63, 42), s('CAM', 26, 66), s('CAM', 74, 66), s('ST', 37, 86), s('ST', 63, 86)],
  '4-3-2-1': [GK, ...back4, s('CM', 28, 48), s('CM', 50, 44), s('CM', 72, 48), s('LW', 30, 72), s('RW', 70, 72), s('ST', 50, 88)],
  '4-5-1': [GK, ...back4, s('LM', 12, 58), s('CM', 50, 46), s('CAM', 34, 62), s('CAM', 66, 62), s('RM', 88, 58), s('ST', 50, 88)],
  '3-5-2': [GK, ...back3, s('LM', 8, 54), s('CDM', 36, 42), s('CDM', 64, 42), s('RM', 92, 54), s('CAM', 50, 64), s('ST', 37, 86), s('ST', 63, 86)],
  '3-4-3': [GK, ...back3, s('LM', 10, 52), s('CM', 37, 48), s('CM', 63, 48), s('RM', 90, 52), s('LW', 16, 80), s('ST', 50, 86), s('RW', 84, 80)],
  '3-4-2-1': [GK, ...back3, s('LM', 10, 52), s('CM', 37, 46), s('CM', 63, 46), s('RM', 90, 52), s('CAM', 34, 70), s('CAM', 66, 70), s('ST', 50, 88)],
  '5-3-2': [GK, ...back5, s('CM', 28, 52), s('CM', 50, 48), s('CM', 72, 52), s('ST', 37, 84), s('ST', 63, 84)],
  '5-2-1-2': [GK, ...back5, s('CM', 36, 48), s('CM', 64, 48), s('CAM', 50, 66), s('ST', 37, 86), s('ST', 63, 86)],
}

export const FORMATION_NAMES = Object.keys(FORMATIONS)
export const DEFAULT_FORMATION = '4-3-3'

export function slotsOf(formation: string): Slot[] {
  return FORMATIONS[formation] ?? FORMATIONS[DEFAULT_FORMATION]
}
