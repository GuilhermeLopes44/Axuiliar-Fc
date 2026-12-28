import { useMemo, useState } from 'react'
import { byId, rows, type Partida } from '../../domain/model'
import { campaignsOf, hasScore, matchDetail, matchesOf, seasonLabel } from '../../domain/analytics'
import { MANDO } from '../../domain/schema'
import type { PageProps } from '../App'
import { Card, Empty, Missing, Note, PlayerLink, Pos, Res, nf } from '../components/ui'
import { SERIES } from '../components/charts'
import { useRecordForm } from '../components/RecordForm'

const Quality = ({ p }: { p: Partida }) => p.qualidade_placar === 'Inferido' ? <span className="chip chip-warn" title="Placar deduzido de outros números do acervo, não lido de uma tela.">placar inferido</span> : p.qualidade_placar === 'Sem placar' ? <span className="chip" title="O placar desta partida não foi recuperado.">sem placar</span> : null

function Detail({ db, pid, tid }: { db: PageProps['db']; pid: string; tid: string }) {
  const form = useRecordForm()
  const d = matchDetail(db, pid)
  if (!d) return <Empty title="Partida não encontrada" action={<a className="btn" href="#partidas">Voltar às partidas</a>}>Não há partida com o ID "{pid}" nesta carreira.</Empty>
  const p = d.partida
  const club = byId(db, 'clubes').get(rows(db, 'temporadas').find((t) => t.temporada_id === p.temporada_id)?.clube_id ?? '')?.nome ?? 'Clube'
  const fonte = p.fonte_id ? byId(db, 'fontes').get(p.fonte_id) : undefined
  const defaults = { partida_id: pid, fonte_id: p.fonte_id }
  const semAutor = hasScore(p) ? p.gols_pro - d.golsComAutor : null
  const EventList = ({ list, side }: { list: typeof d.clube; side: 'clube' | 'adversario' }) => list.length === 0 ? <p className="text-muted">Nenhum lance registrado.</p> : (
    <ul className="m-0 grid list-none gap-1.5 p-0">
      {list.map((e) => (
        <li key={e.evento_id} className="flex items-baseline gap-2.5">
          <span className="w-9 flex-none text-right tnum text-muted">{e.minuto != null ? `${e.minuto}'` : <Missing why="Minuto não registrado" />}</span>
          <span className={`narrow rounded px-1.5 text-[0.76rem] font-bold ${e.tipo === 'Gol' ? 'bg-accent text-accent-ink' : 'border border-line-strong text-muted'}`} style={side === 'adversario' && e.tipo === 'Gol' ? { background: SERIES.other, color: '#0b0d10' } : undefined}>{e.tipo}{(e.quantidade ?? 1) > 1 ? ` ×${e.quantidade}` : ''}</span>
          <button className="link min-w-0 truncate text-left" onClick={() => form.open({ table: 'eventos', row: e as never })}>{e.jogador_id ? byId(db, 'jogadores').get(e.jogador_id)?.nome ?? e.atleta_nome : e.atleta_nome ?? 'autor não registrado'}</button>
        </li>
      ))}
    </ul>
  )
  return (
    <div className="grid gap-5">
      <div><a className="link text-[0.9rem]" href="#partidas">← Voltar às partidas</a></div>
      <section className="card card-pad" style={{ background: 'linear-gradient(120deg, color-mix(in oklab, var(--club) 22%, transparent), transparent 55%), var(--surface)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[0.9rem] text-muted">
          <span>{d.competicao?.nome ?? p.competicao_id} · {seasonLabel(p.temporada_id)}{p.rodada_fase ? ` · ${p.rodada_fase}` : ''}{p.data_save ? ` · ${p.data_save.split('-').reverse().join('/')}` : ''}</span>
          <span className="flex flex-wrap gap-1.5"><Quality p={p} /><span className="chip">{p.mando ?? 'mando não informado'}</span><button className="btn btn-sm" onClick={() => form.open({ table: 'partidas', row: p as never })}>Editar partida</button></span>
        </div>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-6">
          <div className="wide text-right text-[clamp(0.84rem,0.5rem+1.5vw,1.5rem)] font-extrabold [overflow-wrap:anywhere]">{club}</div>
          <div className="flex items-center gap-2 sm:gap-3"><span className="figure text-[clamp(2rem,1.2rem+4vw,4.2rem)]">{hasScore(p) ? p.gols_pro : '?'}</span><Res r={p.resultado} /><span className="figure text-[clamp(2rem,1.2rem+4vw,4.2rem)] text-muted">{hasScore(p) ? p.gols_contra : '?'}</span></div>
          <div className="wide text-[clamp(0.84rem,0.5rem+1.5vw,1.5rem)] font-extrabold text-muted [overflow-wrap:anywhere]">{p.adversario}</div>
        </div>
        {p.penaltis_pro != null && <p className="mt-2 text-center text-muted">Pênaltis: {p.penaltis_pro}–{p.penaltis_contra}</p>}
        {p.observacao && <p className="mx-auto mt-3 max-w-[64ch] text-center text-[0.9rem] text-muted">{p.observacao}</p>}
        <p className="mt-3 text-center text-[0.82rem] text-faint">Fonte: {fonte ? fonte.descricao : 'não informada'}</p>
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Lances da partida" hint={semAutor != null && semAutor > 0 ? `${semAutor} ${semAutor === 1 ? 'gol do clube não tem' : 'gols do clube não têm'} autor registrado.` : undefined} actions={<button className="btn btn-sm" onClick={() => form.open({ table: 'eventos', defaults: { ...defaults, lado: 'clube', tipo: 'Gol', quantidade: 1 } })}>Registrar lance</button>}>
          <div className="grid gap-5 sm:grid-cols-2">
            <div><h3 className="mb-2">{club}</h3><EventList list={d.clube} side="clube" /></div>
            <div><h3 className="mb-2 text-muted">{p.adversario}</h3><EventList list={d.adversario} side="adversario" /></div>
          </div>
        </Card>

        <Card title="Estatísticas da equipe" hint={d.metricas.some((m) => m.clube != null && m.adversario != null) ? `${club} à esquerda, ${p.adversario} à direita.` : undefined} actions={<button className="btn btn-sm" onClick={() => form.open({ table: 'metricas_partida', defaults: { ...defaults, lado: 'clube' } })}>Registrar métrica</button>}>
          {d.metricas.length === 0 ? <p className="text-muted">Posse, finalizações e outras métricas desta partida não foram registradas.</p> : (() => {
            const fmt = (v: number, unit: string | null) => `${nf(v, Number.isInteger(v) ? 0 : 1)}${unit === '%' ? '%' : ''}`
            const both = d.metricas.filter((m) => m.clube != null && m.adversario != null), single = d.metricas.filter((m) => m.clube == null || m.adversario == null)
            return (
              <>
                {both.length > 0 && (
                  <ul className="m-0 grid list-none gap-3.5 p-0">
                    {both.map((m) => { const a = m.clube!, b = m.adversario!, total = a + b; return (
                      <li key={m.metrica}>
                        <div className="flex items-baseline justify-between gap-3"><b className="tnum">{fmt(a, m.unidade)}</b><span className="text-[0.88rem] text-muted">{m.metrica}</span><b className="tnum text-muted">{fmt(b, m.unidade)}</b></div>
                        <div className="mt-1 flex h-[7px] gap-[2px]" role="img" aria-label={`${m.metrica}: ${club} ${fmt(a, m.unidade)}, ${p.adversario} ${fmt(b, m.unidade)}`}>{total > 0 ? <><span className="rounded-l" style={{ width: `${(a / total) * 100}%`, background: SERIES.main }} /><span className="flex-1 rounded-r" style={{ background: SERIES.other }} /></> : <span className="flex-1 rounded bg-[rgb(255_255_255/0.07)]" />}</div>
                      </li>) })}
                  </ul>
                )}
                {single.length > 0 && (
                  <>
                    {both.length > 0 && <h3 className="mb-2 mt-5">Registradas só para um lado</h3>}
                    <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-3.5 sm:grid-cols-3">
                      {single.map((m) => <div key={m.metrica}><dt className="narrow text-[0.82rem] font-semibold text-muted">{m.metrica}{m.clube == null ? ` (${p.adversario})` : ''}</dt><dd className="figure m-0 mt-1 text-[1.25rem]">{fmt((m.clube ?? m.adversario)!, m.unidade)}</dd></div>)}
                    </dl>
                    {both.length === 0 && <p className="mt-4 text-[0.84rem] text-muted">O acervo traz estes números só de {club}; os de {p.adversario} não foram registrados.</p>}
                  </>
                )}
              </>
            )
          })()}
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Escalação" hint={d.escalacao.length ? undefined : 'O acervo não traz quem começou jogando. Registre aqui titulares e reservas que entraram.'} actions={<button className="btn btn-sm" onClick={() => form.open({ table: 'escalacoes', defaults: { ...defaults, condicao: 'Titular' } })}>Incluir jogador</button>}>
          {d.escalacao.length === 0 ? (
            d.notas.length + d.clube.length === 0 ? <p className="text-muted">Nenhum jogador ligado a esta partida no registro.</p> : (
              <><p className="mb-2 text-[0.9rem] text-muted">Jogadores que aparecem nesta partida por nota ou lance (não é a escalação completa):</p>
                <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">{[...new Map([...d.notas.map((n) => [n.jogador_id, n.jogador?.nome ?? n.jogador_id] as const), ...d.clube.filter((e) => e.jogador_id).map((e) => [e.jogador_id!, byId(db, 'jogadores').get(e.jogador_id!)?.nome ?? e.jogador_id!] as const)])].map(([id, nome]) => <li key={id} className="chip"><a href={`#elenco/${encodeURIComponent(id)}`}>{nome}</a></li>)}</ul></>
            )
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {(['Titular', 'Entrou no jogo', 'Banco'] as const).map((cond) => { const list = d.escalacao.filter((x) => (x.condicao ?? 'Titular') === cond); return list.length === 0 ? null : (
                <div key={cond}><h3 className="mb-2">{cond === 'Titular' ? 'Titulares' : cond} ({list.length})</h3>
                  <ul className="m-0 grid list-none gap-1.5 p-0">{list.map((x) => <li key={x.escalacao_id} className="flex items-center gap-2"><Pos p={x.posicao} /><PlayerLink id={x.jogador_id}>{x.jogador?.nome ?? x.jogador_id}</PlayerLink>{x.minutos != null && <span className="tnum text-[0.84rem] text-muted">{x.minutos}'</span>}<button className="btn btn-ghost btn-sm ml-auto" aria-label={`Editar ${x.jogador?.nome ?? x.jogador_id} na escalação`} onClick={() => form.open({ table: 'escalacoes', row: x as never })}>Editar</button></li>)}</ul>
                </div>) })}
            </div>
          )}
        </Card>
        <Card title="Notas individuais" hint={d.notas.length ? 'Notas de 0 a 10 dadas pelo jogo. Verde a partir de 8,0; amarelo abaixo de 6,0.' : undefined} actions={<button className="btn btn-sm" onClick={() => form.open({ table: 'notas', defaults })}>Registrar nota</button>}>
          {d.notas.length === 0 ? <p className="text-muted">Nenhuma nota registrada nesta partida.</p> : (
            <ol className="m-0 grid list-none gap-2 p-0">
              {d.notas.map((n) => (
                <li key={n.nota_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
                  <span className="min-w-0 truncate"><PlayerLink id={n.jogador_id}>{n.jogador?.nome ?? n.jogador_id}</PlayerLink>{(n.gols || n.assistencias) ? <span className="ml-2 text-[0.84rem] text-muted">{[n.gols ? `${n.gols} G` : '', n.assistencias ? `${n.assistencias} A` : ''].filter(Boolean).join(' · ')}</span> : null}</span>
                  <button className="link tnum font-bold" onClick={() => form.open({ table: 'notas', row: n as never })} aria-label={`Nota ${nf(n.nota, 1)}, editar`}>{nf(n.nota, 1)}</button>
                  <span className="bar-track col-span-2 h-[6px]"><span className="bar-fill block" style={{ width: `${Math.min(n.nota * 10, 100)}%`, background: n.nota >= 8 ? 'var(--win)' : n.nota >= 6 ? SERIES.other : 'var(--warn)' }} /></span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
      {tid !== p.temporada_id && <Note>Esta partida é de {seasonLabel(p.temporada_id)}, diferente da temporada selecionada no topo.</Note>}
      {form.node}
    </div>
  )
}

export function Matches({ db, tid, arg }: PageProps) {
  const form = useRecordForm()
  const [cid, setCid] = useState('')
  const [res, setRes] = useState('')
  const [mando, setMando] = useState('')
  const [q, setQ] = useState('')
  const all = useMemo(() => matchesOf(db, tid), [db, tid])
  const comps = byId(db, 'competicoes')
  const withEvents = useMemo(() => new Set(rows(db, 'eventos').map((e) => e.partida_id)), [db])
  const withNotes = useMemo(() => new Set(rows(db, 'notas').map((e) => e.partida_id)), [db])
  if (arg) return <Detail db={db} pid={arg} tid={tid} />
  const list = all.filter((p) => (!cid || p.competicao_id === cid) && (!res || (res === '?' ? p.resultado == null : p.resultado === res)) && (!mando || p.mando === mando) && (!q.trim() || p.adversario.toLowerCase().includes(q.trim().toLowerCase())))
  const groups = [...list.reduce((m, p) => m.set(p.competicao_id, [...(m.get(p.competicao_id) ?? []), p]), new Map<string, Partida[]>())]
  const scored = list.filter(hasScore)
  const dated = all.filter((p) => p.data_save).length
  const newMatch = () => form.open({ table: 'partidas', defaults: { temporada_id: tid, competicao_id: cid || campaignsOf(db, tid)[0]?.competicao_id || db.competicoes[0]?.competicao_id || null, qualidade_placar: 'Registrado', mando: 'Casa' } })

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <label className="grid gap-1 text-[0.82rem] font-semibold">Competição<select className="input sm:!w-52" value={cid} onChange={(e) => setCid(e.target.value)}><option value="">Todas</option>{[...new Set(all.map((p) => p.competicao_id))].map((id) => <option key={id} value={id}>{comps.get(id)?.nome ?? id}</option>)}</select></label>
          <label className="grid gap-1 text-[0.82rem] font-semibold">Resultado<select className="input sm:!w-40" value={res} onChange={(e) => setRes(e.target.value)}><option value="">Todos</option><option value="V">Vitórias</option><option value="E">Empates</option><option value="D">Derrotas</option><option value="?">Sem resultado</option></select></label>
          <label className="grid gap-1 text-[0.82rem] font-semibold">Mando<select className="input sm:!w-36" value={mando} onChange={(e) => setMando(e.target.value)}><option value="">Todos</option>{MANDO.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label className="grid gap-1 text-[0.82rem] font-semibold">Adversário<input className="input sm:!w-44" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        </div>
        <button className="btn btn-primary" onClick={newMatch}>Registrar partida</button>
      </div>

      {all.length === 0 ? <Empty title={`Nenhuma partida em ${seasonLabel(tid)}`} action={<button className="btn btn-primary" onClick={newMatch}>Registrar partida</button>}>Registre placar, mando e fase. Depois, dentro da partida, entram os lances, as notas, a escalação e as estatísticas.</Empty> : (
        <>
          <p className="text-muted" aria-live="polite">{list.length} {list.length === 1 ? 'partida' : 'partidas'}{list.length !== all.length ? ` de ${all.length}` : ''}: {scored.filter((p) => p.resultado === 'V').length} V, {scored.filter((p) => p.resultado === 'E').length} E, {scored.filter((p) => p.resultado === 'D').length} D, {scored.reduce((n, p) => n + p.gols_pro, 0)} gols pró e {scored.reduce((n, p) => n + p.gols_contra, 0)} contra nas {scored.length} com placar. {dated === 0 ? 'O acervo não traz as datas, então a ordem é a do registro.' : `${dated} de ${all.length} têm data.`}</p>
          {groups.length === 0 && <Empty title="Nenhuma partida com esses filtros" />}
          {groups.map(([id, ms]) => (
            <Card key={id} title={comps.get(id)?.nome ?? id} hint={`${ms.length} ${ms.length === 1 ? 'partida' : 'partidas'}`} pad={false}>
              <div className="overflow-x-auto px-1 pb-2">
                <table className="tbl">
                  <caption className="sr-only">Partidas de {comps.get(id)?.nome ?? id}</caption>
                  <thead><tr><th scope="col">Placar</th><th scope="col">Adversário</th><th scope="col">Fase ou rodada</th><th scope="col">Mando</th><th scope="col">Data</th><th scope="col">Registro</th></tr></thead>
                  <tbody>
                    {ms.map((p) => (
                      <tr key={p.partida_id}>
                        <td><span className="flex items-center gap-2 whitespace-nowrap"><Res r={p.resultado} /><span className="tnum font-bold">{hasScore(p) ? `${p.gols_pro}–${p.gols_contra}` : <Missing why="Placar não recuperado" />}</span>{p.penaltis_pro != null && <span className="text-[0.82rem] text-muted">({p.penaltis_pro}–{p.penaltis_contra} pên.)</span>}</span></td>
                        <th scope="row"><a className="link" href={`#partidas/${encodeURIComponent(p.partida_id)}`}>{p.adversario}</a></th>
                        <td className="whitespace-nowrap text-muted">{p.rodada_fase ?? <Missing why="Fase não registrada" />}</td>
                        <td className="text-muted">{p.mando ?? <Missing why="Mando não registrado" />}</td>
                        <td className="whitespace-nowrap tnum text-muted">{p.data_save ? p.data_save.split('-').reverse().join('/') : <Missing why="Data não registrada" />}</td>
                        <td><span className="flex flex-wrap gap-1"><Quality p={p} />{withEvents.has(p.partida_id) && <span className="chip">lances</span>}{withNotes.has(p.partida_id) && <span className="chip">notas</span>}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </>
      )}
      {form.node}
    </div>
  )
}
