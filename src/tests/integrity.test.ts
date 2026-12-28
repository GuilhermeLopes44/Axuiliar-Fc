import { describe, expect, it } from 'vitest'
import { TABLE_NAMES, TABLES } from '../domain/schema'
import { countRows, emptyDb, rows, upsert, type Database } from '../domain/model'
import { checkDb, coerceRow, errorsOf, parseNumber } from '../domain/integrity'
import { coverage, provenance } from '../domain/audit'
import { campaignsOf, evolution, leagueCampaign, managementTotals, seasonTotals, seasonsOf, squadOf, titlesOf, matchDetail } from '../domain/analytics'
import { balanceOf, signingReviews } from '../domain/market'
import { dependencyOf, efficiencyOf, recommendationsOf } from '../domain/insights'
import { legendsOf, recordsOf, timelineOf } from '../domain/museum'
import { plannerSeason } from '../domain/planner/adapter'
import { demoCareer } from '../domain/demo'
import { archiveDb, archiveText } from './fixtures'

// Os números esperados aqui foram copiados das páginas de conferência do próprio PDF do acervo
// (painel, campanhas derivadas, evolução individual e auditoria de cobertura). Se o app discordar do acervo, o teste cai.

const db = archiveDb()
const r1 = (v: number | null) => (v == null ? null : Math.round(v * 1000) / 10)
const r2 = (v: number | null) => (v == null ? null : Math.round(v * 100) / 100)

describe('acervo: integridade', () => {
  it('carrega todas as tabelas do acervo com as contagens originais, sem perder linha', () => {
    const raw = JSON.parse(archiveText()).tabelas as Record<string, unknown[]>
    for (const t of TABLE_NAMES) expect(db[t].length, t).toBe((raw[t] ?? []).length)
    expect(countRows(db)).toBe(604)
    expect({ partidas: db.partidas.length, eventos: db.eventos.length, jogadores: db.jogadores.length, elenco: db.elenco.length }).toEqual({ partidas: 90, eventos: 162, jogadores: 39, elenco: 52 })
  })

  it('não tem erro de chave, referência, tipo ou coerência', () => {
    expect(errorsOf(checkDb(db))).toEqual([])
  })

  it('preserva os IDs originais', () => {
    const has = (t: keyof Database, id: string) => db[t].some((r) => r[TABLES[t].pk] === id)
    expect(has('temporadas', '2026-27') && has('temporadas', '2027-28')).toBe(true)
    expect(has('jogadores', 'bruno_fernandes') && has('jogadores', 'endrick')).toBe(true)
    expect(has('eventos', 'EV0001') && has('transferencias', 'TR001') && has('lesoes', 'L001') && has('premios', 'PR001')).toBe(true)
    expect(has('partidas', '2027-28_PL_26')).toBe(true)
  })

  it('todo fato aponta para uma fonte que existe', () => {
    const p = provenance(db)
    expect(p.totalSemFonte).toBe(0)
    expect(p.fontes.map((f) => f.fonte_id).sort()).toEqual(['ANUARIO_26', 'CALCULO', 'CAPTURAS_28', 'DOC_26', 'HISTORICO'])
  })

  it('mantém vazio como vazio: o que o acervo não informa não vira zero', () => {
    const semPlacar = rows(db, 'partidas').filter((p) => p.qualidade_placar === 'Sem placar')
    expect(semPlacar.map((p) => p.adversario).sort()).toEqual(['Everton', 'Leeds United', 'Manchester City'])
    for (const p of semPlacar) expect([p.gols_pro, p.gols_contra]).toEqual([null, null])
    const semOverall = rows(db, 'elenco').filter((e) => e.overall_base == null)
    expect(semOverall.length).toBe(48)
    expect(rows(db, 'campanhas').find((c) => c.campanha_id === '2026-27_UCL')?.jogos ?? null).toBeNull()
  })
})

