import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { Career, Season } from '../domain/types'
import type { Analysis } from '../domain/analysis'
import { aiError, chatTurns, reportPrompt, seasonContext, useSample, type Turn } from '../ai'
import { useStore } from '../store'
import { Card, Empty } from '../components/ui'

/** Mostra a resposta da IA como texto: títulos "## ", listas "- " e **negrito**. Nunca vira HTML. */
function Rich({ text }: { text: string }) {
  const bold = (s: string): ReactNode[] => s.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))
  const blocks: ReactNode[] = []
  let items: string[] = []
  const flush = () => { if (items.length) { blocks.push(<ul key={blocks.length} className="list-disc space-y-1 pl-5">{items.map((x, i) => <li key={i}>{bold(x)}</li>)}</ul>); items = [] } }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    const item = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/)
    if (item) { items.push(item[1]); continue }
    flush()
    if (!line) continue
    const head = line.match(/^#{1,4}\s+(.*)$/)
    blocks.push(head ? <h3 key={blocks.length} className="pt-2 text-lg">{head[1].replace(/\*\*/g, '')}</h3> : <p key={blocks.length}>{bold(line)}</p>)
  }
  flush()
  return <div className="max-w-[70ch] space-y-2">{blocks}</div>
}

const SUGGESTIONS = [
  'Qual é o ponto mais vulnerável do time hoje?',
  'Quem eu vendo para fazer caixa sem enfraquecer o time?',
  'Monte um plano para a próxima janela com a verba que tenho.',
  'Quais jovens merecem virar titulares na próxima temporada?',
]

export function Assistant({ career, season, analysis }: { career: Career; season: Season; analysis: Analysis }) {
  const sample = useSample()
  const updateSeason = useStore((s) => s.updateSeason)
  const context = useMemo(() => seasonContext(career, season, analysis), [career, season, analysis])
  const [live, setLive] = useState<string | undefined>()
  const [reportError, setReportError] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [answer, setAnswer] = useState<string | undefined>()
  const [chatError, setChatError] = useState('')
  const [question, setQuestion] = useState('')
  const ctl = useRef<AbortController | undefined>(undefined)
  const busy = live !== undefined || answer !== undefined

  if (analysis.kpis.squadSize === 0) {
    return (<><h1>Auxiliar com IA</h1><div className="mt-6"><Empty title="Sem elenco, sem leitura">Cadastre ou importe os jogadores desta temporada para a IA ter o que analisar.</Empty></div></>)
  }
  if (sample === null) {
    return (
      <>
        <h1>Auxiliar com IA</h1>
        <div className="mt-6">
          <Empty title="A IA funciona com o app aberto no Claude">
            Abra esta página pelo link do Claude, com a sua conta. Lá o auxiliar lê o elenco, escreve a análise e responde às suas perguntas, sem chave de API nem cobrança à parte.
          </Empty>
        </div>
      </>
    )
  }

  const writeReport = async () => {
    if (!sample || busy) return
    ctl.current = new AbortController()
    setReportError('')
    setLive('')
    try {
      const { text, truncated } = await sample(reportPrompt(context), { signal: ctl.current.signal, cache: false, onText: (u) => setLive(u.text) })
      updateSeason({ aiReport: { text: truncated ? `${text}\n\n(A resposta foi cortada por tamanho.)` : text, at: new Date().toISOString() } })
    } catch (e) {
      const partial = (e as { text?: string })?.text
      if (partial && (e as { code?: string })?.code === 'cancelled') updateSeason({ aiReport: { text: `${partial}\n\n(Leitura interrompida.)`, at: new Date().toISOString() } })
      setReportError(aiError(e))
    } finally { setLive(undefined) }
  }

  const send = async (q: string) => {
    const text = q.trim()
    if (!sample || busy || !text) return
    const history: Turn[] = [...turns, { role: 'user', content: text }]
    setTurns(history)
    setQuestion('')
    setChatError('')
    setAnswer('')
    ctl.current = new AbortController()
    try {
      const r = await sample(chatTurns(context, history), { signal: ctl.current.signal, cache: false, onText: (u) => setAnswer(u.text) })
      setTurns([...history, { role: 'assistant', content: r.text }])
    } catch (e) {
      const partial = (e as { text?: string })?.text
      if (partial) setTurns([...history, { role: 'assistant', content: `${partial}\n\n(Resposta interrompida.)` }])
      setChatError(aiError(e))
    } finally { setAnswer(undefined) }
  }

  const stop = <button className="btn" onClick={() => ctl.current?.abort()}>Parar</button>
  const report = live ?? season.aiReport?.text
  const waiting = sample === undefined

  return (
    <>
      <h1>Auxiliar com IA</h1>
      <p className="mt-1 max-w-3xl text-mute">
        O Claude lê o elenco de {season.label}, os números e a evolução da carreira e interpreta junto com você. Usa a sua conta do Claude; na primeira vez ele pede permissão.
      </p>

      <Card
        title="Leitura do elenco" className="mt-6"
        action={live !== undefined ? stop : <button className="btn btn-primary" disabled={waiting || busy} onClick={writeReport}>{season.aiReport ? 'Refazer a leitura' : 'Pedir a leitura'}</button>}
      >
        {report ? <Rich text={report} /> : live === '' ? <p className="text-mute">Lendo o elenco. A primeira resposta pode levar até um minuto.</p> : (
          <p className="text-mute">{waiting ? 'Procurando o Claude nesta página…' : 'Peça a leitura para receber diagnóstico, pontos fracos, onde reforçar, quem sai, promessas e próximos passos.'}</p>
        )}
        {live === '' && report && <p className="mt-2 text-sm text-mute">Escrevendo uma nova leitura…</p>}
        {reportError && <p className="mt-3 font-semibold text-[#b3261e]">{reportError}</p>}
        {season.aiReport && live === undefined && (
          <p className="mt-4 text-sm text-mute">Escrita em {new Date(season.aiReport.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}. Refaça depois de mudar o elenco.</p>
        )}
      </Card>

      <Card title="Pergunte ao auxiliar" className="mt-6" action={turns.length > 0 && answer === undefined ? <button className="btn btn-ghost" onClick={() => { setTurns([]); setChatError('') }}>Limpar conversa</button> : undefined}>
        {turns.length === 0 && answer === undefined && (
          <div className="mb-4 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => <button key={s} className="btn h-auto whitespace-normal text-left font-normal" disabled={waiting || busy} onClick={() => send(s)}>{s}</button>)}
          </div>
        )}
        <div className="space-y-4">
          {turns.map((t, i) => t.role === 'user'
            ? <p key={i} className="ml-auto w-fit max-w-[60ch] rounded-lg bg-ink px-3 py-2 text-white">{t.content}</p>
            : <Rich key={i} text={t.content} />)}
          {answer !== undefined && (answer ? <Rich text={answer} /> : <p className="text-mute">Pensando…</p>)}
        </div>
        {chatError && <p className="mt-3 font-semibold text-[#b3261e]">{chatError}</p>}
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(question) }}>
          <input className="input" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ex.: vale renovar com o capitão ou vender agora?" aria-label="Sua pergunta" />
          {answer !== undefined ? stop : <button className="btn btn-primary" disabled={waiting || busy || !question.trim()}>Perguntar</button>}
        </form>
      </Card>
    </>
  )
}
