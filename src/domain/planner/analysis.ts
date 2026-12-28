import type { Player, Pos, Season } from './types'
import { AGE_LIMIT, IMPROVISED, POS_LABEL, POS_NAME } from './positions'
import { FORMATION_NAMES, slotsOf } from './formations'
import { bestLineup, selectable, type Lineup, type Pick } from './lineup'

export type HealthLevel = 'critico' | 'atencao' | 'ok' | 'forte'
export type Category = 'qualidade' | 'profundidade' | 'idade' | 'contrato' | 'desempenho'

export interface Reason {
  category: Category
  text: string
  /** Pontos tirados (positivo) ou somados (negativo) à saúde da posição. */
  weight: number
}

export interface PosReport {
  pos: Pos
  slots: number
  starters: Pick[]
  backups: Pick[]
  /** Todos do elenco que jogam na posição (principal ou secundária), do melhor para o pior. */
  naturals: Player[]
  starterAvg: number
  backupAvg?: number
  /** Nível-alvo − GER dos titulares. Positivo = abaixo do nível do time. */
  gap: number
  health: number
  level: HealthLevel
  reasons: Reason[]
  successor?: Player
}

export type PriorityKind = 'titular' | 'reserva' | 'sucessor' | 'renovar'

export interface Priority {
  pos: Pos
  kind: PriorityKind
  health: number
  level: HealthLevel
  title: string
  detail: string
  minOvr?: number
  maxAge?: number
  minPot?: number
  /** Gente da casa (base ou emprestados) que pode resolver sem gastar. */
  internal: Player[]
}

export type Severity = 'critico' | 'atencao' | 'info'
export interface Alert {
  severity: Severity
  title: string
  detail: string
  playerId?: string
}

export interface PlayerAction { player: Player; reason: string }

export interface Analysis {
  xi: Lineup
  second: Lineup
  target: number
  positions: PosReport[]
  priorities: Priority[]
  alerts: Alert[]
  actions: { renew: PlayerAction[]; sell: PlayerAction[]; loan: PlayerAction[]; develop: PlayerAction[] }
  kpis: {
    squadSize: number
    xiAvg: number
    squadAvg: number
    xiAge: number
    squadAge: number
    totalValue: number
    wageBill: number
    u23: number
  }
  formations: { formation: string; avg: number }[]
}

export const potOf = (p: Player): number => (p.potMax ? Math.round((p.pot + p.potMax) / 2) : p.pot)

const avg = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
const r1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString('pt-BR')
const nota = (x: number) => x.toFixed(2).replace('.', ',')

export function levelOf(health: number): HealthLevel {
  return health >= 82 ? 'forte' : health >= 66 ? 'ok' : health >= 48 ? 'atencao' : 'critico'
}

export const LEVEL_NAME: Record<HealthLevel, string> = { critico: 'Crítico', atencao: 'Atenção', ok: 'OK', forte: 'Forte' }

function contractText(p: Player, endYear: number): string | undefined {
  if (p.contractEnd == null) return undefined
  if (p.contractEnd <= endYear) return 'contrato acaba ao fim desta temporada'
  if (p.contractEnd === endYear + 1) return 'entra no último ano de contrato na próxima temporada'
  return undefined
}

