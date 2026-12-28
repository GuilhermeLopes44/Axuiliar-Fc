import { useMemo, useRef, useState, type ReactNode } from 'react'
import { rows } from '../../domain/model'
import { seasonLabel, seasonsOf, squadOf, type PlayerLine } from '../../domain/analytics'
import { dependencyOf, efficiencyOf, goalMinutes, recommendationsOf } from '../../domain/insights'
import { seasonBrief } from '../../domain/brief'
import { planImport, type ImportPlan } from '../../domain/importPlan'
import { MIN_PLANNER, plannerSeason } from '../../domain/planner/adapter'
import { LEVEL_NAME, analyze } from '../../domain/planner/analysis'
import { DEFAULT_FORMATION, FORMATION_NAMES } from '../../domain/planner/formations'
import { POS_LABEL, POS_NAME } from '../../domain/planner/positions'
import { useStore } from '../../data/store'
import { aiError, chatTurns, extractSquad, reportPrompt, useSample, type Turn } from '../../data/ai'
import type { PageProps } from '../App'
import { go } from '../hooks'
import { Card, Empty, LEVEL_COLOR, Note, PlayerLink, Stat, Tabs, V, nf, pct } from '../components/ui'
import { BarList, GroupedBars, SERIES, WDL } from '../components/charts'
import { Pitch } from '../components/Pitch'
import { PlanView } from '../components/ImportFlow'

type Tab = 'recomendacoes' | 'comparar' | 'eficiencia' | 'dependencia' | 'planejador' | 'ia'
const TOM = { risco: 'chip-loss', 'atenção': 'chip-warn', oportunidade: 'chip-win', dados: 'chip-info' } as const

/** Texto simples da IA: "## título", "- item" e **negrito**. Nada de HTML vindo do modelo. */
function Rich({ text }: { text: string }) {
  const bold = (s: string): ReactNode[] => s.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))
  const out: ReactNode[] = []
  let list: string[] = []
  const flush = () => { if (list.length) { out.push(<ul key={`l${out.length}`} className="m-0 grid list-disc gap-1 pl-5">{list.map((l, i) => <li key={i}>{bold(l)}</li>)}</ul>); list = [] } }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) { flush(); continue }
    if (/^[-•*] /.test(line)) { list.push(line.slice(2)); continue }
    flush()
    out.push(/^#{1,3} /.test(line) ? <h3 key={out.length} className="mt-2 text-[1.02rem]">{line.replace(/^#+ /, '')}</h3> : <p key={out.length} className="m-0">{bold(line)}</p>)
  }
  flush()
  return <div className="grid max-w-[74ch] gap-2 leading-relaxed">{out}</div>
}

