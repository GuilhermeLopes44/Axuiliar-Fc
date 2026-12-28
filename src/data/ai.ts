import { useEffect, useState } from 'react'
import type { RawTables } from '../domain/importPlan'
import { slug } from '../domain/model'
import { claudeApi } from './platform'

// A IA do app é o próprio Claude, pela conta de quem está usando: sem chave de API e sem servidor.
// Só existe quando a página está aberta dentro do Claude; fora dele as telas explicam isso.

export interface Turn { role: 'user' | 'assistant'; content: string }
interface Options { onText?: (u: { text: string }) => void; signal?: AbortSignal; images?: Blob[]; cache?: boolean }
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
  switch ((e as { code?: string })?.code) {
    case 'cancelled': return ''
    case 'not_granted': case 'sampling_disabled': case 'not_declared': case 'capability_disabled': case 'capability_removed':
      return 'O Claude não está liberado para esta página. Recarregue e aceite o pedido de permissão para usar a IA.'
    case 'rate_limited': return 'Você atingiu o limite de uso do Claude por agora. Tente de novo mais tarde.'
    case 'session_expired': return 'Sua sessão expirou. Entre de novo no Claude e recarregue a página.'
    case 'refused': return 'O Claude não respondeu a esse pedido. Tente reformular.'
    case 'prompt_too_large': return 'Há dados demais para enviar de uma vez. Tente com menos imagens.'
    case 'image_rejected': case 'images_unavailable': return 'Não consegui usar essa imagem. Envie PNG ou JPG de até 20 MB.'
    case 'invalid_json': case 'empty_completion': return 'A resposta veio em um formato que não consegui ler. Tente de novo.'
    default: return 'A conexão com o Claude falhou. Tente de novo.'
  }
}

const FC27 = `Como o modo carreira do FC 27 funciona (use ao interpretar):
- Overall dinâmico: o overall base oscila com forma e moral (somam ou tiram) e preparo físico (só tira).
- Potencial dinâmico: jogar bem sobe o potencial; má fase longa ou ficar sem jogar derruba. Jovens precisam de minutos.
- Cada jogador pode ter até 7 posições e joga nas secundárias sem punição.
- Mercado: negociações em etapas, com rivais na disputa; acordos aceitam parcelas, bônus, recompra e % de revenda.
- Contrato no último ano: o jogador pode assinar pré-contrato nos 6 meses finais e sair de graça.
- Lesões têm risco de recaída; elenco curto custa caro.`

const ROLE = `Você é o analista de desempenho de um treinador no modo carreira de um jogo de futebol. Responda em português do Brasil, direto.
Use só os dados abaixo. Regra principal: não invente jogadores, números nem fatos, e não estime o que está marcado com "?" ou "não informado" — diga que falta. Toda afirmação precisa de um número dos dados ao lado. Ao falar de reforços, descreva o perfil a buscar (posição, idade, faixa de overall) sem citar nomes de fora do elenco.
Formato: texto simples. Títulos em linhas que começam com "## ", listas com "- ", e **negrito** só em nomes de jogadores.`

export function reportPrompt(context: string): string {
  return `${ROLE}

${FC27}

Escreva a leitura da temporada em no máximo 450 palavras, com estas seções:
## Diagnóstico (3 frases: o que a temporada foi, a maior força, o maior risco)
## O que os números mostram (ataque, defesa e diferenças entre competições)
## Jogadores (quem carrega o time, quem caiu, quem merece mais minutos)
## Mercado (o que as contratações entregaram e que perfil falta)
## Próximos passos (até 5 ações, na ordem)
## O que falta registrar (dados ausentes que mudariam esta análise)

Vá além do que a plataforma já calculou: cruze desempenho, idade, uso, custo e lesões.

DADOS
${context}`
}

