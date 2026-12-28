import { byId, rows, type Database, type Jogador, type Partida } from './model'
import { campaignsOf, coachOf, clubOf, eventCount, hasScore, isGoal, leagueCampaign, matchesOf, ranking, seasonLabel, seasonTotals, seasonsOf, squadOf, sumKnown, titlesOf } from './analytics'
import { dealsOf } from './market'

export interface RecordItem { titulo: string; valor: string; detalhe: string }

const versus = (p: Partida) => `${p.gols_pro}–${p.gols_contra} ${p.mando === 'Fora' ? 'fora contra' : 'contra'} ${p.adversario}`

function streak(matches: Partida[], ok: (p: Partida) => boolean): { n: number; de?: Partida; ate?: Partida } {
  let best = { n: 0 } as { n: number; de?: Partida; ate?: Partida }
  let cur: Partida[] = []
  for (const p of matches) {
    if (p.resultado != null && ok(p)) { cur.push(p); if (cur.length > best.n) best = { n: cur.length, de: cur[0], ate: p } }
    else cur = []
  }
  return best
}

/** Recordes tirados do que está registrado. Partida sem resultado interrompe as sequências. */
export function recordsOf(db: Database): RecordItem[] {
  const comps = byId(db, 'competicoes')
  const where = (p: Partida) => `${comps.get(p.competicao_id)?.nome ?? p.competicao_id}, ${seasonLabel(p.temporada_id)}`
  const out: RecordItem[] = []
  const scored = matchesOf(db).filter(hasScore)
  const win = [...scored].sort((a, b) => b.gols_pro - b.gols_contra - (a.gols_pro - a.gols_contra) || b.gols_pro - a.gols_pro)[0]
  if (win && win.gols_pro > win.gols_contra) out.push({ titulo: 'Maior vitória', valor: `${win.gols_pro}–${win.gols_contra}`, detalhe: `${win.mando === 'Fora' ? 'Fora, contra' : 'Contra'} ${win.adversario} · ${where(win)}` })
  const loss = [...scored].sort((a, b) => a.gols_pro - a.gols_contra - (b.gols_pro - b.gols_contra))[0]
  if (loss && loss.gols_pro < loss.gols_contra) out.push({ titulo: 'Pior derrota', valor: `${loss.gols_pro}–${loss.gols_contra}`, detalhe: `${loss.mando === 'Fora' ? 'Fora, contra' : 'Contra'} ${loss.adversario} · ${where(loss)}` })
  const wild = [...scored].sort((a, b) => b.gols_pro + b.gols_contra - (a.gols_pro + a.gols_contra))[0]
  if (wild) out.push({ titulo: 'Jogo com mais gols', valor: `${wild.gols_pro + wild.gols_contra} gols`, detalhe: `${versus(wild)} · ${where(wild)}` })

  for (const t of seasonsOf(db)) {
    const m = matchesOf(db, t.temporada_id)
    const w = streak(m, (p) => p.resultado === 'V')
    if (w.n >= 3) out.push({ titulo: `Maior série de vitórias em ${seasonLabel(t.temporada_id)}`, valor: `${w.n} jogos`, detalhe: `De ${w.de?.adversario} a ${w.ate?.adversario}, na ordem do registro` })
    const u = streak(m, (p) => p.resultado !== 'D')
    if (u.n >= 5) out.push({ titulo: `Maior série invicta em ${seasonLabel(t.temporada_id)}`, valor: `${u.n} jogos`, detalhe: `De ${u.de?.adversario} a ${u.ate?.adversario}, na ordem do registro` })
  }

  const players = byId(db, 'jogadores')
  const perMatch = new Map<string, number>()
  for (const e of rows(db, 'eventos')) if (isGoal(e) && e.lado === 'clube' && e.jogador_id) perMatch.set(`${e.partida_id}|${e.jogador_id}`, (perMatch.get(`${e.partida_id}|${e.jogador_id}`) ?? 0) + eventCount(e))
  const top = [...perMatch].sort((a, b) => b[1] - a[1])[0]
  if (top && top[1] >= 3) {
    const [pid, jid] = top[0].split('|')
    const p = byId(db, 'partidas').get(pid)
    const iguais = [...perMatch.values()].filter((v) => v === top[1]).length
    out.push({ titulo: 'Mais gols em um jogo', valor: `${top[1]} gols`, detalhe: `${players.get(jid)?.nome}${p ? ` contra ${p.adversario} · ${where(p)}` : ''}${iguais > 1 ? ` (marca atingida ${iguais} vezes)` : ''}` })
  }

  const all = seasonsOf(db).flatMap((t) => squadOf(db, t.temporada_id).map((l) => ({ l, t })))
  const best = (key: 'gols' | 'assistencias' | 'jogos', titulo: string, unidade: string) => {
    const x = all.filter((a) => a.l.elenco[key] != null).sort((a, b) => (b.l.elenco[key] as number) - (a.l.elenco[key] as number))[0]
    if (x && (x.l.elenco[key] as number) > 0) out.push({ titulo, valor: `${x.l.elenco[key]} ${unidade}`, detalhe: `${x.l.jogador.nome} · ${seasonLabel(x.t.temporada_id)}` })
  }
  best('gols', 'Mais gols em uma temporada', 'gols')
  best('assistencias', 'Mais assistências em uma temporada', 'assistências')
  best('jogos', 'Mais jogos em uma temporada', 'jogos')

  const ligas = seasonsOf(db).map((t) => leagueCampaign(db, t.temporada_id)).filter((c) => c?.pontos != null).sort((a, b) => (b!.pontos as number) - (a!.pontos as number))
  if (ligas[0]) out.push({ titulo: 'Melhor pontuação na liga', valor: `${ligas[0].pontos} pontos`, detalhe: `${ligas[0].competicao?.nome ?? ligas[0].competicao_id} · ${seasonLabel(ligas[0].temporada_id)}${ligas[0].posicao ? ` · ${ligas[0].posicao}º lugar` : ''}` })

  const notas = rows(db, 'notas')
  const maxNota = Math.max(0, ...notas.map((n) => n.nota))
  if (maxNota > 0) {
    const tens = notas.filter((n) => n.nota === maxNota)
    out.push({ titulo: 'Maior nota em uma partida', valor: maxNota.toLocaleString('pt-BR', { minimumFractionDigits: 1 }), detalhe: [...new Set(tens.map((n) => players.get(n.jogador_id)?.nome))].join(', ') + ` · ${tens.length} ${tens.length === 1 ? 'vez' : 'vezes'}` })
  }
  return out
}

