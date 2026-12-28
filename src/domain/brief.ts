import { rows, type Database } from './model'
import { campaignsOf, clubOf, coachOf, evolution, managementTotals, previousSeason, seasonLabel, squadOf, seasonTotals } from './analytics'
import { coverage } from './audit'
import { balanceOf, dealsOf } from './market'
import { dependencyOf, depthOf, recommendationsOf } from './insights'

const eur = (v: number | null) => (v == null ? 'não informado' : `€ ${v.toLocaleString('pt-BR')}`)
const n = (v: number | null | undefined) => (v == null ? '?' : String(v))
const d2 = (v: number | null) => (v == null ? '?' : v.toFixed(2).replace('.', ','))
const pc = (v: number | null) => (v == null ? '?' : `${(v * 100).toFixed(1).replace('.', ',')}%`)

/**
 * Resumo em texto de uma temporada, para servir de contexto à IA. Só entra o que está no banco;
 * o que falta aparece escrito como falta ("?" ou "não informado"), para a IA não completar por conta própria.
 */
export function seasonBrief(db: Database, tid: string, meta: { jogo: string; origem: string }): string {
  const t = rows(db, 'temporadas').find((x) => x.temporada_id === tid)
  if (!t) return ''
  const out: string[] = []
  const tot = seasonTotals(db, tid), g = managementTotals(t)
  out.push(`CLUBE: ${clubOf(db, tid)?.nome ?? '?'} | TREINADOR: ${coachOf(db, tid)?.nome ?? '?'} | JOGO: ${meta.jogo} | TEMPORADA: ${seasonLabel(tid)}${t.nome ? ` (${t.nome})` : ''} | SITUAÇÃO: ${t.status ?? '?'}${meta.origem === 'teste' ? ' | ATENÇÃO: DADOS DE TESTE, FICTÍCIOS' : ''}`)
  if (tot.jogos != null) out.push(`TOTAL DAS CAMPANHAS COM NÚMEROS (${tot.comTotais} de ${tot.campanhas}): ${n(tot.jogos)}J ${n(tot.vitorias)}V ${n(tot.empates)}E ${n(tot.derrotas)}D, gols ${n(tot.gols_pro)}-${n(tot.gols_contra)}, aproveitamento ${pc(tot.aproveitamento)}`)
  if (g.jogos != null) out.push(`GESTÃO DO TREINADOR (${g.recorte ?? 'recorte não informado'}): ${n(g.jogos)}J ${n(g.vitorias)}V ${n(g.empates)}E ${n(g.derrotas)}D, gols ${n(g.gols_pro)}-${n(g.gols_contra)}`)
  out.push('', 'CAMPANHAS (competição | resultado | J V E D | gols pró-contra | pontos | posição):')
  for (const c of campaignsOf(db, tid)) out.push(`- ${c.competicao?.nome ?? c.competicao_id} | ${c.resultado ?? '?'}${c.titulo === 1 ? ' (TÍTULO)' : ''} | ${n(c.jogos)} ${n(c.vitorias)} ${n(c.empates)} ${n(c.derrotas)} | ${n(c.gols_pro)}-${n(c.gols_contra)} | ${n(c.pontos)} | ${n(c.posicao)}`)
  const objetivos = rows(db, 'objetivos').filter((o) => o.temporada_id === tid)
  if (objetivos.length) out.push('', `OBJETIVOS: ${objetivos.map((o) => `${o.descricao} (${o.estado ?? 'sem estado'})`).join('; ')}`)

  const squad = squadOf(db, tid)
  out.push('', 'ELENCO (nome | posição | idade | overall | potencial | jogos | gols | assistências | nota média | situação):')
  for (const l of [...squad].sort((a, b) => (b.elenco.jogos ?? -1) - (a.elenco.jogos ?? -1))) {
    out.push(`- ${l.jogador.nome} | ${l.jogador.posicao_principal ?? '?'} | ${n(l.elenco.idade)} | ${n(l.elenco.overall_base ?? l.elenco.overall_exibido)} | ${n(l.elenco.potencial)} | ${n(l.elenco.jogos)} | ${n(l.elenco.gols)} | ${n(l.elenco.assistencias)} | ${l.notaMedia == null ? '?' : `${d2(l.notaMedia)} em ${l.notas} jogos`} | ${l.elenco.situacao ?? (l.emprestado ? 'emprestado' : 'no elenco')}`)
  }
  out.push('', `PROFUNDIDADE POR SETOR: ${depthOf(db, tid).map((x) => `${x.nome} ${x.jogadores.length}`).join('; ')}`)
  const dep = dependencyOf(db, tid)
  if (dep.linhas.length) out.push(`GOLS REGISTRADOS NO ELENCO: ${dep.totalGols}. Maiores fatias: ${dep.linhas.slice(0, 5).map((x) => `${x.line.jogador.nome} ${pc(x.fatia)}`).join(', ')}`)

  const prev = previousSeason(db, tid)
  if (prev) {
    const evo = evolution(db, prev.temporada_id, tid).filter((e) => e.gaJAntes != null && e.gaJDepois != null)
    if (evo.length) out.push('', `GOLS + ASSISTÊNCIAS POR JOGO, DE ${seasonLabel(prev.temporada_id)} PARA ${seasonLabel(tid)}: ${evo.map((e) => `${e.jogador.nome} ${d2(e.gaJAntes)}→${d2(e.gaJDepois)} (${e.tendencia})`).join('; ')}`)
  }
  const deals = dealsOf(db, tid)
  if (deals.length) {
    const b = balanceOf(db, tid)
    out.push('', `MERCADO: gasto ${eur(b.gasto)} em ${b.chegadas} chegadas (${b.chegadasSemTaxa} sem taxa registrada); receita ${eur(b.receita)} em ${b.saidas} saídas.`)
    for (const x of deals) out.push(`- ${x.direcao === 'chegada' ? 'CHEGOU' : 'SAIU'}: ${x.jogador?.nome ?? x.jogador_id} | ${x.tipo} | ${x.origem ?? '?'} → ${x.destino ?? '?'} | ${eur(x.taxa_eur)}${x.contrapartida ? ` | ${x.contrapartida}` : ''}`)
  }
  const lesoes = rows(db, 'lesoes').filter((l) => l.temporada_id === tid)
  if (lesoes.length) {
    const by = new Map<string, number>()
    for (const l of lesoes) by.set(l.jogador_id, (by.get(l.jogador_id) ?? 0) + 1)
    const nome = (id: string) => squad.find((s) => s.jogador.jogador_id === id)?.jogador.nome ?? id
    out.push('', `LESÕES REGISTRADAS: ${[...by].sort((a, b) => b[1] - a[1]).map(([id, k]) => `${nome(id)} ${k}`).join(', ')}`)
  }
  const recs = recommendationsOf(db, tid)
  if (recs.length) out.push('', 'O QUE A PLATAFORMA JÁ CALCULOU:', ...recs.map((r) => `- [${r.tom}] ${r.titulo}: ${r.evidencia}`))
  const gaps = coverage(db).filter((c) => c.temporada_id === tid && c.estado !== 'Conciliado')
  out.push('', `LACUNAS CONHECIDAS: ${gaps.length ? gaps.map((c) => `${c.competicao_id}: ${c.log.jogos} partidas com placar${c.controle.jogos != null ? ` de ${c.controle.jogos}` : ', sem total de referência'}`).join('; ') : 'o registro de partidas bate com os totais das campanhas'}. Campos marcados com "?" não foram registrados: não estime nem preencha.`)
  return out.join('\n')
}
