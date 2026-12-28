import { byId, rows, type Database, type Jogador, type Premio, type Transferencia } from './model'
import { div, seasonsOf, squadOf, sumKnown } from './analytics'

type N = number | null
export type Direcao = 'chegada' | 'saida'

const key = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Chegada ou saída. "Empréstimo" sozinho depende de quem é o destino. */
export function directionOf(db: Database, t: Transferencia): Direcao {
  if (t.tipo === 'Compra' || t.tipo === 'Livre' || t.tipo === 'Empréstimo (chegada)') return 'chegada'
  if (t.tipo === 'Venda' || t.tipo === 'Saída') return 'saida'
  const clubs = new Set(rows(db, 'clubes').map((c) => key(c.nome)))
  return clubs.has(key(t.destino)) && !clubs.has(key(t.origem)) ? 'chegada' : 'saida'
}

/** A temporada em que o negócio pesa no elenco: a da chegada para quem vem, a do acordo para quem sai. */
export const seasonOfDeal = (db: Database, t: Transferencia): string =>
  directionOf(db, t) === 'chegada' ? t.temporada_chegada ?? t.temporada_acordo : t.temporada_acordo

export interface Deal extends Transferencia { jogador?: Jogador; direcao: Direcao; temporada: string }

export function dealsOf(db: Database, tid?: string): Deal[] {
  const players = byId(db, 'jogadores')
  return rows(db, 'transferencias').map((t) => ({ ...t, jogador: players.get(t.jogador_id), direcao: directionOf(db, t), temporada: seasonOfDeal(db, t) }))
    .filter((d) => !tid || d.temporada === tid)
}

export interface Balance {
  temporada_id: string
  chegadas: number
  saidas: number
  /** Soma das taxas conhecidas. Trocas e taxas não confirmadas ficam fora e são contadas à parte. */
  gasto: N
  receita: N
  saldo: N
  chegadasSemTaxa: number
  saidasSemTaxa: number
}

export function balanceOf(db: Database, tid: string): Balance {
  const deals = dealsOf(db, tid)
  const inn = deals.filter((d) => d.direcao === 'chegada')
  const out = deals.filter((d) => d.direcao === 'saida')
  const gasto = sumKnown(inn.map((d) => d.taxa_eur))
  const receita = sumKnown(out.map((d) => d.taxa_eur))
  return {
    temporada_id: tid, chegadas: inn.length, saidas: out.length, gasto, receita,
    saldo: gasto == null && receita == null ? null : (receita ?? 0) - (gasto ?? 0),
    chegadasSemTaxa: inn.filter((d) => d.taxa_eur == null).length, saidasSemTaxa: out.filter((d) => d.taxa_eur == null && d.tipo !== 'Empréstimo').length,
  }
}

export const balances = (db: Database): Balance[] => seasonsOf(db).map((t) => balanceOf(db, t.temporada_id))

export type Uso = 'Titular' | 'Rotação' | 'Pouco utilizado' | 'Sem dados'

export interface SigningReview {
  deal: Deal
  temporada: string
  jogos: N; gols: N; assistencias: N; ga: N; gaPorJogo: N
  /** Jogos do contratado ÷ jogos de quem mais jogou no elenco naquela temporada. */
  participacao: N
  uso: Uso
  /** Taxa ÷ (gols + assistências), só quando os dois existem e a taxa é maior que zero. */
  custoPorGa: N
  premios: Premio[]
}

/** Avalia cada contratação pelo que ela produziu na temporada em que chegou. Sem números, diz "Sem dados". */
export function signingReviews(db: Database): SigningReview[] {
  const squads = new Map<string, ReturnType<typeof squadOf>>()
  const squad = (tid: string) => { if (!squads.has(tid)) squads.set(tid, squadOf(db, tid)); return squads.get(tid)! }
  return dealsOf(db).filter((d) => d.direcao === 'chegada').map((deal) => {
    const lines = squad(deal.temporada)
    const line = lines.find((l) => l.jogador.jogador_id === deal.jogador_id)
    const max = Math.max(0, ...lines.map((l) => l.elenco.jogos ?? 0))
    const participacao = div(line?.elenco.jogos, max || null)
    const ga = line?.ga ?? null
    return {
      deal, temporada: deal.temporada, jogos: line?.elenco.jogos ?? null, gols: line?.elenco.gols ?? null, assistencias: line?.elenco.assistencias ?? null, ga, gaPorJogo: line?.gaPorJogo ?? null,
      participacao, uso: participacao == null ? 'Sem dados' : participacao >= 0.6 ? 'Titular' : participacao >= 0.3 ? 'Rotação' : 'Pouco utilizado',
      custoPorGa: deal.taxa_eur != null && deal.taxa_eur > 0 && ga != null && ga > 0 ? deal.taxa_eur / ga : null,
      premios: rows(db, 'premios').filter((p) => p.jogador_id === deal.jogador_id && p.temporada_id === deal.temporada),
    }
  })
}

/** Quem ficou, chegou e saiu entre duas temporadas, pelo registro de elenco. */
export function squadTurnover(db: Database, antes: string, depois: string) {
  const a = squadOf(db, antes), b = squadOf(db, depois)
  const ia = new Set(a.map((l) => l.jogador.jogador_id)), ib = new Set(b.map((l) => l.jogador.jogador_id))
  return { ficaram: b.filter((l) => ia.has(l.jogador.jogador_id)), chegaram: b.filter((l) => !ia.has(l.jogador.jogador_id)), sairam: a.filter((l) => !ib.has(l.jogador.jogador_id)) }
}
