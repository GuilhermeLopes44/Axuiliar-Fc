import { useEffect, useState } from 'react'
import type { Career, Player, Season } from './domain/types'
import { LEVEL_NAME, potOf, type Analysis } from './domain/analysis'
import { POS_LABEL } from './domain/positions'
import { compareSeasons } from './domain/compare'
import { money } from './domain/format'
import { claudeApi } from './platform'

// A IA do app é o próprio Claude, pela conta de quem está usando: sem chave de API e sem servidor.
// Só existe quando a página está aberta dentro do Claude; fora dele as telas escondem esses recursos.

export interface Turn { role: 'user' | 'assistant'; content: string }
interface Options {
  onText?: (u: { text: string }) => void
  signal?: AbortSignal
  images?: Blob[]
  cache?: boolean
  modelTier?: 'default' | 'complex' | 'quick'
}
export interface Sample {
  (input: string | Turn[], options?: Options): Promise<{ text: string; truncated: boolean }>
  json<T>(input: string | Turn[], options?: Options): Promise<T>
  limits(): Promise<{ images?: { maxCount: number; mediaTypes: string[] } }>
}

let found: Promise<Sample | null> | undefined
export function getSample(): Promise<Sample | null> {
  found ??= (async () => {
    const api = claudeApi()
    if (!api) return null
    try { return (await api.use('sample')) as Sample | null } catch { return null }
  })()
  return found
}

/** undefined enquanto procura; null quando não há Claude nesta página. */
export function useSample(): Sample | null | undefined {
  const [s, setS] = useState<Sample | null | undefined>(claudeApi() ? undefined : null)
  useEffect(() => { let on = true; void getSample().then((x) => on && setS(() => x)); return () => { on = false } }, [])
  return s
}

/** Texto para mostrar ao usuário conforme o código de erro. Vazio = nada a dizer. */
export function aiError(e: unknown): string {
  const code = (e as { code?: string })?.code
  switch (code) {
    case 'cancelled': return ''
    case 'not_granted': case 'sampling_disabled': case 'not_declared': case 'capability_disabled': case 'capability_removed':
      return 'O Claude não está liberado para esta página. Recarregue e aceite o pedido de permissão para usar a IA.'
    case 'rate_limited': return 'Você atingiu o limite de uso do Claude por agora. Tente de novo mais tarde.'
    case 'session_expired': return 'Sua sessão expirou. Entre de novo no Claude e recarregue a página.'
    case 'refused': return 'O Claude não respondeu a esse pedido. Tente reformular.'
    case 'prompt_too_large': return 'Há dados demais para enviar de uma vez. Tente com menos jogadores ou menos imagens.'
    case 'image_rejected': case 'images_unavailable': return 'Não consegui usar essa imagem. Envie PNG ou JPG de até 20 MB.'
    case 'invalid_json': case 'empty_completion': return 'A resposta veio em um formato que não consegui ler. Tente de novo.'
    default: return 'A conexão com o Claude falhou. Tente de novo.'
  }
}

const FC27 = `Como o modo carreira do FC 27 funciona (use isto ao interpretar):
- GER dinâmico: o GER base oscila com forma e moral (somam ou tiram) e preparo físico (só tira).
- Potencial dinâmico: jogar bem sobe o potencial; má fase longa ou ficar sem jogar derruba. Jovens precisam de minutos.
- Cada jogador pode ter até 7 posições e joga nas secundárias sem punição.
- Mercado: negociações em etapas, com rivais na disputa; valores seguem o xTV (idade, potencial, tempo de contrato); acordos aceitam parcelas, bônus, recompra e % de revenda.
- Contrato no último ano: o jogador pode assinar pré-contrato nos 6 meses finais e sair de graça.
- Lesões têm risco de recaída; elenco curto custa caro. Moral baixa vira pedido de saída.`

const lv = (n: number | undefined) => ['', 'muito ruim', 'ruim', 'normal', 'boa', 'excelente'][n ?? 0]

function playerLine(p: Player, cur: string, tag: string): string {
  const st = p.stats
  return [
    p.name, `${p.age}a`, p.positions.map((x) => POS_LABEL[x]).join('/'),
    `GER ${p.ovr}${p.dynOvr != null && p.dynOvr !== p.ovr ? ` (din. ${p.dynOvr})` : ''}`,
    `pot ${p.potMax ? `${p.pot}-${p.potMax}` : potOf(p)}`,
    `valor ${money(p.value, cur)}`, `sal ${money(p.wage, cur)}`, `contrato ${p.contractEnd ?? '?'}`, tag,
    st?.apps != null ? `${st.apps}J ${st.goals ?? 0}G ${st.assists ?? 0}A${st.avgRating ? ` nota ${st.avgRating.toFixed(2)}` : ''}` : 'sem estatísticas',
    ([['moral', p.morale], ['forma', p.form], ['físico', p.fitness]] as const).filter(([, v]) => v != null).map(([k, v]) => `${k} ${lv(v)}`).join(', '),
    p.injuryProne ? 'machuca-se com frequência' : '', p.growthProfile ? `crescimento: ${p.growthProfile}` : '', p.notes ?? '',
  ].filter(Boolean).join(' | ')
}

