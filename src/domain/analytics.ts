import { byId, rows, type Campanha, type Clube, type Competicao, type Database, type Elenco, type Evento, type Jogador, type Nota, type Partida, type Temporada, type Treinador } from './model'

// Consultas e indicadores. Tudo aqui é função pura sobre o banco: nada lê tela nem armazenamento.
// null significa "não informado" e atravessa os cálculos sem virar zero.

type N = number | null

/** Soma só o que é conhecido. Sem nenhum valor conhecido, o resultado é null (não zero). */
export const sumKnown = (xs: (N | undefined)[]): N => {
  const k = xs.filter((x): x is number => typeof x === 'number')
  return k.length ? k.reduce((a, b) => a + b, 0) : null
}
export const div = (a: N | undefined, b: N | undefined): N => (typeof a === 'number' && typeof b === 'number' && b !== 0 ? a / b : null)
export const sub = (a: N | undefined, b: N | undefined): N => (typeof a === 'number' && typeof b === 'number' ? a - b : null)
const plus = (a: N | undefined, b: N | undefined): N => (typeof a === 'number' && typeof b === 'number' ? a + b : null)

/** "2026-27" → "2026/27". */
export const seasonLabel = (id: string): string => id.replace(/^(\d{4})-(\d{2})$/, '$1/$2')

export const seasonsOf = (db: Database): Temporada[] => [...rows(db, 'temporadas')].sort((a, b) => a.temporada_id.localeCompare(b.temporada_id))
export const clubOf = (db: Database, tid: string): Clube | undefined => {
  const t = byId(db, 'temporadas').get(tid)
  return t?.clube_id ? byId(db, 'clubes').get(t.clube_id) : undefined
}
export const coachOf = (db: Database, tid: string): Treinador | undefined => {
  const t = byId(db, 'temporadas').get(tid)
  return t?.treinador_id ? byId(db, 'treinadores').get(t.treinador_id) : undefined
}
export const previousSeason = (db: Database, tid: string): Temporada | undefined => {
  const all = seasonsOf(db)
  return all[all.findIndex((t) => t.temporada_id === tid) - 1]
}

export interface CampaignLine extends Campanha {
  competicao?: Competicao
  saldo: N
  /** (3V+E) / 3J: o aproveitamento que a campanha teria numa tabela de pontos. */
  aproveitamento: N
  taxaVitorias: N
  golsPorJogo: N
  sofridosPorJogo: N
}

export const pointsRate = (v: N | undefined, e: N | undefined, j: N | undefined): N => (typeof v === 'number' && typeof e === 'number' && typeof j === 'number' && j > 0 ? (3 * v + e) / (3 * j) : null)

const ORDER_TIPO = ['Liga', 'Continental', 'Copa', 'Supercopa', 'Pré-temporada', 'Outro']

export function campaignsOf(db: Database, tid: string): CampaignLine[] {
  const comps = byId(db, 'competicoes')
  return rows(db, 'campanhas').filter((c) => c.temporada_id === tid).map((c) => ({
    ...c, competicao: comps.get(c.competicao_id), saldo: sub(c.gols_pro, c.gols_contra), aproveitamento: pointsRate(c.vitorias, c.empates, c.jogos),
    taxaVitorias: div(c.vitorias, c.jogos), golsPorJogo: div(c.gols_pro, c.jogos), sofridosPorJogo: div(c.gols_contra, c.jogos),
  })).sort((a, b) => ORDER_TIPO.indexOf(a.competicao?.tipo ?? 'Outro') - ORDER_TIPO.indexOf(b.competicao?.tipo ?? 'Outro'))
}

export interface Totals {
  jogos: N; vitorias: N; empates: N; derrotas: N; gols_pro: N; gols_contra: N; saldo: N; aproveitamento: N; taxaVitorias: N
  /** Quantas campanhas da temporada existem e quantas têm totais para somar. */
  campanhas: number
  comTotais: number
}

/** Totais do clube na temporada, somando só as campanhas que têm números. */
export function seasonTotals(db: Database, tid: string): Totals {
  const all = campaignsOf(db, tid)
  const known = all.filter((c) => c.jogos != null)
  const s = (k: 'jogos' | 'vitorias' | 'empates' | 'derrotas' | 'gols_pro' | 'gols_contra') => sumKnown(known.map((c) => c[k]))
  const t = { jogos: s('jogos'), vitorias: s('vitorias'), empates: s('empates'), derrotas: s('derrotas'), gols_pro: s('gols_pro'), gols_contra: s('gols_contra') }
  return { ...t, saldo: sub(t.gols_pro, t.gols_contra), aproveitamento: pointsRate(t.vitorias, t.empates, t.jogos), taxaVitorias: div(t.vitorias, t.jogos), campanhas: all.length, comTotais: known.length }
}