function Compare({ db, tid }: PageProps) {
  const seasons = seasonsOf(db)
  const squad = squadOf(db, tid)
  const byGa = [...squad].sort((a, b) => (b.ga ?? -1) - (a.ga ?? -1))
  const [a, setA] = useState({ j: byGa[0]?.jogador.jogador_id ?? '', t: tid })
  const [b, setB] = useState({ j: byGa[1]?.jogador.jogador_id ?? '', t: tid })
  const line = (x: { j: string; t: string }): PlayerLine | undefined => squadOf(db, x.t).find((l) => l.jogador.jogador_id === x.j)
  const la = line(a), lb = line(b)
  const metrics: { label: string; get: (l: PlayerLine) => number | null | undefined; digits?: number; lower?: boolean }[] = [
    { label: 'Jogos', get: (l) => l.elenco.jogos }, { label: 'Gols', get: (l) => l.elenco.gols }, { label: 'Assistências', get: (l) => l.elenco.assistencias },
    { label: 'Gols + assistências', get: (l) => l.ga }, { label: 'Gols + assistências por jogo', get: (l) => l.gaPorJogo, digits: 2 },
    { label: 'Nota média (partidas com nota)', get: (l) => l.notaMedia, digits: 2 }, { label: 'Jogos sem sofrer gols', get: (l) => l.elenco.sem_sofrer_gols },
    { label: 'Overall', get: (l) => l.elenco.overall_base ?? l.elenco.overall_exibido }, { label: 'Potencial', get: (l) => l.elenco.potencial }, { label: 'Idade', get: (l) => l.elenco.idade, lower: true },
  ]
  const Picker = ({ value, onChange, label, color }: { value: typeof a; onChange: (v: typeof a) => void; label: string; color: string }) => (
    <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0">
      <legend className="mb-1 flex items-center gap-2 p-0 text-[0.86rem] font-semibold"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden="true" />{label}</legend>
      <label className="sr-only" htmlFor={`${label}-t`}>Temporada do {label}</label>
      <select id={`${label}-t`} className="input" value={value.t} onChange={(e) => onChange({ t: e.target.value, j: squadOf(db, e.target.value).some((l) => l.jogador.jogador_id === value.j) ? value.j : squadOf(db, e.target.value)[0]?.jogador.jogador_id ?? '' })}>{seasons.map((s) => <option key={s.temporada_id} value={s.temporada_id}>{seasonLabel(s.temporada_id)}</option>)}</select>
      <label className="sr-only" htmlFor={`${label}-j`}>{label}</label>
      <select id={`${label}-j`} className="input" value={value.j} onChange={(e) => onChange({ ...value, j: e.target.value })}>{squadOf(db, value.t).map((l) => <option key={l.jogador.jogador_id} value={l.jogador.jogador_id}>{l.jogador.nome}{l.jogador.posicao_principal ? ` (${l.jogador.posicao_principal})` : ''}</option>)}</select>
    </fieldset>
  )
  if (squad.length < 2 && seasons.length < 2) return <Empty title="Faltam jogadores para comparar">Com dois jogadores no elenco a comparação lado a lado aparece aqui.</Empty>
  return (
    <Card title="Comparar jogadores" hint="Dois jogadores, ou o mesmo jogador em temporadas diferentes. A barra mostra a parte de cada um na soma dos dois.">
      <div className="grid gap-4 sm:grid-cols-2"><Picker label="Jogador A" color={SERIES.main} value={a} onChange={setA} /><Picker label="Jogador B" color={SERIES.other} value={b} onChange={setB} /></div>
      {!la || !lb ? <p className="mt-5 text-muted">Escolha os dois jogadores.</p> : (
        <>
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-baseline gap-3">
            <div className="text-right"><PlayerLink id={la.jogador.jogador_id}>{la.jogador.nome}</PlayerLink><div className="text-[0.84rem] text-muted">{seasonLabel(a.t)}</div></div>
            <span className="text-faint">×</span>
            <div><PlayerLink id={lb.jogador.jogador_id}>{lb.jogador.nome}</PlayerLink><div className="text-[0.84rem] text-muted">{seasonLabel(b.t)}</div></div>
          </div>
          <ul className="m-0 mt-4 grid list-none gap-3.5 p-0">
            {metrics.map((m) => {
              const x = m.get(la), y = m.get(lb)
              const total = (x ?? 0) + (y ?? 0)
              const best = x == null || y == null || x === y ? 0 : (m.lower ? x < y : x > y) ? 1 : 2
              return (
                <li key={m.label}>
                  <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] items-baseline gap-2">
                    <span className={`tnum text-right ${best === 1 ? 'font-extrabold' : ''}`}><V v={x} digits={m.digits ?? 0} /></span>
                    <span className="text-center text-[0.86rem] text-muted">{m.label}</span>
                    <span className={`tnum ${best === 2 ? 'font-extrabold' : ''}`}><V v={y} digits={m.digits ?? 0} /></span>
                  </div>
                  {x != null && y != null && total > 0 && !m.lower
                    ? <div className="mt-1 flex h-[7px] gap-[2px]" aria-hidden="true"><span className="rounded-l" style={{ width: `${(x / total) * 100}%`, background: SERIES.main }} /><span className="flex-1 rounded-r" style={{ background: SERIES.other }} /></div>
                    : <div className="mt-1 h-[7px] rounded bg-[rgb(255_255_255/0.06)]" aria-hidden="true" />}
                </li>
              )
            })}
          </ul>
          <p className="mt-4 text-[0.84rem] text-muted">Negrito marca quem leva a melhor em cada linha. Onde falta registro de um dos lados não há vencedor.</p>
        </>
      )}
    </Card>
  )
}

