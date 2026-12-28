import { describe, expect, it } from 'vitest'
import type { Player, Pos, Season } from './types'
import { bestLineup } from './lineup'
import { analyze, evaluateTarget } from './analysis'
import { guessMapping, parseTable, rowsToPlayers } from './importer'
import { endYearOf, money, nextLabel, parseMoney } from './format'
import { compareSeasons } from './compare'
import { parsePositions, penalty } from './positions'
import { demoCareer } from './demo'

let n = 0
const pl = (name: string, positions: Pos[], ovr: number, extra: Partial<Player> = {}): Player => ({
  id: `p${++n}`, name, positions, ovr, pot: ovr, age: 26, status: 'elenco', ...extra,
})

const season = (players: Player[], formation = '4-3-3'): Season => ({
  id: 's', label: '2026/27', endYear: 2027, formation, players, competitions: [], transfers: [], targets: [],
})

// Elenco 4-3-3 completo de GER 80, com um reserva 78 por posição.
function fullSquad(): Player[] {
  const xi: Pos[] = ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CM', 'LW', 'ST', 'RW']
  return [...xi.map((p, i) => pl(`T${i} ${p}`, [p], 80)), ...xi.map((p, i) => pl(`R${i} ${p}`, [p], 78))]
}

describe('posições', () => {
  it('entende siglas em português, inglês e posições antigas', () => {
    expect(parsePositions('ATA / PE, MEI')).toEqual(['ST', 'LW', 'CAM'])
    expect(parsePositions('RWB CF')).toEqual(['RB', 'ST'])
  })
  it('pune improviso e proíbe jogador de linha no gol', () => {
    expect(penalty(['RW', 'RM'], 'RW')).toBe(0)
    expect(penalty(['RW', 'RM'], 'RM')).toBe(1)
    expect(penalty(['RM'], 'RW')).toBe(1)
    expect(penalty(['ST'], 'CB')).toBe(12)
    expect(penalty(['ST'], 'GK')).toBeGreaterThanOrEqual(60)
  })
})

describe('melhor escalação', () => {
  it('põe cada um na sua posição e escolhe os melhores', () => {
    const xi = bestLineup(fullSquad(), '4-3-3')
    expect(xi.picks.every((k) => k.player && k.penalty === 0 && k.player.ovr === 80)).toBe(true)
    expect(xi.avg).toBe(80)
  })
  it('prefere o polivalente onde ele rende mais para o time', () => {
    const squad = fullSquad().filter((p) => !p.name.includes('RB'))
    squad.push(pl('Coringa', ['CB', 'RB'], 85))
    const xi = bestLineup(squad, '4-3-3')
    expect(xi.picks.find((k) => k.pos === 'RB')?.player?.name).toBe('Coringa')
  })
  it('deixa vaga vazia quando não há jogador', () => {
    const xi = bestLineup([pl('A', ['ST'], 80)], '4-3-3')
    expect(xi.picks.filter((k) => k.player)).toHaveLength(1)
    expect(xi.picks.find((k) => k.pos === 'ST')?.player?.name).toBe('A')
  })
})

describe('análise do elenco', () => {
  it('elenco equilibrado não gera prioridade', () => {
    const a = analyze(season(fullSquad()))
    expect(a.priorities).toHaveLength(0)
    expect(a.positions.every((p) => p.level === 'forte' || p.level === 'ok')).toBe(true)
  })
  it('aponta a posição com titular fraco como a pior e pede titular', () => {
    const squad = fullSquad().map((p) => (p.positions[0] === 'ST' ? { ...p, ovr: p.ovr - 9 } : p))
    const a = analyze(season(squad))
    const worst = a.positions.slice().sort((x, y) => x.health - y.health)[0]
    expect(worst.pos).toBe('ST')
    expect(a.priorities[0]).toMatchObject({ pos: 'ST', kind: 'titular' })
    expect(a.priorities[0].minOvr).toBeGreaterThanOrEqual(a.target)
  })
  it('pede reserva quando não há ninguém atrás do titular', () => {
    const squad = fullSquad().filter((p) => p.name !== 'R0 GK')
    const a = analyze(season(squad))
    const gk = a.positions.find((p) => p.pos === 'GK')!
    expect(gk.reasons.some((r) => r.category === 'profundidade')).toBe(true)
    expect(a.alerts.some((x) => x.title === 'Falta goleiro')).toBe(true)
  })
  it('avisa de titular em fim de contrato e de veterano sem sucessor', () => {
    const squad = fullSquad()
    squad[9] = { ...squad[9], contractEnd: 2027, age: 34 }
    const a = analyze(season(squad))
    const st = a.positions.find((p) => p.pos === 'ST')!
    expect(st.reasons.map((r) => r.category)).toEqual(expect.arrayContaining(['contrato', 'idade']))
    expect(a.alerts[0].severity).toBe('critico')
    expect(a.actions.renew.map((x) => x.player.id)).toContain(squad[9].id)
  })
  it('reconhece o sucessor da base', () => {
    const squad = fullSquad()
    squad[9] = { ...squad[9], age: 33 }
    squad.push(pl('Joia', ['ST'], 68, { age: 18, pot: 86, status: 'base' }))
    const st = analyze(season(squad)).positions.find((p) => p.pos === 'ST')!
    expect(st.successor?.name).toBe('Joia')
  })
  it('sugere empréstimo para jovem sem espaço e venda para veterano encostado', () => {
    const squad = fullSquad()
    squad.push(pl('Garoto', ['CM'], 66, { age: 19, pot: 84 }), pl('Veterano', ['CB'], 74, { age: 32 }))
    const a = analyze(season(squad))
    expect(a.actions.loan.map((x) => x.player.name)).toContain('Garoto')
    expect(a.actions.sell.map((x) => x.player.name)).toContain('Veterano')
  })
  it('avalia um alvo do mercado contra o titular atual', () => {
    const a = analyze(season(fullSquad()))
    expect(evaluateTarget({ positions: ['ST'], ovr: 84, pot: 86, age: 25 }, a)?.gain).toBe(4)
    expect(evaluateTarget({ positions: ['ST'], ovr: 70, pot: 72, age: 29 }, a)?.verdict).toMatch(/Não melhora/)
  })
  it('alvo para posição sem ninguém preenche a vaga', () => {
    const a = analyze(season(fullSquad().filter((p) => p.positions[0] !== 'GK')))
    expect(evaluateTarget({ positions: ['GK'], ovr: 75, pot: 80, age: 25 }, a)?.verdict).toMatch(/vaga aberta/)
  })
  it('ordena as formações pela força do XI', () => {
    const a = analyze(season(fullSquad()))
    expect(a.formations[0].avg).toBeGreaterThanOrEqual(a.formations[1].avg)
    expect(a.formations.find((f) => f.formation === '4-3-3')?.avg).toBe(80)
  })
})