/** Os números da passagem do treinador, com o recorte que o acervo declara (nem sempre é a temporada inteira). */
export function managementTotals(t: Temporada): Totals & { recorte: string | null } {
  return {
    jogos: t.j_gestao, vitorias: t.v_gestao, empates: t.e_gestao, derrotas: t.d_gestao, gols_pro: t.gp_gestao, gols_contra: t.gc_gestao,
    saldo: sub(t.gp_gestao, t.gc_gestao), aproveitamento: pointsRate(t.v_gestao, t.e_gestao, t.j_gestao), taxaVitorias: div(t.v_gestao, t.j_gestao),
    campanhas: 0, comTotais: 0, recorte: t.recorte_gestao,
  }
}

export const titlesOf = (db: Database, tid?: string): CampaignLine[] =>
  seasonsOf(db).filter((t) => !tid || t.temporada_id === tid).flatMap((t) => campaignsOf(db, t.temporada_id).filter((c) => c.titulo === 1))

export const leagueCampaign = (db: Database, tid: string): CampaignLine | undefined => campaignsOf(db, tid).find((c) => c.competicao?.tipo === 'Liga')

export interface ProgressPoint { rodada: number; pontos: N; posicao: N; observacao: string | null }
/** A caminhada na liga, pelos boletins que têm rodada. */
export function leagueProgress(db: Database, tid: string): ProgressPoint[] {
  return rows(db, 'boletins').filter((b) => b.temporada_id === tid && b.rodada != null)
    .map((b) => ({ rodada: b.rodada as number, pontos: b.pontos, posicao: b.posicao, observacao: b.observacao })).sort((a, b) => a.rodada - b.rodada)
}

/** Partidas na ordem em que foram registradas, que é a ordem cronológica do acervo. */
export const matchesOf = (db: Database, tid?: string, cid?: string): Partida[] =>
  rows(db, 'partidas').filter((p) => (!tid || p.temporada_id === tid) && (!cid || p.competicao_id === cid))

export const hasScore = (p: Partida): p is Partida & { gols_pro: number; gols_contra: number } => p.gols_pro != null && p.gols_contra != null

export const eventCount = (e: Evento): number => e.quantidade ?? 1
export const isGoal = (e: Evento): boolean => e.tipo === 'Gol'

export interface PlayerLine {
  jogador: Jogador
  elenco: Elenco
  ga: N
  gaPorJogo: N
  /** Média das notas de partida registradas na temporada e quantas são. */
  notaMedia: N
  notas: number
  emprestado: boolean
}

export function squadOf(db: Database, tid: string): PlayerLine[] {
  const players = byId(db, 'jogadores')
  const inSeason = new Set(matchesOf(db, tid).map((p) => p.partida_id))
  const ratings = new Map<string, number[]>()
  for (const n of rows(db, 'notas')) if (inSeason.has(n.partida_id)) ratings.set(n.jogador_id, [...(ratings.get(n.jogador_id) ?? []), n.nota])
  return rows(db, 'elenco').filter((e) => e.temporada_id === tid).flatMap((e) => {
    const jogador = players.get(e.jogador_id)
    if (!jogador) return []
    const r = ratings.get(e.jogador_id) ?? []
    const ga = plus(e.gols, e.assistencias)
    return [{ jogador, elenco: e, ga, gaPorJogo: div(ga, e.jogos), notaMedia: r.length ? r.reduce((a, b) => a + b, 0) / r.length : null, notas: r.length, emprestado: /^emprestad/i.test(e.situacao ?? '') }]
  })
}

export type RankKey = 'gols' | 'assistencias' | 'ga' | 'gaPorJogo' | 'jogos' | 'notaMedia' | 'sem_sofrer_gols'
export const rankValue = (l: PlayerLine, key: RankKey): N =>
  key === 'ga' ? l.ga : key === 'gaPorJogo' ? l.gaPorJogo : key === 'notaMedia' ? l.notaMedia : l.elenco[key]