/** Tudo o que a IA precisa saber sobre a temporada, em texto compacto. */
export function seasonContext(career: Career, season: Season, a: Analysis): string {
  const cur = career.currency
  const xi = new Set(a.xi.picks.map((k) => k.player?.id))
  const second = new Set(a.second.picks.map((k) => k.player?.id))
  const tag = (p: Player) =>
    p.status === 'base' ? 'BASE' : p.status === 'emprestadoFora' ? 'EMPRESTADO A OUTRO CLUBE' : p.status === 'emprestadoPraNos' ? 'EMPRESTADO PARA NÓS'
      : xi.has(p.id) ? 'titular' : second.has(p.id) ? 'reserva imediato' : 'fora dos 22'
  const rec = season.record
  const parts = [
    `CLUBE: ${career.club} | JOGO: ${career.game} | TEMPORADA: ${season.label} | FORMAÇÃO: ${season.formation} | MOEDA: ${cur}`,
    `NÍVEL-ALVO DE UM TITULAR: GER ${a.target} | GER do melhor XI: ${a.kpis.xiAvg.toFixed(1)} | idade média do XI: ${a.kpis.xiAge.toFixed(1)} | elenco: ${a.kpis.squadSize} jogadores | folha: ${money(a.kpis.wageBill, cur)}/semana`,
    season.transferBudget != null ? `VERBA DE TRANSFERÊNCIAS: ${money(season.transferBudget, cur)}${season.wageBudget != null ? ` | VERBA SALARIAL: ${money(season.wageBudget, cur)}/semana` : ''}` : '',
    season.objectives ? `OBJETIVOS DA DIRETORIA: ${season.objectives}` : '',
    rec && (rec.w != null || rec.d != null || rec.l != null) ? `CAMPANHA NA LIGA: ${rec.w ?? 0}V ${rec.d ?? 0}E ${rec.l ?? 0}D, gols ${rec.gf ?? '?'}-${rec.ga ?? '?'}` : '',
    season.competitions.length ? `COMPETIÇÕES: ${season.competitions.map((c) => `${c.name}: ${c.result}`).join('; ')}` : '',
    season.notes ? `ANOTAÇÕES DO TÉCNICO: ${season.notes}` : '',
    '',
    'ELENCO (nome | idade | posições, principal primeiro | GER | potencial | valor | salário semanal | fim do contrato | situação | números | estado):',
    ...season.players.slice().sort((x, y) => y.ovr - x.ovr).map((p) => playerLine(p, cur, tag(p))),
    '',
    `MELHOR XI CALCULADO: ${a.xi.picks.map((k) => `${POS_LABEL[k.pos]} ${k.player ? `${k.player.name} ${k.rating}` : 'VAGA ABERTA'}`).join('; ')}`,
    'SAÚDE DE CADA POSIÇÃO (0 a 100, calculada pelo app):',
    ...a.positions.map((r) => `- ${POS_LABEL[r.pos]}: ${r.health} (${LEVEL_NAME[r.level]})${r.reasons.length ? ` — ${r.reasons.map((x) => x.text).join('; ')}` : ''}`),
    a.alerts.length ? `ALERTAS DO APP: ${a.alerts.map((x) => x.title).join('; ')}` : '',
    season.targets.length ? `ALVOS OBSERVADOS NO MERCADO: ${season.targets.map((t) => `${t.name} (${t.age}a, ${t.positions.map((x) => POS_LABEL[x]).join('/')}, GER ${t.ovr}, pot ${t.pot}${t.club ? `, ${t.club}` : ''}${t.value ? `, ${money(t.value, cur)}` : ''})`).join('; ')}` : '',
    season.transfers.length ? `NEGÓCIOS DESTA TEMPORADA: ${season.transfers.map((t) => `${t.dir} ${t.name}${t.fee ? ` ${money(t.fee, cur)}` : ''}`).join('; ')}` : '',
  ]
  const i = career.seasons.findIndex((s) => s.id === season.id)
  const prev = career.seasons.slice(0, i).reverse().find((s) => s.players.length > 0)
  if (prev) {
    const c = compareSeasons(prev, season)
    const moved = c.stayed.filter((d) => d.dOvr !== 0)
    parts.push(
      '',
      `DESDE ${prev.label}: ${moved.length ? moved.map((d) => `${d.name} ${d.dOvr > 0 ? '+' : ''}${d.dOvr}`).join(', ') : 'ninguém mudou de GER'}`,
      c.arrived.length ? `CHEGARAM: ${c.arrived.map((p) => `${p.name} (GER ${p.ovr})`).join(', ')}` : '',
      c.left.length ? `SAÍRAM: ${c.left.map((p) => `${p.name} (GER ${p.ovr})`).join(', ')}` : '',
    )
  }
  return parts.filter((x, n, all) => x !== '' || all[n - 1] !== '').join('\n')
}