function positionReport(pos: Pos, xi: Lineup, second: Lineup, season: Season, target: number): PosReport {
  const starters = xi.picks.filter((k) => k.pos === pos)
  const backups = second.picks.filter((k) => k.pos === pos && k.player && k.penalty < IMPROVISED)
  const filled = starters.filter((k) => k.player)
  const squad = selectable(season.players)
  const naturals = squad.filter((p) => p.positions.includes(pos)).sort((a, b) => b.ovr - a.ovr)
  const reasons: Reason[] = []
  const slots = starters.length
  const label = POS_LABEL[pos]

  const starterAvg = avg(filled.map((k) => k.rating))
  const backupAvg = backups.length ? avg(backups.map((k) => k.rating)) : undefined
  const gap = filled.length ? target - starterAvg : target

  // Qualidade
  const empty = slots - filled.length
  if (empty > 0) reasons.push({ category: 'qualidade', text: `Ninguém para ${empty > 1 ? `${empty} vagas` : 'a vaga'} de ${label}`, weight: (50 * empty) / slots })
  if (filled.length && gap >= 0.5) {
    reasons.push({
      category: 'qualidade',
      text: `Titular${slots > 1 ? 'es' : ''} ${r1(gap)} pt abaixo do nível do time (${r1(starterAvg)} contra ${target})`,
      weight: Math.min(40, gap * 8),
    })
  } else if (filled.length && gap <= -2) {
    reasons.push({ category: 'qualidade', text: `Acima do nível do time (${r1(starterAvg)} contra ${target})`, weight: -Math.min(8, -gap * 2) })
  }
  for (const k of filled) {
    if (k.penalty >= 2) {
      reasons.push({
        category: 'qualidade',
        text: `${k.player!.name} joga improvisado (é ${POS_LABEL[k.player!.positions[0]]})`,
        weight: 15 / slots,
      })
    }
  }

  // Profundidade
  const missing = slots - backups.length
  if (filled.length && missing > 0) {
    reasons.push({
      category: 'profundidade',
      text: missing === slots ? `Sem reserva para ${label}` : `Falta ${missing} reserva de ${label}`,
      weight: (25 * missing) / slots,
    })
  }
  if (filled.length && backupAvg != null) {
    const drop = starterAvg - backupAvg
    if (drop > 4) reasons.push({ category: 'profundidade', text: `Reserva cai ${r1(drop)} pt em relação ao titular`, weight: Math.min(20, (drop - 4) * 3) })
  }

  // Idade e sucessão
  let successor: Player | undefined
  for (const k of filled) {
    const p = k.player!
    const over = p.age - AGE_LIMIT[pos] + 1
    if (over <= 0) continue
    const heir = season.players
      .filter((q) => q.id !== p.id && q.age <= 23 && q.positions.includes(pos) && potOf(q) >= p.ovr - 1)
      .sort((a, b) => potOf(b) - potOf(a))[0]
    successor = successor ?? heir
    const w = Math.min(15, 5 * over) / slots
    reasons.push({
      category: 'idade',
      text: heir ? `${p.name} tem ${p.age} anos; ${heir.name} (pot. ${potOf(heir)}) pode suceder` : `${p.name} tem ${p.age} anos e não há sucessor no clube`,
      weight: heir ? w / 2 : w,
    })
  }

  // Contrato
  for (const k of filled) {
    const p = k.player!
    if (p.status === 'emprestadoPraNos') {
      reasons.push({ category: 'contrato', text: `${p.name} está emprestado e volta ao clube dele`, weight: 12 / slots })
      continue
    }
    const t = contractText(p, season.endYear)
    if (t) reasons.push({ category: 'contrato', text: `${p.name}: ${t}`, weight: (p.contractEnd! <= season.endYear ? 12 : 4) / slots })
  }

  // Desempenho
  for (const k of filled) {
    const st = k.player!.stats
    if (!st?.avgRating || (st.apps ?? 0) < 8) continue
    if (st.avgRating < 6.6) reasons.push({ category: 'desempenho', text: `${k.player!.name} rende pouco (nota ${nota(st.avgRating)})`, weight: 8 / slots })
    else if (st.avgRating >= 7.4) reasons.push({ category: 'desempenho', text: `${k.player!.name} em grande temporada (nota ${nota(st.avgRating)})`, weight: -4 / slots })
  }

  const health = Math.round(clamp(100 - reasons.reduce((a, r) => a + r.weight, 0), 0, 100))
  reasons.sort((a, b) => b.weight - a.weight)
  return { pos, slots, starters, backups, naturals, starterAvg, backupAvg, gap, health, level: levelOf(health), reasons, successor }
}