function Efficiency({ db, tid }: PageProps) {
  const comps = [...new Set(rows(db, 'partidas').filter((p) => p.temporada_id === tid).map((p) => p.competicao_id))]
  const [cid, setCid] = useState('')
  const e = efficiencyOf(db, tid, cid || undefined)
  const gm = goalMinutes(db, tid)
  const nome = (id: string) => rows(db, 'competicoes').find((c) => c.competicao_id === id)?.nome ?? id
  if (e.jogos === 0) return <Empty title="Sem partidas com placar" action={<a className="btn btn-primary" href="#partidas">Registrar partida</a>}>A eficiência é medida no registro de partidas. Registre placares para ver gols por jogo, jogos sem sofrer gol e o desempenho por mando.</Empty>
  return (
    <div className="grid gap-5">
      <Card title="Eficiência ofensiva e defensiva" hint={`Medida nas ${e.jogos} partidas com placar do registro${e.semPlacar ? ` (${e.semPlacar} sem placar ficaram de fora)` : ''}. Pode diferir dos totais da campanha quando o registro é parcial.`}
        actions={<><label className="sr-only" htmlFor="ef-comp">Competição</label><select id="ef-comp" className="input !w-auto" value={cid} onChange={(ev) => setCid(ev.target.value)}><option value="">Todas as competições</option>{comps.map((id) => <option key={id} value={id}>{nome(id)}</option>)}</select></>}>
        <div className="grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Gols por jogo" accent><V v={e.golsPorJogo} digits={2} /></Stat>
          <Stat label="Sofridos por jogo"><V v={e.sofridosPorJogo} digits={2} /></Stat>
          <Stat label="Marcou em" sub={`${pct(e.marcouEm / e.jogos, 0)} dos jogos`}>{e.marcouEm}</Stat>
          <Stat label="Passou em branco">{e.naoMarcou}</Stat>
          <Stat label="Sem sofrer gol" sub={`${pct(e.semSofrer / e.jogos, 0)} dos jogos`}>{e.semSofrer}</Stat>
          <Stat label="Vitórias por 3 ou mais">{e.goleadas}</Stat>
        </div>
      </Card>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Por mando de campo" pad={false}>
          <div className="overflow-x-auto px-1 pb-2">
            <table className="tbl">
              <caption className="sr-only">Desempenho por mando</caption>
              <thead><tr><th scope="col">Mando</th><th scope="col" className="num">J</th><th scope="col">V · E · D</th><th scope="col" className="num">Gols</th><th scope="col" className="num">Aprov.</th></tr></thead>
              <tbody>{e.porMando.map((m) => <tr key={m.mando}><th scope="row">{m.mando}</th><td className="num">{m.jogos}</td><td><WDL v={m.v} e={m.e} d={m.d} /></td><td className="num">{m.gp}:{m.gc}</td><td className="num font-bold">{pct((m.v * 3 + m.e) / (m.jogos * 3))}</td></tr>)}</tbody>
            </table>
          </div>
        </Card>
        <Card title="Quando saem os gols" hint={gm.comMinuto ? `${gm.comMinuto} gols com minuto registrado em todas as competições${gm.semMinuto ? `; ${gm.semMinuto} sem minuto ficaram de fora` : ''}.` : undefined}>
          {gm.comMinuto === 0 ? <p className="text-muted">Nenhum gol com minuto registrado nesta temporada.</p> : <GroupedBars caption="Gols por faixa de minuto" names={['Marcados', 'Sofridos']} groups={gm.bins.map((b) => ({ label: b.faixa, values: [b.clube, b.adversario] }))} />}
        </Card>
      </div>
    </div>
  )
}