describe('importação', () => {
  const text = `Nome\tIdade\tPosição\tGER\tPotencial\tValor\tSalário\tContrato\tGols\tNota\tMoral
Bruno Fernandes\t32\tMEI/MC\t86\t86\t€40M\t€250K\t30/06/2027\t17\t7,65\tFeliz
Joia\t17\tATA\t64\t82-90\t1.200.000\t5 mil\t2029\t\t\t
\t\t\t\t\t\t\t\t\t\t`
  it('reconhece cabeçalhos em português e converte os valores', () => {
    const table = parseTable(text)
    const map = guessMapping(table.headers)
    expect(map.slice(0, 5)).toEqual(['name', 'age', 'positions', 'ovr', 'pot'])
    const { players, skipped } = rowsToPlayers(table, map)
    expect(skipped).toBe(0)
    expect(players[0]).toMatchObject({ name: 'Bruno Fernandes', positions: ['CAM', 'CM'], ovr: 86, value: 40_000_000, wage: 250_000, contractEnd: 2027, morale: 4 })
    expect(players[0].stats).toMatchObject({ goals: 17, avgRating: 7.65 })
    expect(players[1]).toMatchObject({ pot: 82, potMax: 90, value: 1_200_000, wage: 5_000 })
  })
  it('mantém o id de quem já existe na carreira', () => {
    const table = parseTable(text)
    const { players } = rowsToPlayers(table, guessMapping(table.headers), new Map([['bruno fernandes', 'abc']]))
    expect(players[0].id).toBe('abc')
  })
  it('lê CSV com vírgula e aspas', () => {
    const t = parseTable('name,position,overall\n"Silva, João",ST,80')
    expect(t.rows[0]).toEqual(['Silva, João', 'ST', '80'])
    expect(guessMapping(t.headers)).toEqual(['name', 'positions', 'ovr'])
  })
})

describe('formatos', () => {
  it('dinheiro', () => {
    expect(parseMoney('€45.5M')).toBe(45_500_000)
    expect(parseMoney('45,5 mi')).toBe(45_500_000)
    expect(parseMoney('120K')).toBe(120_000)
    expect(parseMoney('1.200.000')).toBe(1_200_000)
    expect(money(45_500_000)).toBe('€45,5 mi')
    expect(money(undefined)).toBe('–')
  })
  it('temporadas', () => {
    expect(endYearOf('2026/27')).toBe(2027)
    expect(endYearOf('2027-2028')).toBe(2028)
    expect(nextLabel('2026/27')).toBe('2027/28')
    expect(nextLabel('2099/00')).toBe('2100/01')
  })
})

describe('carreira de exemplo', () => {
  const career = demoCareer()
  it('liga os jogadores entre as temporadas', () => {
    const c = compareSeasons(career.seasons[0], career.seasons[1])
    expect(c.left.map((p) => p.name)).toContain('Casemiro')
    expect(c.arrived).toHaveLength(2)
    expect(c.stayed.find((d) => d.name === 'Leny Yoro')?.dOvr).toBe(3)
  })
  it('gera análise completa', () => {
    const a = analyze(career.seasons[0])
    expect(a.xi.picks.every((k) => k.player)).toBe(true)
    expect(a.priorities.length).toBeGreaterThan(0)
    expect(a.alerts.length).toBeGreaterThan(0)
  })
})