function priorityFor(rep: PosReport, season: Season, target: number): Priority | undefined {
  if (rep.level === 'forte' || rep.level === 'ok') return undefined
  const sums: Record<Category, number> = { qualidade: 0, profundidade: 0, idade: 0, contrato: 0, desempenho: 0 }
  for (const r of rep.reasons) if (r.weight > 0) sums[r.category] += r.weight
  const top = (Object.keys(sums) as Category[]).sort((a, b) => sums[b] - sums[a])[0]
  const kind: PriorityKind = top === 'profundidade' ? 'reserva' : top === 'idade' ? 'sucessor' : top === 'contrato' ? 'renovar' : 'titular'
  const name = POS_NAME[rep.pos].toLowerCase()
  const starter = Math.round(rep.starterAvg)
  const house = season.players.filter((p) => (p.status === 'base' || p.status === 'emprestadoFora') && p.positions.includes(rep.pos))
  const base = { pos: rep.pos, kind, health: rep.health, level: rep.level }

  if (kind === 'titular') {
    const minOvr = Math.max(target, starter + 2)
    return {
      ...base, minOvr, maxAge: 28,
      title: `Contratar ${name} titular`,
      detail: `Procure GER ${minOvr}+ com até 28 anos: precisa entrar no time e subir o nível da posição.`,
      internal: house.filter((p) => p.ovr >= minOvr - 1),
    }
  }
  if (kind === 'reserva') {
    const minOvr = Math.max(starter - 4, target - 6)
    return {
      ...base, minOvr,
      title: `Reserva de ${name}`,
      detail: `Um jogador de rodízio com GER ${minOvr}+ já resolve. Vale olhar empréstimo, fim de contrato ou alguém da base.`,
      internal: house.filter((p) => p.ovr >= minOvr - 3),
    }
  }
  if (kind === 'sucessor') {
    const minPot = starter + 1
    return {
      ...base, maxAge: 23, minPot,
      title: `Sucessor para ${name}`,
      detail: `Jovem de até 23 anos com potencial ${minPot}+ para assumir a vaga em uma ou duas temporadas.`,
      internal: house.filter((p) => p.age <= 23 && potOf(p) >= minPot - 1),
    }
  }
  const names = rep.starters.filter((k) => k.player?.contractEnd != null && k.player.contractEnd <= season.endYear + 1).map((k) => k.player!.name)
  return {
    ...base,
    title: `Resolver contrato na posição de ${name}`,
    detail: names.length ? `Renove com ${names.join(' e ')} ou já busque o substituto.` : 'O titular está emprestado: negocie a compra ou busque outro nome.',
    internal: [],
  }
}

function buildAlerts(season: Season, xi: Lineup, second: Lineup): Alert[] {
  const out: Alert[] = []
  const squad = selectable(season.players)
  const xiIds = new Set(xi.picks.map((k) => k.player?.id))
  const secondIds = new Set(second.picks.map((k) => k.player?.id))
  const end = season.endYear

  if (squad.length && squad.length < 20) out.push({ severity: 'atencao', title: 'Elenco curto', detail: `${squad.length} jogadores disponíveis. Com lesões e preparo físico pesando no GER dinâmico, o ideal é ter de 22 a 26.` })
  if (squad.length > 32) out.push({ severity: 'info', title: 'Elenco inchado', detail: `${squad.length} jogadores. Quem não joga perde moral e pode ver o potencial cair.` })
  const gks = squad.filter((p) => p.positions[0] === 'GK').length
  if (squad.length && gks < 2) out.push({ severity: 'critico', title: 'Falta goleiro', detail: gks === 0 ? 'Não há goleiro no elenco.' : 'Só um goleiro no elenco: uma lesão deixa o gol com improviso.' })

  for (const p of squad) {
    const key = xiIds.has(p.id)
    const useful = key || secondIds.has(p.id)
    if (p.status === 'elenco' && p.contractEnd != null && p.contractEnd <= end && useful) {
      out.push({ severity: key ? 'critico' : 'atencao', title: `Contrato de ${p.name} acaba em ${p.contractEnd}`, detail: key ? 'É titular e pode sair de graça. Nos últimos 6 meses ele já pode assinar pré-contrato com outro clube.' : 'Faz parte do rodízio e sai de graça ao fim da temporada.', playerId: p.id })
    }
    if (p.morale != null && p.morale <= 2) out.push({ severity: key ? 'atencao' : 'info', title: `${p.name} com moral baixa`, detail: 'Moral baixa derruba o GER dinâmico e pode virar pedido de saída. Dê minutos ou converse com ele.', playerId: p.id })
    if (p.fitness != null && p.fitness <= 2 && useful) out.push({ severity: 'info', title: `${p.name} sem preparo físico`, detail: 'O preparo físico só tira GER, nunca soma. Poupe-o por um ou dois jogos.', playerId: p.id })
    if (p.dynOvr != null && p.dynOvr - p.ovr <= -2 && useful) out.push({ severity: 'atencao', title: `${p.name} em má fase`, detail: `GER dinâmico ${p.dynOvr} contra ${p.ovr} de base. Má fase longa pode baixar o potencial.`, playerId: p.id })
    if (p.dynOvr != null && p.dynOvr - p.ovr >= 2 && !key) out.push({ severity: 'info', title: `${p.name} em alta e fora do time`, detail: `GER dinâmico ${p.dynOvr} contra ${p.ovr} de base. Merece sequência.`, playerId: p.id })
    if (p.injuryProne && key) out.push({ severity: 'info', title: `${p.name} se machuca com frequência`, detail: 'O FC 27 tem risco de recaída. Garanta um reserva à altura.', playerId: p.id })
    const st = p.stats
    if (key && st?.avgRating != null && (st.apps ?? 0) >= 10 && st.avgRating < 6.5) out.push({ severity: 'atencao', title: `${p.name} abaixo do esperado`, detail: `Nota média ${nota(st.avgRating)} em ${st.apps} jogos.`, playerId: p.id })
    if (p.status === 'emprestadoPraNos' && useful) out.push({ severity: 'info', title: `${p.name} está emprestado`, detail: 'Decida antes do fim da temporada se vale comprar em definitivo.', playerId: p.id })
  }

  const played = squad.some((p) => (p.stats?.apps ?? 0) >= 15)
  if (played) {
    for (const p of squad) {
      if (p.age <= 21 && potOf(p) - p.ovr >= 8 && (p.stats?.apps ?? 0) <= 5) {
        out.push({ severity: 'atencao', title: `${p.name} não joga`, detail: `Potencial ${potOf(p)} e só ${p.stats?.apps ?? 0} jogos. No FC 27 o potencial é dinâmico: sem jogar, ele pode cair. Empreste ou dê minutos.`, playerId: p.id })
      }
    }
    const goals = squad.map((p) => p.stats?.goals ?? 0)
    const total = goals.reduce((a, b) => a + b, 0)
    const best = squad.slice().sort((a, b) => (b.stats?.goals ?? 0) - (a.stats?.goals ?? 0))[0]
    const share = total ? (best.stats?.goals ?? 0) / total : 0
    if (total >= 20 && share >= 0.4) out.push({ severity: 'atencao', title: `Gols dependem de ${best.name}`, detail: `${best.stats?.goals} dos ${total} gols do time (${Math.round(share * 100)}%). Se ele parar, o ataque para junto.`, playerId: best.id })
  }

  const paid = squad.filter((p) => p.wage).sort((a, b) => b.wage! - a.wage!).slice(0, 5)
  for (const p of paid) {
    if (!xiIds.has(p.id) && !secondIds.has(p.id)) out.push({ severity: 'atencao', title: `${p.name} ganha muito e não joga`, detail: 'Está entre os 5 maiores salários e fora dos 22 principais.', playerId: p.id })
  }

  const order: Record<Severity, number> = { critico: 0, atencao: 1, info: 2 }
  return out.sort((a, b) => order[a.severity] - order[b.severity])
}