/** Ranking por um indicador. Quem não tem o número fica de fora, não entra como zero. */
export function ranking(lines: PlayerLine[], key: RankKey, opts: { minJogos?: number; minNotas?: number } = {}): PlayerLine[] {
  return lines.filter((l) => rankValue(l, key) != null && (l.elenco.jogos ?? 0) >= (opts.minJogos ?? 0) && l.notas >= (opts.minNotas ?? 0))
    .sort((a, b) => (rankValue(b, key) as number) - (rankValue(a, key) as number) || (b.elenco.jogos ?? 0) - (a.elenco.jogos ?? 0))
}

export type Trend = 'evolução' | 'regressão' | 'estável' | 'sem base'
export interface Evolution {
  jogador: Jogador
  antes?: Elenco
  depois?: Elenco
  dJogos: N; dGols: N; dAssistencias: N; dGa: N
  gaJAntes: N; gaJDepois: N; dGaJ: N
  dOverall: N
  tendencia: Trend
}

export const MIN_JOGOS_TENDENCIA = 10
export const LIMIAR_TENDENCIA = 0.1

/** Compara cada jogador entre duas temporadas. Tendência só existe com pelo menos 10 jogos em cada uma. */
export function evolution(db: Database, antes: string, depois: string): Evolution[] {
  const a = new Map(squadOf(db, antes).map((l) => [l.jogador.jogador_id, l]))
  const b = new Map(squadOf(db, depois).map((l) => [l.jogador.jogador_id, l]))
  const ids = [...new Set([...a.keys(), ...b.keys()])]
  return ids.map((id) => {
    const x = a.get(id), y = b.get(id)
    const dGaJ = sub(y?.gaPorJogo, x?.gaPorJogo)
    const base = (x?.elenco.jogos ?? 0) >= MIN_JOGOS_TENDENCIA && (y?.elenco.jogos ?? 0) >= MIN_JOGOS_TENDENCIA && dGaJ != null
    const ovr = (e?: Elenco) => e?.overall_base ?? e?.overall_exibido ?? null
    return {
      jogador: (x ?? y)!.jogador, antes: x?.elenco, depois: y?.elenco,
      dJogos: sub(y?.elenco.jogos, x?.elenco.jogos), dGols: sub(y?.elenco.gols, x?.elenco.gols), dAssistencias: sub(y?.elenco.assistencias, x?.elenco.assistencias), dGa: sub(y?.ga, x?.ga),
      gaJAntes: x?.gaPorJogo ?? null, gaJDepois: y?.gaPorJogo ?? null, dGaJ, dOverall: sub(ovr(y?.elenco), ovr(x?.elenco)),
      tendencia: !base ? 'sem base' : (dGaJ as number) >= LIMIAR_TENDENCIA ? 'evolução' : (dGaJ as number) <= -LIMIAR_TENDENCIA ? 'regressão' : 'estável',
    } satisfies Evolution
  })
}

export function playerProfile(db: Database, jid: string) {
  const jogador = byId(db, 'jogadores').get(jid)
  if (!jogador) return undefined
  const partidas = byId(db, 'partidas')
  const comps = byId(db, 'competicoes')
  const temporadas = seasonsOf(db).flatMap((t) => {
    const elenco = rows(db, 'elenco').find((e) => e.temporada_id === t.temporada_id && e.jogador_id === jid)
    const estat = rows(db, 'estatisticas_competicao').filter((e) => e.temporada_id === t.temporada_id && e.jogador_id === jid).map((e) => ({ ...e, competicao: comps.get(e.competicao_id) }))
    return elenco || estat.length ? [{ temporada: t, elenco, estat, ga: plus(elenco?.gols, elenco?.assistencias), gaPorJogo: div(plus(elenco?.gols, elenco?.assistencias), elenco?.jogos) }] : []
  })
  const withMatch = <T extends { partida_id: string }>(list: T[]) => list.flatMap((x) => { const partida = partidas.get(x.partida_id); return partida ? [{ ...x, partida }] : [] })
  const notas = withMatch(rows(db, 'notas').filter((n) => n.jogador_id === jid))
  return {
    jogador, temporadas,
    totais: { jogos: sumKnown(temporadas.map((t) => t.elenco?.jogos)), gols: sumKnown(temporadas.map((t) => t.elenco?.gols)), assistencias: sumKnown(temporadas.map((t) => t.elenco?.assistencias)) },
    eventos: withMatch(rows(db, 'eventos').filter((e) => e.jogador_id === jid)),
    notas, notaMedia: notas.length ? notas.reduce((a, n) => a + n.nota, 0) / notas.length : null,
    lesoes: rows(db, 'lesoes').filter((l) => l.jogador_id === jid),
    premios: rows(db, 'premios').filter((p) => p.jogador_id === jid),
    transferencias: rows(db, 'transferencias').filter((t) => t.jogador_id === jid),
  }
}