function Dependence({ db, tid }: PageProps) {
  const d = dependencyOf(db, tid)
  if (!d.totalGols) return <Empty title="Sem gols registrados no elenco">A dependência mede quanto dos gols do elenco sai dos mesmos jogadores.</Empty>
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <Card title="Concentração dos gols" hint={`${d.totalGols} gols registrados no elenco da temporada.`}>
        <div className="grid grid-cols-2 gap-5">
          <Stat label="Artilheiro sozinho" accent sub={d.linhas[0]?.line.jogador.nome}><V v={d.top1} fmt={(x) => pct(x, 0)} /></Stat>
          <Stat label="Três maiores artilheiros" sub={d.linhas.slice(0, 3).map((l) => l.line.jogador.nome.split(' ').slice(-1)[0]).join(', ')}><V v={d.top3} fmt={(x) => pct(x, 0)} /></Stat>
        </div>
        <p className="mt-5 text-[0.9rem] text-muted">{d.top1 != null && d.top1 >= 0.3 ? 'Acima de 30% em um só jogador, uma lesão ou má fase dele pesa no ataque inteiro.' : d.top3 != null && d.top3 >= 0.6 ? 'Três jogadores fazem mais de 60% dos gols: vale ter um quarto finalizador.' : 'Os gols estão bem distribuídos entre o elenco.'}</p>
      </Card>
      <Card title="De quem vêm os gols" hint="Fatia de cada jogador nos gols do elenco. Ao lado, em quantos gols ele participou contando assistências.">
        <BarList caption="Gols por jogador" items={d.linhas.slice(0, 10).map((l) => ({ key: l.line.jogador.jogador_id, label: <PlayerLink id={l.line.jogador.jogador_id}>{l.line.jogador.nome}</PlayerLink>, value: l.gols, display: `${l.gols} (${pct(l.fatia, 0)})`, note: l.participacao != null ? `participa de ${pct(l.participacao, 0)}` : undefined }))} />
      </Card>
    </div>
  )
}