export interface Legend { jogador: Jogador; temporadas: number; jogos: number | null; gols: number | null; assistencias: number | null; titulos: number; premios: number }

/** Totais de cada jogador em todas as temporadas da carreira, somando só o que foi registrado. */
export function legendsOf(db: Database): Legend[] {
  const titlesBySeason = new Map(seasonsOf(db).map((t) => [t.temporada_id, titlesOf(db, t.temporada_id).length]))
  const map = new Map<string, { jogador: Jogador; lines: ReturnType<typeof squadOf> ; seasons: string[] }>()
  for (const t of seasonsOf(db)) for (const l of squadOf(db, t.temporada_id)) {
    const cur = map.get(l.jogador.jogador_id) ?? { jogador: l.jogador, lines: [], seasons: [] }
    cur.lines.push(l); cur.seasons.push(t.temporada_id)
    map.set(l.jogador.jogador_id, cur)
  }
  const premios = rows(db, 'premios')
  return [...map.values()].map((x) => ({
    jogador: x.jogador, temporadas: x.seasons.length,
    jogos: sumKnown(x.lines.map((l) => l.elenco.jogos)), gols: sumKnown(x.lines.map((l) => l.elenco.gols)), assistencias: sumKnown(x.lines.map((l) => l.elenco.assistencias)),
    titulos: x.seasons.reduce((n, s, i) => n + (x.lines[i].emprestado ? 0 : titlesBySeason.get(s) ?? 0), 0),
    premios: premios.filter((p) => p.jogador_id === x.jogador.jogador_id).length,
  })).sort((a, b) => (b.gols ?? -1) + (b.assistencias ?? 0) - ((a.gols ?? -1) + (a.assistencias ?? 0)) || (b.jogos ?? 0) - (a.jogos ?? 0))
}

export interface Retrospective {
  temporada_id: string
  nome: string | null
  clube?: string
  treinador?: string
  status: string | null
  totais: ReturnType<typeof seasonTotals>
  liga?: { nome: string; posicao: number | null; pontos: number | null }
  titulos: string[]
  campanhas: { nome: string; resultado: string | null; titulo: boolean }[]
  artilheiro?: { nome: string; gols: number }
  garcom?: { nome: string; assistencias: number }
  maiorVitoria?: string
  premios: { premio: string; nome?: string; natureza: string | null }[]
  chegadas: string[]
  saidas: string[]
  objetivos: { descricao: string; estado: string | null }[]
}