const ROLE = `Você é o auxiliar técnico de um treinador no modo carreira de um jogo de futebol. Responda em português do Brasil, direto, como um auxiliar falando com o técnico.
Use só os dados abaixo: não invente jogadores, números nem fatos. Ao falar de reforços, descreva o perfil a buscar (posição, GER, idade, potencial, faixa de preço) e só cite nomes que estejam nos alvos observados. Se faltar um dado para responder, diga qual.
Formato: texto simples. Títulos em linhas que começam com "## ", listas com "- ", e **negrito** apenas em nomes de jogadores e posições.`

export function reportPrompt(context: string): string {
  return `${ROLE}

${FC27}

Escreva a leitura do elenco em no máximo 450 palavras, com estas seções:
## Diagnóstico (3 frases: nível do time, maior força, maior risco)
## Pontos fracos (do mais grave para o menos, com o porquê)
## Onde reforçar (posição e perfil de cada reforço, em ordem de prioridade, cabendo na verba se ela for informada)
## Quem sai e quem fica (vender, emprestar, renovar: nomes e motivo em uma linha cada)
## Promessas (quem merece minutos e o que cada um pode virar)
## Próximos passos (até 5 ações, na ordem em que devem ser feitas)

Vá além do que o app já calculou: cruze idade, contrato, salário, desempenho e evolução para apontar o que os números isolados não mostram.

DADOS
${context}`
}

/** Conversa: a primeira fala fixa as regras e os dados; depois vêm as perguntas. */
export function chatTurns(context: string, history: Turn[]): Turn[] {
  return [{ role: 'user', content: `${ROLE}\nRespostas curtas: até 150 palavras, a menos que eu peça detalhe.\n\n${FC27}\n\nDADOS\n${context}` }, ...history.slice(-12)]
}

const COLUMNS: [string, string][] = [
  ['nome', 'Nome'], ['idade', 'Idade'], ['posicoes', 'Posições'], ['ger', 'GER'], ['ger_dinamico', 'GER dinâmico'], ['potencial', 'Potencial'],
  ['valor', 'Valor'], ['salario', 'Salário'], ['contrato', 'Contrato'], ['situacao', 'Situação'], ['papel', 'Papel'], ['moral', 'Moral'],
  ['forma', 'Forma'], ['jogos', 'Jogos'], ['gols', 'Gols'], ['assistencias', 'Assistências'], ['sem_sofrer_gol', 'Jogos sem sofrer gol'], ['nota', 'Nota'],
]

const EXTRACT = `Extraia os jogadores de futebol que aparecem no material abaixo (telas do modo carreira do EA SPORTS FC ou texto solto).
Responda só com um array JSON, um objeto por jogador, usando apenas estas chaves quando o dado aparecer:
${COLUMNS.map(([k]) => k).join(', ')}.
Regras: "posicoes" são as siglas como aparecem (ex.: "ATA PE"), a principal primeiro. "ger" e "potencial" são números de 1 a 99; se o potencial for uma faixa, escreva "82-90". "valor" e "salario" como aparecem (ex.: "€45M", "120K"). "contrato" é o ano final. "situacao" só se indicar empréstimo ou base. Não invente nem estime: omita a chave que não estiver visível. Não repita jogador.
Exemplo: [{"nome":"João Silva","idade":24,"posicoes":"MC VOL","ger":80,"potencial":85,"valor":"€35M","contrato":2029}]`

/** Lê prints ou texto bagunçado e devolve uma tabela (TSV) pronta para a importação. */
export async function extractPlayers(sample: Sample, input: { text?: string; images?: Blob[] }, signal?: AbortSignal): Promise<string> {
  const limits = await sample.limits().catch(() => ({} as Awaited<ReturnType<Sample['limits']>>))
  const per = limits.images?.maxCount ?? 0
  const images = input.images ?? []
  if (images.length && !per) throw { code: 'images_unavailable' }
  const batches: (Blob[] | undefined)[] = images.length ? Array.from({ length: Math.ceil(images.length / per) }, (_, i) => images.slice(i * per, (i + 1) * per)) : [undefined]
  const rows: Record<string, unknown>[] = []
  for (const batch of batches) {
    const prompt = batch ? `${EXTRACT}\n\nO material são as imagens anexadas.` : `${EXTRACT}\n\nMATERIAL\n${(input.text ?? '').slice(0, 60000)}`
    const out = await sample.json<unknown>(prompt, { images: batch, signal })
    if (Array.isArray(out)) rows.push(...out.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object'))
  }
  const seen = new Set<string>()
  const unique = rows.filter((r) => { const k = String(r.nome ?? '').toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true })
  if (unique.length === 0) throw { code: 'invalid_json' }
  const used = COLUMNS.filter(([k]) => unique.some((r) => r[k] != null && r[k] !== ''))
  const cell = (v: unknown) => (v == null ? '' : String(v).replace(/[\t\n\r]+/g, ' '))
  return [used.map(([, h]) => h).join('\t'), ...unique.map((r) => used.map(([k]) => cell(r[k])).join('\t'))].join('\n')
}
