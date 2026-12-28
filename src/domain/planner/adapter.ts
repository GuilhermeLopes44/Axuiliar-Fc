import type { Database } from '../model'
import { squadOf } from '../analytics'
import { parsePos, parsePositions } from './positions'
import { DEFAULT_FORMATION } from './formations'
import type { Player, Season } from './types'

/** Mínimo de jogadores com overall, idade e posição para o planejador montar um time. */
export const MIN_PLANNER = 11

/**
 * Traduz o elenco relacional de uma temporada para a entrada do planejador (melhor XI e saúde das posições).
 * Só entra quem tem overall, idade e posição registrados: o planejador não chuta o que falta.
 * Sem potencial informado, o jogador é tratado como sem margem de evolução (potencial = overall).
 */
export function plannerSeason(db: Database, tid: string, formation = DEFAULT_FORMATION): { season?: Season; usados: number; faltando: string[] } {
  const players: Player[] = []
  const faltando: string[] = []
  for (const l of squadOf(db, tid)) {
    const ovr = l.elenco.overall_base ?? l.elenco.overall_exibido
    const main = l.jogador.posicao_principal ? parsePos(l.jogador.posicao_principal) : undefined
    if (ovr == null || l.elenco.idade == null || !main) { faltando.push(l.jogador.nome); continue }
    const positions = [main, ...parsePositions(l.jogador.posicoes_secundarias ?? '').filter((p) => p !== main)]
    players.push({
      id: l.jogador.jogador_id, name: l.jogador.nome, age: l.elenco.idade, positions, ovr, pot: Math.max(l.elenco.potencial ?? ovr, ovr),
      number: l.elenco.camisa ?? undefined, value: l.elenco.valor_eur ?? undefined, wage: l.elenco.salario_eur ?? undefined, contractEnd: l.elenco.contrato_fim ?? undefined,
      status: l.emprestado ? 'emprestadoFora' : 'elenco',
      stats: l.elenco.jogos != null ? { apps: l.elenco.jogos, goals: l.elenco.gols ?? undefined, assists: l.elenco.assistencias ?? undefined, cleanSheets: l.elenco.sem_sofrer_gols ?? undefined, avgRating: l.notas >= 8 ? l.notaMedia ?? undefined : undefined } : undefined,
    })
  }
  if (players.length < MIN_PLANNER) return { usados: players.length, faltando }
  const endYear = Number(tid.slice(0, 4)) + 1
  return { usados: players.length, faltando, season: { id: tid, label: tid, endYear: Number.isFinite(endYear) ? endYear : new Date().getFullYear(), formation, players, competitions: [], transfers: [], targets: [] } }
}