describe('acervo: números conferidos com o PDF', () => {
  it('liga 2026/27 e 2027/28', () => {
    const a = leagueCampaign(db, '2026-27')!, b = leagueCampaign(db, '2027-28')!
    expect([a.posicao, a.pontos, a.jogos, a.vitorias, a.empates, a.derrotas, a.gols_pro, a.gols_contra, a.saldo]).toEqual([3, 72, 38, 20, 12, 6, 68, 44, 24])
    expect([b.posicao, b.pontos, b.jogos, b.vitorias, b.empates, b.derrotas, b.gols_pro, b.gols_contra, b.saldo]).toEqual([1, 88, 38, 27, 7, 4, 89, 33, 56])
    expect([r1(a.aproveitamento), r1(a.taxaVitorias), r2(a.golsPorJogo), r2(a.sofridosPorJogo)]).toEqual([63.2, 52.6, 1.79, 1.16])
    expect([r1(b.aproveitamento), r1(b.taxaVitorias), r2(b.golsPorJogo), r2(b.sofridosPorJogo)]).toEqual([77.2, 71.1, 2.34, 0.87])
  })

  it('campanhas derivadas de 2027/28', () => {
    const by = Object.fromEntries(campaignsOf(db, '2027-28').map((c) => [c.competicao_id, [r1(c.taxaVitorias), r1(c.aproveitamento), r2(c.golsPorJogo), r2(c.sofridosPorJogo)]]))
    expect(by.FA).toEqual([80, 86.7, 2.8, 0.4])
    expect(by.UCL).toEqual([66.7, 73.3, 2.53, 1.33])
    expect(by.EFL).toEqual([50, 50, 0.5, 1.5])
    expect(by.CS).toEqual([0, 33.3, 2, 2])
    expect(by.USC).toEqual([0, 33.3, 0, 0])
  })

  it('totais da gestão e títulos', () => {
    const [t1, t2] = seasonsOf(db)
    const g1 = managementTotals(t1), g2 = managementTotals(t2)
    expect([g1.jogos, g1.vitorias, g1.empates, g1.derrotas, g1.gols_pro, g1.gols_contra, r1(g1.taxaVitorias)]).toEqual([47, 36, 7, 4, 93, 36, 76.6])
    expect([g2.jogos, g2.vitorias, g2.empates, g2.derrotas, g2.gols_pro, g2.gols_contra, r1(g2.taxaVitorias)]).toEqual([62, 42, 13, 7, 144, 60, 67.7])
    const s2 = seasonTotals(db, '2027-28')
    expect([s2.jogos, s2.vitorias, s2.empates, s2.derrotas, s2.gols_pro, s2.gols_contra]).toEqual([62, 42, 13, 7, 144, 60])
    expect([titlesOf(db, '2026-27').length, titlesOf(db, '2027-28').length, titlesOf(db).length]).toEqual([2, 3, 5])
  })

  it('a temporada sem total de uma campanha avisa a cobertura em vez de somar pela metade em silêncio', () => {
    const s1 = seasonTotals(db, '2026-27')
    expect(s1.comTotais).toBeLessThan(s1.campanhas)
  })

  it('evolução individual', () => {
    const evo = Object.fromEntries(evolution(db, '2026-27', '2027-28').map((e) => [e.jogador.jogador_id, e]))
    const line = (id: string) => { const e = evo[id]; return [e.antes?.jogos, e.depois?.jogos, e.antes?.gols, e.depois?.gols, e.antes?.assistencias, e.depois?.assistencias, r2(e.gaJAntes), r2(e.gaJDepois)] }
    expect(line('bruno_fernandes')).toEqual([53, 60, 19, 18, 13, 24, 0.6, 0.7])
    expect(line('vinicius_junior')).toEqual([32, 47, 16, 24, 9, 11, 0.78, 0.74])
    expect(line('endrick')).toEqual([29, 55, 12, 48, 5, 13, 0.59, 1.11])
    expect(evo.endrick.tendencia).toBe('evolução')
    const cunha = Object.values(evo).find((e) => /cunha/i.test(e.jogador.nome))!
    expect([cunha.antes?.jogos, cunha.depois?.jogos, r2(cunha.gaJAntes), r2(cunha.gaJDepois), cunha.tendencia]).toEqual([42, 20, 0.43, 0.1, 'regressão'])
  })

  it('auditoria de cobertura: controle da campanha contra o registro de partidas', () => {
    const c = Object.fromEntries(coverage(db).map((x) => [`${x.temporada_id}_${x.competicao_id}`, x]))
    const pl26 = c['2026-27_PL'], pl27 = c['2027-28_PL'], ucl26 = c['2026-27_UCL'], ucl27 = c['2027-28_UCL']
    expect([pl26.controle.jogos, pl26.log.jogos, pl26.log.gols_pro, pl26.log.gols_contra, pl26.log.vitorias, pl26.estado]).toEqual([38, 12, 21, 14, 7, 'Cobertura parcial'])
    expect([pl27.controle.jogos, pl27.log.jogos, pl27.log.gols_pro, pl27.log.gols_contra, pl27.log.vitorias, pl27.estado]).toEqual([38, 36, 85, 31, 26, 'Cobertura parcial'])
    expect([ucl26.log.jogos, ucl26.log.gols_pro, ucl26.log.gols_contra, ucl26.log.vitorias, ucl26.estado]).toEqual([9, 19, 4, 8, 'Sem total de referência'])
    expect([ucl27.log.jogos, ucl27.log.gols_pro, ucl27.log.gols_contra, ucl27.log.vitorias, ucl27.estado]).toEqual([15, 38, 20, 10, 'Conciliado'])
    for (const k of ['2026-27_FA', '2027-28_FA', '2027-28_EFL', '2027-28_CS', '2027-28_USC']) expect(c[k].estado, k).toBe('Conciliado')
    expect(coverage(db).some((x) => x.estado === 'Divergente')).toBe(false)
  })

  it('mercado: taxas por temporada de chegada', () => {
    const a = balanceOf(db, '2026-27'), b = balanceOf(db, '2027-28')
    expect(a.gasto).toBe(223_840_501)
    expect(b.gasto).toBe(288_100_000)
    expect((a.receita ?? 0) + (b.receita ?? 0)).toBe(30_900_000)
    const endrick = signingReviews(db).find((r) => r.deal.jogador_id === 'endrick')
    expect(endrick && endrick.jogos != null && endrick.uso !== 'Sem dados').toBe(true)
  })
})