const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Confrontos eliminatórios com os jogos que os compõem (mesma competição, adversário e fase). */
export function tiesOf(db: Database, tid: string) {
  const comps = byId(db, 'competicoes')
  return rows(db, 'confrontos').filter((c) => c.temporada_id === tid).map((c) => ({
    ...c, competicao: comps.get(c.competicao_id),
    jogos: matchesOf(db, tid, c.competicao_id).filter((p) => norm(p.adversario) === norm(c.adversario) && norm(p.rodada_fase).startsWith(norm(c.fase))),
  }))
}

export function standingsOf(db: Database, tid: string, cid?: string) {
  return rows(db, 'classificacao').filter((c) => c.temporada_id === tid && (!cid || c.competicao_id === cid)).sort((a, b) => a.posicao - b.posicao)
}

export function leaderboardsOf(db: Database, tid: string) {
  const comps = byId(db, 'competicoes')
  const groups = new Map<string, { competicao?: Competicao; competicao_id: string; metrica: string; linhas: ReturnType<typeof rows<'rankings'>> }>()
  for (const r of rows(db, 'rankings').filter((x) => x.temporada_id === tid)) {
    const key = `${r.competicao_id}|${r.metrica}`
    if (!groups.has(key)) groups.set(key, { competicao: comps.get(r.competicao_id), competicao_id: r.competicao_id, metrica: r.metrica, linhas: [] })
    groups.get(key)!.linhas.push(r)
  }
  return [...groups.values()].map((g) => ({ ...g, linhas: g.linhas.sort((a, b) => (a.ordem_tela ?? 99) - (b.ordem_tela ?? 99)) }))
}

export interface MetricPair { metrica: string; unidade: string | null; clube: N; adversario: N }

export function matchDetail(db: Database, pid: string) {
  const partida = byId(db, 'partidas').get(pid)
  if (!partida) return undefined
  const players = byId(db, 'jogadores')
  const byMinute = (a: Evento, b: Evento) => (a.minuto ?? 999) - (b.minuto ?? 999)
  const eventos = rows(db, 'eventos').filter((e) => e.partida_id === pid)
  const own = eventos.filter((e) => e.lado === 'clube').sort(byMinute)
  const metricas = new Map<string, MetricPair>()
  for (const m of rows(db, 'metricas_partida').filter((x) => x.partida_id === pid)) {
    const cur = metricas.get(m.metrica) ?? { metrica: m.metrica, unidade: m.unidade, clube: null, adversario: null }
    if (m.lado === 'clube') cur.clube = m.valor; else cur.adversario = m.valor
    metricas.set(m.metrica, cur)
  }
  return {
    partida, competicao: byId(db, 'competicoes').get(partida.competicao_id),
    clube: own, adversario: eventos.filter((e) => e.lado === 'adversario').sort(byMinute),
    /** Gols do clube que têm autor registrado, para comparar com o placar. */
    golsComAutor: own.filter(isGoal).reduce((n, e) => n + eventCount(e), 0),
    /** Escalação registrada. Vazia quando o acervo não trouxe quem jogou: nesse caso a tela mostra só quem tem nota ou lance. */
    escalacao: rows(db, 'escalacoes').filter((x) => x.partida_id === pid).map((x) => ({ ...x, jogador: players.get(x.jogador_id) })),
    notas: rows(db, 'notas').filter((n) => n.partida_id === pid).map((n) => ({ ...n, jogador: players.get(n.jogador_id) })).sort((a, b) => b.nota - a.nota) as (Nota & { jogador?: Jogador })[],
    metricas: [...metricas.values()],
  }
}

/** Sequência de resultados mais recente (V, E, D), do mais antigo para o mais novo. */
export const formOf = (db: Database, tid: string, n = 8): Partida[] => matchesOf(db, tid).filter((p) => p.resultado != null).slice(-n)