export function retrospectiveOf(db: Database, tid: string): Retrospective | undefined {
  const t = byId(db, 'temporadas').get(tid)
  if (!t) return undefined
  const camps = campaignsOf(db, tid)
  const squad = squadOf(db, tid)
  const liga = leagueCampaign(db, tid)
  const g = ranking(squad, 'gols')[0], a = ranking(squad, 'assistencias')[0]
  const win = matchesOf(db, tid).filter(hasScore).sort((x, y) => y.gols_pro - y.gols_contra - (x.gols_pro - x.gols_contra) || y.gols_pro - x.gols_pro)[0]
  const players = byId(db, 'jogadores')
  const deals = dealsOf(db, tid)
  return {
    temporada_id: tid, nome: t.nome, clube: clubOf(db, tid)?.nome, treinador: coachOf(db, tid)?.nome, status: t.status, totais: seasonTotals(db, tid),
    liga: liga ? { nome: liga.competicao?.nome ?? liga.competicao_id, posicao: liga.posicao, pontos: liga.pontos } : undefined,
    titulos: camps.filter((c) => c.titulo === 1).map((c) => c.competicao?.nome ?? c.competicao_id),
    campanhas: camps.map((c) => ({ nome: c.competicao?.nome ?? c.competicao_id, resultado: c.resultado, titulo: c.titulo === 1 })),
    artilheiro: g && (g.elenco.gols as number) > 0 ? { nome: g.jogador.nome, gols: g.elenco.gols as number } : undefined,
    garcom: a && (a.elenco.assistencias as number) > 0 ? { nome: a.jogador.nome, assistencias: a.elenco.assistencias as number } : undefined,
    maiorVitoria: win && win.gols_pro > win.gols_contra ? versus(win) : undefined,
    premios: rows(db, 'premios').filter((p) => p.temporada_id === tid).map((p) => ({ premio: p.premio, nome: p.jogador_id ? players.get(p.jogador_id)?.nome : undefined, natureza: p.natureza })),
    chegadas: deals.filter((d) => d.direcao === 'chegada').map((d) => d.jogador?.nome ?? d.jogador_id),
    saidas: deals.filter((d) => d.direcao === 'saida').map((d) => d.jogador?.nome ?? d.jogador_id),
    objetivos: rows(db, 'objetivos').filter((o) => o.temporada_id === tid).map((o) => ({ descricao: o.descricao, estado: o.estado })),
  }
}

export interface TimelineItem { temporada_id: string; tipo: 'início' | 'mercado' | 'marco' | 'final' | 'título' | 'prêmio'; titulo: string; detalhe?: string; data?: string | null }

/** A história da carreira em ordem: temporada a temporada, e dentro dela do começo ao fim. */
export function timelineOf(db: Database): TimelineItem[] {
  const comps = byId(db, 'competicoes')
  const out: TimelineItem[] = []
  for (const t of seasonsOf(db)) {
    const tid = t.temporada_id
    out.push({ temporada_id: tid, tipo: 'início', titulo: `${seasonLabel(tid)}${t.nome ? ` · ${t.nome}` : ''}`, detalhe: [clubOf(db, tid)?.nome, coachOf(db, tid)?.nome && `técnico ${coachOf(db, tid)?.nome}`, t.recorte_gestao].filter(Boolean).join(' · ') })
    const deals = dealsOf(db, tid)
    const inn = deals.filter((d) => d.direcao === 'chegada'), outs = deals.filter((d) => d.direcao === 'saida')
    if (inn.length) out.push({ temporada_id: tid, tipo: 'mercado', titulo: `${inn.length} ${inn.length === 1 ? 'chegada' : 'chegadas'}`, detalhe: inn.map((d) => d.jogador?.nome ?? d.jogador_id).join(', ') })
    if (outs.length) out.push({ temporada_id: tid, tipo: 'mercado', titulo: `${outs.length} ${outs.length === 1 ? 'saída' : 'saídas'}`, detalhe: outs.map((d) => d.jogador?.nome ?? d.jogador_id).join(', ') })
    for (const b of rows(db, 'boletins').filter((x) => x.temporada_id === tid && x.observacao)) {
      out.push({ temporada_id: tid, tipo: 'marco', titulo: b.observacao as string, detalhe: [b.rodada != null && `rodada ${b.rodada}`, b.posicao != null && `${b.posicao}º lugar`, b.pontos != null && `${b.pontos} pontos`].filter(Boolean).join(' · ') })
    }
    for (const p of matchesOf(db, tid).filter((x) => /^final/i.test(x.rodada_fase ?? ''))) {
      const pens = p.penaltis_pro != null && p.penaltis_contra != null ? ` (${p.penaltis_pro}–${p.penaltis_contra} nos pênaltis)` : ''
      out.push({ temporada_id: tid, tipo: 'final', data: p.data_save, titulo: `Final da ${comps.get(p.competicao_id)?.nome ?? p.competicao_id}`, detalhe: hasScore(p) ? `${p.gols_pro}–${p.gols_contra} contra ${p.adversario}${pens}` : `contra ${p.adversario}` })
    }
    for (const c of campaignsOf(db, tid).filter((x) => x.titulo === 1)) out.push({ temporada_id: tid, tipo: 'título', titulo: `Campeão da ${c.competicao?.nome ?? c.competicao_id}`, detalhe: c.observacao ?? undefined })
    const oficiais = rows(db, 'premios').filter((p) => p.temporada_id === tid && p.natureza !== 'Editorial')
    if (oficiais.length) out.push({ temporada_id: tid, tipo: 'prêmio', titulo: `${oficiais.length} ${oficiais.length === 1 ? 'prêmio registrado' : 'prêmios registrados'}`, detalhe: oficiais.map((p) => p.premio).join(', ') })
  }
  return out
}