function buildActions(season: Season, xi: Lineup, second: Lineup, target: number): Analysis['actions'] {
  const squad = season.players.filter((p) => p.status === 'elenco')
  const xiIds = new Set(xi.picks.map((k) => k.player?.id))
  const secondIds = new Set(second.picks.map((k) => k.player?.id))
  const end = season.endYear
  const renew: PlayerAction[] = []
  const sell: PlayerAction[] = []
  const loan: PlayerAction[] = []
  const develop: PlayerAction[] = []

  for (const p of squad) {
    const inXi = xiIds.has(p.id)
    const in22 = inXi || secondIds.has(p.id)
    const room = potOf(p) - p.ovr
    const expiring = p.contractEnd != null && p.contractEnd <= end + 1
    const prospect = p.age <= 23 && potOf(p) >= target

    const veteran = p.age >= AGE_LIMIT[p.positions[0]]
    const far = p.ovr <= target - 5

    if (expiring && (inXi || prospect || (in22 && !veteran))) {
      renew.push({
        player: p,
        reason: inXi && veteran
          ? `Titular com ${p.age} anos e contrato até ${p.contractEnd}: renove por um ano ou já busque o substituto`
          : p.contractEnd! <= end ? `Contrato acaba em ${p.contractEnd}: renove já ou perde de graça` : `Contrato até ${p.contractEnd}: renove antes de entrar no último ano`,
      })
    }
    const young = p.age <= 21 && !inXi && room >= 5
    if (young && (!in22 || far)) {
      loan.push({ player: p, reason: in22 ? `Ainda longe do nível do time (GER ${p.ovr}) e com potencial ${potOf(p)}: um ano jogando fora vale mais que o banco` : `Potencial ${potOf(p)} e sem espaço: empréstimo para ganhar minutos` })
    } else if (!in22) {
      if (p.age >= 29) sell.push({ player: p, reason: `${p.age} anos e fora dos 22 principais: o valor só cai daqui em diante` })
      else if (room <= 2) sell.push({ player: p, reason: `Fora dos 22 e já perto do teto (GER ${p.ovr}, pot. ${potOf(p)})` })
      else if (expiring) sell.push({ player: p, reason: `Fora dos 22 e com contrato até ${p.contractEnd}: venda antes de sair de graça` })
    } else if (!inXi && p.age >= AGE_LIMIT[p.positions[0]] + 1) {
      sell.push({ player: p, reason: p.contractEnd != null && p.contractEnd <= end ? `${p.age} anos, reserva e contrato até ${p.contractEnd}: venda em janeiro ou deixe sair` : `${p.age} anos e já é reserva: última boa janela para vender` })
    }
    if (in22 && !(young && far) && p.age <= 23 && potOf(p) >= target + 1 && room >= 3) {
      develop.push({ player: p, reason: `Pode chegar a ${potOf(p)}. Jogar bem sobe o potencial; ficar no banco derruba` })
    }
  }
  renew.sort((a, b) => (a.player.contractEnd ?? 0) - (b.player.contractEnd ?? 0) || b.player.ovr - a.player.ovr)
  sell.sort((a, b) => (b.player.value ?? 0) - (a.player.value ?? 0))
  loan.sort((a, b) => potOf(b.player) - potOf(a.player))
  develop.sort((a, b) => potOf(b.player) - potOf(a.player))
  return { renew, sell, loan, develop }
}