describe('análises: só afirmam o que os dados sustentam', () => {
  it('eficiência conta apenas partidas com placar e diz quantas ficaram de fora', () => {
    const e = efficiencyOf(db, '2027-28', 'PL')
    expect([e.jogos, e.semPlacar]).toEqual([36, 2])
  })

  it('dependência soma 100% dos gols registrados e toda recomendação traz evidência', () => {
    const d = dependencyOf(db, '2027-28')
    expect(Math.round(d.linhas.reduce((n, l) => n + l.fatia, 0) * 1000)).toBe(1000)
    expect(d.linhas[0].line.jogador.jogador_id).toBe('endrick')
    const recs = recommendationsOf(db, '2027-28')
    expect(recs.length).toBeGreaterThan(3)
    for (const r of recs) { expect(r.evidencia).toMatch(/\d/); expect(r.tabelas.length).toBeGreaterThan(0) }
  })

  it('gols com autor nunca passam do placar', () => {
    for (const p of rows(db, 'partidas')) {
      const d = matchDetail(db, p.partida_id)!
      if (p.gols_pro != null) expect(d.golsComAutor, p.partida_id).toBeLessThanOrEqual(p.gols_pro)
    }
  })

  it('museu: recordes, ídolos e linha do tempo saem do registro', () => {
    expect(recordsOf(db).find((r) => r.titulo === 'Mais gols em uma temporada')?.detalhe).toContain('Endrick')
    const bruno = legendsOf(db).find((l) => l.jogador.jogador_id === 'bruno_fernandes')!
    expect([bruno.temporadas, bruno.jogos, bruno.gols, bruno.assistencias]).toEqual([2, 113, 37, 37])
    expect(timelineOf(db).filter((t) => t.tipo === 'título').length).toBe(5)
  })

  it('planejador de XI se recusa a montar time com 4 jogadores avaliados', () => {
    const p = plannerSeason(db, '2027-28')
    expect(p.season).toBeUndefined()
    expect(p.usados).toBeLessThan(11)
  })
})

describe('validação', () => {
  it('lê números no formato brasileiro e recusa texto solto', () => {
    expect(parseNumber('€ 60.625.001', 'money')).toBe(60_625_001)
    expect(parseNumber('18,5 mi', 'money')).toBe(18_500_000)
    expect(parseNumber('7,4', 'num')).toBe(7.4)
    expect(parseNumber('', 'int')).toBeNull()
    expect(parseNumber('doze', 'int')).toBeUndefined()
  })

  it('célula vazia vira nulo, zero continua zero', () => {
    const { row, errors } = coerceRow('elenco', { elenco_id: 'x', temporada_id: 't', jogador_id: 'j', jogos: '', gols: '0', assistencias: null })
    expect(errors).toEqual([])
    expect([row.jogos, row.gols, row.assistencias]).toEqual([null, 0, null])
  })

  it('aponta referência quebrada, chave repetida, opção inválida e placar incoerente', () => {
    let bad: Database = upsert(db, 'elenco', { elenco_id: 'x1', temporada_id: '2099-00', jogador_id: 'ninguem' })
    bad = { ...bad, jogadores: [...bad.jogadores, { ...bad.jogadores[0] }] }
    bad = upsert(bad, 'partidas', { partida_id: 'p_x', temporada_id: '2027-28', competicao_id: 'PL', adversario: 'Teste', mando: 'Lua', gols_pro: 3, gols_contra: 0, resultado: 'D', qualidade_placar: 'Registrado' })
    const codes = checkDb(bad).map((i) => `${i.table}:${i.code}`)
    expect(codes).toContain('elenco:referencia')
    expect(codes).toContain('jogadores:duplicado')
    expect(codes).toContain('partidas:opcao')
    expect(codes).toContain('partidas:coerencia')
  })

  it('banco vazio é válido', () => {
    expect(checkDb(emptyDb())).toEqual([])
  })
})

describe('carreira de teste', () => {
  const demo = demoCareer(new Date('2026-01-01T00:00:00Z'))
  it('nasce marcada como teste, com clube fictício e fonte de teste em tudo', () => {
    expect(demo.origem).toBe('teste')
    expect(rows(demo.db, 'fontes').map((f) => f.tipo)).toEqual(['Dados de teste'])
    expect(provenance(demo.db).totalSemFonte).toBe(0)
    expect(JSON.stringify(demo.db)).not.toMatch(/Manchester|United/)
  })
  it('é íntegra e alimenta o planejador', () => {
    expect(errorsOf(checkDb(demo.db))).toEqual([])
    expect(plannerSeason(demo.db, '2031-32').season?.players.length).toBeGreaterThanOrEqual(11)
    expect(squadOf(demo.db, '2030-31').length).toBe(21)
  })
  it('é sempre a mesma', () => {
    expect(JSON.stringify(demoCareer(new Date('2026-01-01T00:00:00Z')).db)).toBe(JSON.stringify(demo.db))
  })
})
