import type { TableName } from './schema'
import { rows, type Database } from './model'
import { campaignsOf, div, eventCount, evolution, hasScore, isGoal, leagueCampaign, matchesOf, previousSeason, seasonLabel, squadOf, sumKnown, type PlayerLine } from './analytics'
import { signingReviews } from './market'
import { coverage } from './audit'

type N = number | null
const pct = (v: number) => `${Math.round(v * 100)}%`
const dec = (v: number, d = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })

export interface Efficiency {
  /** Partidas com placar que entram na conta, e quantas ficaram de fora por não ter placar. */
  jogos: number
  semPlacar: number
  golsPorJogo: N
  sofridosPorJogo: N
  marcouEm: number
  naoMarcou: number
  semSofrer: number
  goleadas: number
  porMando: { mando: string; jogos: number; v: number; e: number; d: number; gp: number; gc: number }[]
}

/** Eficiência ofensiva e defensiva medida no registro de partidas (só as que têm placar). */
export function efficiencyOf(db: Database, tid: string, cid?: string): Efficiency {
  const all = matchesOf(db, tid, cid)
  const s = all.filter(hasScore)
  const mandos = ['Casa', 'Fora', 'Neutro'].map((mando) => {
    const m = s.filter((p) => p.mando === mando)
    return { mando, jogos: m.length, v: m.filter((p) => p.resultado === 'V').length, e: m.filter((p) => p.resultado === 'E').length, d: m.filter((p) => p.resultado === 'D').length, gp: m.reduce((n, p) => n + p.gols_pro, 0), gc: m.reduce((n, p) => n + p.gols_contra, 0) }
  }).filter((m) => m.jogos > 0)
  return {
    jogos: s.length, semPlacar: all.length - s.length,
    golsPorJogo: div(s.reduce((n, p) => n + p.gols_pro, 0), s.length), sofridosPorJogo: div(s.reduce((n, p) => n + p.gols_contra, 0), s.length),
    marcouEm: s.filter((p) => p.gols_pro > 0).length, naoMarcou: s.filter((p) => p.gols_pro === 0).length,
    semSofrer: s.filter((p) => p.gols_contra === 0).length, goleadas: s.filter((p) => p.gols_pro - p.gols_contra >= 3).length, porMando: mandos,
  }
}

export interface MinuteBin { faixa: string; clube: number; adversario: number }

/** Gols por faixa de 15 minutos, só com os lances que têm minuto registrado. */
export function goalMinutes(db: Database, tid: string): { bins: MinuteBin[]; comMinuto: number; semMinuto: number } {
  const ids = new Set(matchesOf(db, tid).map((p) => p.partida_id))
  const goals = rows(db, 'eventos').filter((e) => ids.has(e.partida_id) && isGoal(e))
  const bins: MinuteBin[] = ['1–15', '16–30', '31–45', '46–60', '61–75', '76–90', '90+'].map((faixa) => ({ faixa, clube: 0, adversario: 0 }))
  let comMinuto = 0, semMinuto = 0
  for (const e of goals) {
    if (e.minuto == null) { semMinuto += eventCount(e); continue }
    comMinuto += eventCount(e)
    const b = bins[Math.min(6, Math.max(0, Math.ceil(e.minuto / 15) - 1))]
    if (e.lado === 'clube') b.clube += eventCount(e); else b.adversario += eventCount(e)
  }
  return { bins, comMinuto, semMinuto }
}

export interface Dependency {
  totalGols: N
  linhas: { line: PlayerLine; gols: number; fatia: number; participacao: N }[]
  top1: N
  top3: N
}

/** Quanto dos gols registrados no elenco sai dos mesmos pés. */
export function dependencyOf(db: Database, tid: string): Dependency {
  const lines = squadOf(db, tid).filter((l) => l.elenco.gols != null)
  const total = sumKnown(lines.map((l) => l.elenco.gols))
  const sorted = [...lines].sort((a, b) => (b.elenco.gols as number) - (a.elenco.gols as number))
  const linhas = total ? sorted.filter((l) => (l.elenco.gols as number) > 0).map((line) => ({ line, gols: line.elenco.gols as number, fatia: (line.elenco.gols as number) / total, participacao: div(line.ga, total) })) : []
  return { totalGols: total, linhas, top1: linhas[0]?.fatia ?? null, top3: linhas.length ? linhas.slice(0, 3).reduce((n, l) => n + l.fatia, 0) : null }
}

const GRUPOS: { nome: string; siglas: string[]; minimo: number }[] = [
  { nome: 'Goleiro', siglas: ['GL', 'GOL', 'GK'], minimo: 2 }, { nome: 'Lateral direito', siglas: ['LD', 'ADD'], minimo: 2 }, { nome: 'Zagueiro', siglas: ['ZAG'], minimo: 3 },
  { nome: 'Lateral esquerdo', siglas: ['LE', 'ADE'], minimo: 2 }, { nome: 'Volante e meio-campo', siglas: ['VOL', 'MC'], minimo: 3 }, { nome: 'Meia ofensivo', siglas: ['MEI'], minimo: 1 },
  { nome: 'Pontas e meias abertos', siglas: ['PD', 'PE', 'MD', 'ME'], minimo: 3 }, { nome: 'Atacante', siglas: ['ATA', 'SA'], minimo: 2 },
]