export function analyze(season: Season, career?: { targetOvr?: number }): Analysis {
  const squad = selectable(season.players)
  const xi = bestLineup(squad, season.formation)
  const xiIds = new Set(xi.picks.map((k) => k.player?.id))
  const second = bestLineup(squad.filter((p) => !xiIds.has(p.id)), season.formation)
  const target = career?.targetOvr ?? Math.round(xi.avg)

  const order = [...new Set(slotsOf(season.formation).map((s) => s.pos))]
  const positions = order.map((pos) => positionReport(pos, xi, second, season, target))
  const priorities = positions
    .map((rep) => priorityFor(rep, season, target))
    .filter((p): p is Priority => !!p)
    .sort((a, b) => a.health - b.health)

  const xiPlayers = xi.picks.flatMap((k) => (k.player ? [k.player] : []))
  const formations = FORMATION_NAMES.map((f) => ({ formation: f, avg: bestLineup(squad, f).avg })).sort((a, b) => b.avg - a.avg)

  return {
    xi, second, target, positions, priorities,
    alerts: buildAlerts(season, xi, second),
    actions: buildActions(season, xi, second, target),
    kpis: {
      squadSize: squad.length,
      xiAvg: xi.avg,
      squadAvg: avg(squad.map((p) => p.ovr)),
      xiAge: avg(xiPlayers.map((p) => p.age)),
      squadAge: avg(squad.map((p) => p.age)),
      totalValue: squad.reduce((a, p) => a + (p.status === 'elenco' ? p.value ?? 0 : 0), 0),
      wageBill: squad.reduce((a, p) => a + (p.wage ?? 0), 0),
      u23: season.players.filter((p) => p.age <= 23 && potOf(p) >= target).length,
    },
    formations,
  }
}

/** Como um alvo do mercado se compara a quem já está no clube naquela posição. */
export function evaluateTarget(t: { positions: Pos[]; ovr: number; pot: number; age: number }, a: Analysis): { pos: Pos; verdict: string; gain: number } | undefined {
  let best: { pos: Pos; verdict: string; gain: number } | undefined
  for (const pos of t.positions) {
    const rep = a.positions.find((r) => r.pos === pos)
    if (!rep) continue
    const worstStarter = Math.min(...rep.starters.map((k) => (k.player ? k.rating : 0)))
    const gain = t.ovr - worstStarter
    let verdict: string
    if (rep.starters.some((k) => !k.player)) verdict = `Preenche a vaga aberta de ${POS_LABEL[pos]}`
    else if (gain >= 1) verdict = `Entra como titular de ${POS_LABEL[pos]} (+${gain} de GER na vaga)`
    else if (rep.backupAvg == null || t.ovr > rep.backupAvg) verdict = `Melhora o banco de ${POS_LABEL[pos]}`
    else if (t.age <= 23 && t.pot >= worstStarter + 1) verdict = `Aposta: pode passar o titular de ${POS_LABEL[pos]} (pot. ${t.pot})`
    else verdict = `Não melhora ${POS_LABEL[pos]} hoje`
    if (!best || gain > best.gain) best = { pos, verdict, gain }
  }
  return best
}