function Planner({ db, tid }: PageProps) {
  const [formation, setFormation] = useState(DEFAULT_FORMATION)
  const plan = useMemo(() => plannerSeason(db, tid, formation), [db, tid, formation])
  const analysis = useMemo(() => (plan.season ? analyze(plan.season) : undefined), [plan.season])
  if (!analysis) {
    return (
      <Empty title={`O planejador precisa de ${MIN_PLANNER} jogadores completos`} action={<><a className="btn btn-primary" href="#elenco">Completar no elenco</a><a className="btn" href="#dados">Importar planilha</a></>}>
        Para montar o melhor onze e medir cada posição, o jogador precisa de overall, idade e posição registrados. Em {seasonLabel(tid)} há {plan.usados} {plan.usados === 1 ? 'jogador assim' : 'jogadores assim'}{plan.faltando.length ? `; faltam dados de ${plan.faltando.length} (${plan.faltando.slice(0, 6).join(', ')}${plan.faltando.length > 6 ? '…' : ''})` : ''}. A plataforma não preenche o que falta com estimativa.
      </Empty>
    )
  }
  return (
    <div className="grid gap-5">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="Melhor onze" hint={`Média de ${nf(analysis.xi.avg, 1)} de overall. Cor de cada posição: saúde (qualidade, reserva, idade).`}
          actions={<><label className="sr-only" htmlFor="formacao">Formação</label><select id="formacao" className="input !w-auto" value={formation} onChange={(e) => setFormation(e.target.value)}>{FORMATION_NAMES.map((f) => <option key={f}>{f}</option>)}</select></>}>
          <Pitch lineup={analysis.xi} reports={analysis.positions} />
          {plan.faltando.length > 0 && <p className="mt-3 text-[0.84rem] text-muted">Fora da conta por falta de overall, idade ou posição: {plan.faltando.join(', ')}.</p>}
        </Card>
        <Card title="Prioridades de mercado" hint="Ordenadas pela posição em pior estado.">
          {analysis.priorities.length === 0 ? <p className="text-muted">Nenhuma posição pede reforço pelos critérios do planejador.</p> : (
            <ol className="m-0 grid list-none gap-3 p-0">
              {analysis.priorities.slice(0, 6).map((p, i) => (
                <li key={i} className="rounded-xl border border-line p-3.5">
                  <div className="flex flex-wrap items-center gap-2"><span className="chip" style={{ borderColor: LEVEL_COLOR[p.level], color: LEVEL_COLOR[p.level] }}>{LEVEL_NAME[p.level]}</span><b>{p.title}</b></div>
                  <p className="mt-1.5 text-[0.9rem] text-muted">{p.detail}</p>
                  {(p.minOvr || p.maxAge) && <p className="mt-1 text-[0.86rem]">Perfil: {[p.minOvr ? `overall ${p.minOvr}+` : '', p.minPot ? `potencial ${p.minPot}+` : '', p.maxAge ? `até ${p.maxAge} anos` : ''].filter(Boolean).join(', ')}</p>}
                  {p.internal.length > 0 && <p className="mt-1 text-[0.86rem] text-muted">Solução interna: {p.internal.map((x) => x.name).join(', ')}</p>}
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
      <Card title="Saúde por posição" pad={false}>
        <div className="overflow-x-auto px-1 pb-2">
          <table className="tbl">
            <caption className="sr-only">Saúde de cada posição da formação</caption>
            <thead><tr><th scope="col">Posição</th><th scope="col">Estado</th><th scope="col">Titulares</th><th scope="col">Reservas</th><th scope="col">Motivos</th></tr></thead>
            <tbody>{analysis.positions.map((r) => <tr key={r.pos}><th scope="row"><abbr title={POS_NAME[r.pos]} className="no-underline">{POS_LABEL[r.pos]}</abbr></th><td><span className="chip" style={{ borderColor: LEVEL_COLOR[r.level], color: LEVEL_COLOR[r.level] }}>{LEVEL_NAME[r.level]} · {Math.round(r.health)}</span></td><td>{r.starters.map((s) => s.player ? `${s.player.name} (${s.rating})` : 'vaga aberta').join(', ')}</td><td className="text-muted">{r.backups.map((s) => s.player ? `${s.player.name} (${s.rating})` : '').filter(Boolean).join(', ') || 'ninguém'}</td><td className="text-[0.86rem] text-muted">{r.reasons.slice(0, 2).map((x) => x.text.replace(/\.$/, '')).join('. ') || 'sem ressalvas'}</td></tr>)}</tbody>
          </table>
        </div>
      </Card>
      {analysis.alerts.length > 0 && <Card title="Alertas do elenco"><ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2">{analysis.alerts.slice(0, 8).map((a, i) => <li key={i} className="rounded-xl border border-line p-3"><b>{a.title}</b><p className="mt-1 text-[0.88rem] text-muted">{a.detail}</p></li>)}</ul></Card>}
    </div>
  )
}

function Analyst({ career, db, tid }: PageProps) {
  const sample = useSample()
  const updateCareer = useStore((s) => s.updateCareer)
  const commit = useStore((s) => s.commit)
  const context = useMemo(() => seasonBrief(db, tid, { jogo: career.jogo, origem: career.origem }), [db, tid, career.jogo, career.origem])
  const saved = career.leituras?.[tid]
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState<'' | 'leitura' | 'chat' | 'captura'>('')
  const [error, setError] = useState('')
  const [history, setHistory] = useState<Turn[]>([])
  const [question, setQuestion] = useState('')
  const [pasted, setPasted] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [plan, setPlan] = useState<ImportPlan | undefined>()
  const [done, setDone] = useState('')
  const abort = useRef<AbortController | null>(null)

  if (sample === undefined) return <p className="text-muted" role="status">Procurando o Claude…</p>
  if (sample === null) {
    return <Empty title="O analista de IA funciona dentro do Claude">Aberta como artefato no Claude, esta aba usa o Claude da sua própria conta para escrever a leitura da temporada, responder perguntas sobre os dados e ler capturas de tela do elenco, sem chave de API e sem custo à parte. Fora do Claude, todo o resto da plataforma funciona normalmente, incluindo as recomendações por regra.</Empty>
  }
  const run = async (kind: typeof busy, fn: (signal: AbortSignal) => Promise<void>) => {
    abort.current?.abort(); abort.current = new AbortController()
    setBusy(kind); setError(''); setDone('')
    try { await fn(abort.current.signal) } catch (e) { setError(aiError(e)) } finally { setBusy('') }
  }
  const report = () => run('leitura', async (signal) => {
    setDraft('')
    const out = await sample(reportPrompt(context), { signal, onText: (u) => setDraft(u.text) })
    updateCareer({ leituras: { ...(career.leituras ?? {}), [tid]: { texto: out.text, em: new Date().toISOString() } } })
    setDraft('')
  })
  const ask = (q: string) => {
    const text = q.trim()
    if (!text || busy) return
    const next: Turn[] = [...history, { role: 'user', content: text }]
    setHistory(next); setQuestion('')
    void run('chat', async (signal) => {
      setHistory([...next, { role: 'assistant', content: '' }])
      const out = await sample(chatTurns(context, next), { signal, onText: (u) => setHistory([...next, { role: 'assistant', content: u.text }]) })
      setHistory([...next, { role: 'assistant', content: out.text }])
    }).then(() => setHistory((h) => (h.at(-1)?.role === 'assistant' && !h.at(-1)!.content ? h.slice(0, -1) : h)))
  }
  const read = () => run('captura', async (signal) => {
    const raw = await extractSquad(sample, tid, { text: pasted, images: files }, signal)
    setPlan(planImport(db, raw, 'mesclar'))
  })

  return (
    <div className="grid gap-5">
      <Note>A IA recebe um resumo em texto desta temporada, montado só com o que está no banco. O que falta vai escrito como "não informado", com a instrução de não estimar. Ainda assim, confira os números: as páginas da plataforma são a referência.</Note>
      {error && <Note tone="loss">{error}</Note>}
      <Card title={`Leitura de ${seasonLabel(tid)}`} hint={saved ? `Escrita em ${new Date(saved.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}. Fica guardada com a carreira.` : 'Um relatório de até 450 palavras: diagnóstico, números, jogadores, mercado e próximos passos.'}
        actions={busy === 'leitura' ? <button className="btn btn-sm" onClick={() => abort.current?.abort()}>Parar</button> : <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={report}>{saved ? 'Escrever de novo' : 'Escrever leitura'}</button>}>
        <div aria-live="polite">{busy === 'leitura' ? (draft ? <Rich text={draft} /> : <p className="text-muted">Lendo os dados da temporada…</p>) : saved ? <Rich text={saved.texto} /> : <p className="text-muted">Nenhuma leitura escrita para esta temporada.</p>}</div>
      </Card>

      <Card title="Pergunte ao analista" hint="Perguntas sobre esta temporada. A conversa não fica guardada.">
        {history.length === 0 && <div className="mb-3 flex flex-wrap gap-2">{['Qual posição eu deveria reforçar primeiro?', 'Quem merece mais minutos?', 'Onde o time perdeu pontos?'].map((q) => <button key={q} className="btn btn-sm" disabled={!!busy} onClick={() => ask(q)}>{q}</button>)}</div>}
        <div className="grid gap-3" aria-live="polite">
          {history.map((t, i) => <div key={i} className={t.role === 'user' ? 'ml-auto max-w-[80%] rounded-xl bg-raised px-3.5 py-2' : 'max-w-[92%]'}>{t.role === 'user' ? t.content : t.content ? <Rich text={t.content} /> : <span className="text-muted">Pensando…</span>}</div>)}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(question) }}>
          <label className="sr-only" htmlFor="pergunta">Sua pergunta</label>
          <input id="pergunta" className="input" placeholder="Escreva sua pergunta" value={question} onChange={(e) => setQuestion(e.target.value)} />
          {busy === 'chat' ? <button type="button" className="btn" onClick={() => abort.current?.abort()}>Parar</button> : <button className="btn btn-primary" disabled={!!busy || !question.trim()}>Perguntar</button>}
        </form>
      </Card>

      <Card title="Ler capturas de tela do elenco" hint={`A IA lê as telas do jogo (ou um texto colado) e propõe linhas para o elenco de ${seasonLabel(tid)}. Nada é gravado antes de você conferir o plano.`}>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-[0.86rem] font-semibold">Imagens (PNG ou JPG)
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="input" onChange={(e) => { setFiles([...(e.target.files ?? [])]); setPlan(undefined) }} />
            <span className="font-normal text-muted">{files.length ? `${files.length} ${files.length === 1 ? 'imagem escolhida' : 'imagens escolhidas'}` : 'Tela do elenco, de estatísticas ou de contratos.'}</span>
          </label>
          <label className="grid gap-1 text-[0.86rem] font-semibold">Ou cole um texto
            <textarea className="input min-h-[5.5rem]" value={pasted} onChange={(e) => { setPasted(e.target.value); setPlan(undefined) }} placeholder="Lista de jogadores com posição, idade, overall…" />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {busy === 'captura' ? <><button className="btn" onClick={() => abort.current?.abort()}>Parar</button><span className="text-muted" role="status">Lendo o material…</span></> : <button className="btn btn-primary" disabled={!!busy || (files.length === 0 && !pasted.trim())} onClick={read}>Ler e montar o plano</button>}
        </div>
        {plan && (
          <div className="mt-5 grid gap-3 border-t border-line pt-4">
            <PlanView plan={plan} notes={['As linhas vêm marcadas com a fonte "Leitura de capturas de tela pela IA". Confira nomes e números antes de aplicar.']} />
            <div className="flex gap-2"><button className="btn btn-primary" disabled={plan.novosErros.length > 0 || plan.mudancas === 0} onClick={() => { commit(plan.result, 'importação por IA', `${plan.mudancas} linhas lidas de capturas em ${seasonLabel(tid)}`, true); setPlan(undefined); setFiles([]); setPasted(''); setDone(`${plan.mudancas} linhas aplicadas. Um ponto de restauração foi guardado na Central de dados.`) }}>Aplicar ao elenco</button><button className="btn" onClick={() => setPlan(undefined)}>Descartar</button></div>
          </div>
        )}
        {done && <p className="mt-3 text-win" role="status">{done}</p>}
      </Card>
    </div>
  )
}

export function Intelligence(props: PageProps) {
  const { db, tid, arg } = props
  // A aba vem do endereço (#inteligencia/eficiencia), para que cada seção tenha link próprio e o botão voltar funcione.
  const tab: Tab = (['recomendacoes', 'comparar', 'eficiencia', 'dependencia', 'planejador', 'ia'] as const).find((t) => t === arg) ?? 'recomendacoes'
  const setTab = (t: Tab) => go(`#inteligencia/${t}`)
  const recs = recommendationsOf(db, tid)
  return (
    <div className="grid gap-5">
      <Tabs label="Seções de inteligência" value={tab} onChange={setTab} options={[{ id: 'recomendacoes', label: 'Recomendações', count: recs.length }, { id: 'comparar', label: 'Comparar jogadores' }, { id: 'eficiencia', label: 'Eficiência' }, { id: 'dependencia', label: 'Dependência' }, { id: 'planejador', label: 'Planejador do onze' }, { id: 'ia', label: 'Analista IA' }]} />
      {tab === 'recomendacoes' && (recs.length === 0 ? <Empty title="Nenhuma recomendação por enquanto">As recomendações saem de regras sobre os dados registrados: dependência de artilheiro, lesões repetidas, queda de produção, setor curto, contratação pouco usada. Sem número que sustente, a plataforma não recomenda.</Empty> : (
        <ul className="m-0 grid list-none gap-4 p-0 lg:grid-cols-2">
          {recs.map((r) => (
            <li key={r.titulo} className="card card-pad">
              <span className={`chip ${TOM[r.tom]}`}>{r.tom}</span>
              <h2 className="mt-2.5 text-[1.15rem]">{r.titulo}</h2>
              <dl className="m-0 mt-3 grid gap-2.5 text-[0.93rem]">
                <div><dt className="narrow text-[0.8rem] font-semibold text-muted">O que os dados mostram</dt><dd className="m-0">{r.evidencia}</dd></div>
                <div><dt className="narrow text-[0.8rem] font-semibold text-muted">O que fazer</dt><dd className="m-0">{r.acao}</dd></div>
              </dl>
              <p className="mt-3 text-[0.8rem] text-faint">Tabelas de origem: {r.tabelas.join(', ')}</p>
            </li>
          ))}
        </ul>
      ))}
      {tab === 'comparar' && <Compare {...props} />}
      {tab === 'eficiencia' && <Efficiency {...props} />}
      {tab === 'dependencia' && <Dependence {...props} />}
      {tab === 'planejador' && <Planner {...props} />}
      {tab === 'ia' && <Analyst {...props} />}
    </div>
  )
}