/** Quantos jogadores do elenco da temporada têm cada setor como posição principal (emprestados a outros clubes não contam). */
export function depthOf(db: Database, tid: string) {
  const lines = squadOf(db, tid).filter((l) => !l.emprestado)
  return GRUPOS.map((g) => {
    const jogadores = lines.filter((l) => g.siglas.includes((l.jogador.posicao_principal ?? '').toUpperCase()))
    return { ...g, jogadores, falta: Math.max(0, g.minimo - jogadores.length) }
  })
}

export type Tom = 'risco' | 'atenção' | 'oportunidade' | 'dados'
export interface Recommendation {
  tom: Tom
  titulo: string
  /** Os números que sustentam a recomendação, escritos por extenso. */
  evidencia: string
  acao: string
  /** De quais tabelas a evidência saiu. */
  tabelas: TableName[]
}

/** Recomendações por regra. Cada uma cita os números que a dispararam; sem número, não há recomendação. */
export function recommendationsOf(db: Database, tid: string): Recommendation[] {
  const out: Recommendation[] = []
  const prev = previousSeason(db, tid)
  const squad = squadOf(db, tid)

  const dep = dependencyOf(db, tid)
  if (dep.top1 != null && dep.top1 >= 0.3 && dep.linhas[0]) {
    const l = dep.linhas[0]
    out.push({ tom: 'risco', titulo: `Ataque depende de ${l.line.jogador.nome}`, tabelas: ['elenco'],
      evidencia: `${l.gols} dos ${dep.totalGols} gols registrados no elenco (${pct(l.fatia)}). Os três maiores artilheiros somam ${pct(dep.top3 ?? 0)}.`,
      acao: 'Ter um substituto que jogue na mesma função e distribuir minutos antes de uma lesão ou suspensão forçar a troca.' })
  }

  if (prev) {
    const evo = evolution(db, prev.temporada_id, tid)
    for (const e of evo.filter((x) => x.tendencia === 'regressão').sort((a, b) => (a.dGaJ as number) - (b.dGaJ as number)).slice(0, 4)) {
      out.push({ tom: 'atenção', titulo: `${e.jogador.nome} caiu de produção`, tabelas: ['elenco'],
        evidencia: `De ${dec(e.gaJAntes as number)} para ${dec(e.gaJDepois as number)} gols + assistências por jogo (${e.antes?.jogos} jogos em ${seasonLabel(prev.temporada_id)}, ${e.depois?.jogos} em ${seasonLabel(tid)}).`,
        acao: 'Rever função e minutos; se o salário ou a idade pesarem, avaliar venda enquanto há mercado.' })
    }
    for (const e of evo.filter((x) => x.tendencia === 'evolução').sort((a, b) => (b.dGaJ as number) - (a.dGaJ as number)).slice(0, 3)) {
      out.push({ tom: 'oportunidade', titulo: `${e.jogador.nome} subiu de patamar`, tabelas: ['elenco'],
        evidencia: `De ${dec(e.gaJAntes as number)} para ${dec(e.gaJDepois as number)} gols + assistências por jogo, em ${e.depois?.jogos} jogos.`,
        acao: 'Proteger com renovação e manter como peça central do plano de jogo.' })
    }
    const a = leagueCampaign(db, prev.temporada_id), b = leagueCampaign(db, tid)
    if (a?.sofridosPorJogo != null && b?.sofridosPorJogo != null && Math.abs(b.sofridosPorJogo - a.sofridosPorJogo) >= 0.15) {
      const better = b.sofridosPorJogo < a.sofridosPorJogo
      out.push({ tom: better ? 'oportunidade' : 'risco', titulo: better ? 'Defesa mais sólida na liga' : 'Defesa piorou na liga', tabelas: ['campanhas'],
        evidencia: `Gols sofridos por jogo: ${dec(a.sofridosPorJogo)} em ${seasonLabel(prev.temporada_id)} e ${dec(b.sofridosPorJogo)} em ${seasonLabel(tid)} (${a.gols_contra} e ${b.gols_contra} em ${b.jogos} jogos).`,
        acao: better ? 'Manter a base defensiva; o reforço prioritário pode ir para outro setor.' : 'Priorizar zaga, volante e goleiro na próxima janela.' })
    }
  }

  const camps = campaignsOf(db, tid).filter((c) => c.sofridosPorJogo != null && (c.jogos ?? 0) >= 5)
  const liga = camps.find((c) => c.competicao?.tipo === 'Liga')
  for (const c of camps) {
    if (liga && c !== liga && liga.sofridosPorJogo != null && (c.sofridosPorJogo as number) - liga.sofridosPorJogo >= 0.3) {
      out.push({ tom: 'atenção', titulo: `Defesa mais exposta na ${c.competicao?.nome ?? c.competicao_id}`, tabelas: ['campanhas'],
        evidencia: `${dec(c.sofridosPorJogo as number)} gols sofridos por jogo (${c.gols_contra} em ${c.jogos}), contra ${dec(liga.sofridosPorJogo)} na liga.`,
        acao: 'Contra adversários desse nível, proteger mais a entrada da área e poupar menos titulares da defesa.' })
    }
  }

  const injuries = new Map<string, number>()
  for (const l of rows(db, 'lesoes').filter((x) => x.temporada_id === tid)) injuries.set(l.jogador_id, (injuries.get(l.jogador_id) ?? 0) + 1)
  for (const [jid, n] of [...injuries].filter(([, k]) => k >= 3).sort((x, y) => y[1] - x[1])) {
    const line = squad.find((l) => l.jogador.jogador_id === jid)
    if (!line) continue
    out.push({ tom: 'risco', titulo: `${line.jogador.nome} se machucou ${n} vezes`, tabelas: ['lesoes', 'elenco'],
      evidencia: `${n} registros de lesão em ${seasonLabel(tid)}${line.elenco.gols != null ? `; fez ${line.elenco.gols} gols em ${line.elenco.jogos} jogos` : ''}.`,
      acao: 'Dosar a carga e ter reserva pronto para a posição: o FC 27 aumenta o risco de recaída.' })
  }

  for (const r of signingReviews(db).filter((x) => x.temporada === tid && x.uso === 'Pouco utilizado' && (x.deal.taxa_eur ?? 0) >= 10_000_000)) {
    out.push({ tom: 'atenção', titulo: `${r.deal.jogador?.nome ?? r.deal.jogador_id} custou caro e jogou pouco`, tabelas: ['transferencias', 'elenco'],
      evidencia: `Taxa de € ${(r.deal.taxa_eur as number).toLocaleString('pt-BR')} e ${r.jogos} jogos, ${pct(r.participacao as number)} do que jogou quem mais atuou.`,
      acao: 'Definir um papel claro ou negociar antes que o valor caia.' })
  }

  for (const g of depthOf(db, tid).filter((x) => x.falta > 0)) {
    out.push({ tom: g.jogadores.length === 0 ? 'risco' : 'atenção', titulo: `Elenco curto: ${g.nome.toLowerCase()}`, tabelas: ['elenco', 'jogadores'],
      evidencia: g.jogadores.length ? `${g.jogadores.length} com essa posição principal (${g.jogadores.map((l) => l.jogador.nome).join(', ')}); a referência é ${g.minimo}.` : `Nenhum jogador do elenco tem essa posição principal; a referência é ${g.minimo}.`,
      acao: 'Contratar ou promover um jogador para a posição, ou registrar as posições secundárias de quem já cobre o setor.' })
  }

  const gaps = coverage(db).filter((c) => c.temporada_id === tid && c.estado === 'Cobertura parcial')
  if (gaps.length) {
    const faltam = gaps.reduce((n, c) => n + ((c.controle.jogos ?? c.log.jogos) - c.log.jogos), 0)
    out.push({ tom: 'dados', titulo: 'Registro de partidas incompleto', tabelas: ['partidas', 'campanhas'],
      evidencia: `${faltam} ${faltam === 1 ? 'jogo' : 'jogos'} sem placar no registro (${gaps.map((c) => `${c.competicao_id}: ${c.log.jogos} de ${c.controle.jogos}`).join('; ')}).`,
      acao: 'Completar os placares que faltam para que eficiência, sequência e recordes considerem a temporada toda.' })
  }
  const semTotais = squad.filter((l) => l.elenco.jogos == null).length
  if (semTotais) out.push({ tom: 'dados', titulo: 'Jogadores sem números na temporada', tabelas: ['elenco'],
    evidencia: `${semTotais} de ${squad.length} registros de elenco não têm jogos, gols e assistências.`,
    acao: 'Anotar os totais na Central do Elenco do jogo ao fim de cada temporada.' })
  const semOverall = squad.filter((l) => l.elenco.overall_base == null && l.elenco.overall_exibido == null).length
  if (squad.length && semOverall / squad.length > 0.5) out.push({ tom: 'dados', titulo: 'Overall e potencial quase não foram registrados', tabelas: ['elenco'],
    evidencia: `${squad.length - semOverall} de ${squad.length} jogadores têm overall em ${seasonLabel(tid)}.`,
    acao: 'Com overall, idade e posições de pelo menos 11 jogadores, a plataforma monta o melhor XI e aponta as posições mais frágeis.' })

  const order: Tom[] = ['risco', 'atenção', 'oportunidade', 'dados']
  return out.sort((a, b) => order.indexOf(a.tom) - order.indexOf(b.tom))
}