/** Conversa: a primeira fala fixa as regras e os dados; depois vêm as perguntas. */
export function chatTurns(context: string, history: Turn[]): Turn[] {
  return [{ role: 'user', content: `${ROLE}\nRespostas curtas: até 150 palavras, a menos que eu peça detalhe.\n\n${FC27}\n\nDADOS\n${context}` }, ...history.slice(-12)]
}

const KEYS = ['nome', 'posicao', 'posicoes_secundarias', 'idade', 'overall', 'potencial', 'jogos', 'gols', 'assistencias', 'sem_sofrer_gols', 'camisa', 'valor', 'salario', 'contrato_fim']

const EXTRACT = `Extraia os jogadores de futebol que aparecem no material abaixo (telas do modo carreira do EA SPORTS FC ou texto solto).
Responda só com um array JSON, um objeto por jogador, usando apenas estas chaves quando o dado aparecer:
${KEYS.join(', ')}.
Regras: "posicao" é a sigla principal como aparece (ex.: "ATA"); "posicoes_secundarias" as demais, separadas por espaço. "overall" e "potencial" são números de 1 a 99. "valor" e "salario" como aparecem (ex.: "€45M", "120K"). "contrato_fim" é o ano final. Não invente nem estime: omita a chave que não estiver visível. Não repita jogador.
Exemplo: [{"nome":"João Silva","idade":24,"posicao":"MC","overall":80,"potencial":85,"jogos":31,"gols":4}]`

/** Lê prints ou texto solto e devolve linhas de jogadores e de elenco para o plano de importação conferir. */
export async function extractSquad(sample: Sample, temporada_id: string, input: { text?: string; images?: Blob[] }, signal?: AbortSignal): Promise<RawTables> {
  const limits = await sample.limits().catch(() => ({} as Awaited<ReturnType<Sample['limits']>>))
  const per = limits.images?.maxCount ?? 0
  const images = input.images ?? []
  if (images.length && !per) throw { code: 'images_unavailable' }
  const batches: (Blob[] | undefined)[] = images.length ? Array.from({ length: Math.ceil(images.length / per) }, (_, i) => images.slice(i * per, (i + 1) * per)) : [undefined]
  const found: Record<string, unknown>[] = []
  for (const batch of batches) {
    const prompt = batch ? `${EXTRACT}\n\nO material são as imagens anexadas.` : `${EXTRACT}\n\nMATERIAL\n${(input.text ?? '').slice(0, 60000)}`
    const out = await sample.json<unknown>(prompt, { images: batch, signal })
    if (Array.isArray(out)) found.push(...out.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object'))
  }
  const seen = new Set<string>()
  const unique = found.filter((r) => { const k = slug(String(r.nome ?? '')); if (!k || seen.has(k)) return false; seen.add(k); return true })
  if (unique.length === 0) throw { code: 'invalid_json' }
  const v = (x: unknown) => (x == null || x === '' ? null : x)
  return {
    fontes: [{ fonte_id: 'IA_CAPTURAS', descricao: 'Leitura de capturas de tela pela IA, conferida pelo usuário', tipo: 'Captura lida por IA' }],
    jogadores: unique.map((r) => ({ jogador_id: slug(String(r.nome)), nome: String(r.nome).trim(), posicao_principal: v(r.posicao), posicoes_secundarias: v(r.posicoes_secundarias) })),
    elenco: unique.map((r) => ({
      elenco_id: `${temporada_id}_${slug(String(r.nome))}`, temporada_id, jogador_id: slug(String(r.nome)), jogos: v(r.jogos), gols: v(r.gols), assistencias: v(r.assistencias), sem_sofrer_gols: v(r.sem_sofrer_gols),
      camisa: v(r.camisa), overall_base: v(r.overall), potencial: v(r.potencial), idade: v(r.idade), valor_eur: v(r.valor), salario_eur: v(r.salario), contrato_fim: v(r.contrato_fim), fonte_id: 'IA_CAPTURAS',
    })),
  }
}
