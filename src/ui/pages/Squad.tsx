import { useMemo, useState } from 'react'
import { byId, rows } from '../../domain/model'
import { MIN_JOGOS_TENDENCIA, evolution, hasScore, playerProfile, previousSeason, ranking, seasonLabel, squadOf, type PlayerLine, type RankKey } from '../../domain/analytics'
import { depthOf } from '../../domain/insights'
import type { PageProps } from '../App'
import { Card, DataTable, Empty, Missing, Money, Note, PlayerLink, Pos, Res, Stat, Tabs, V, nf, type Col } from '../components/ui'
import { BarList, Dumbbell, LineChart, SERIES } from '../components/charts'
import { useRecordForm } from '../components/RecordForm'

type Tab = 'elenco' | 'rankings' | 'evolucao' | 'lesoes'
const TREND = { 'evolução': ['chip-win', '▲ evolução'], 'regressão': ['chip-loss', '▼ regressão'], 'estável': ['', '= estável'], 'sem base': ['', 'sem base'] } as const

function Profile({ db, jid, tid }: { db: PageProps['db']; jid: string; tid: string }) {
  const form = useRecordForm()
  const p = playerProfile(db, jid)
  if (!p) return <Empty title="Jogador não encontrado" action={<a className="btn" href="#elenco">Voltar ao elenco</a>}>Não há jogador com o ID "{jid}" nesta carreira.</Empty>
  const comps = byId(db, 'competicoes')
  const seasons = p.temporadas
  const ovr = seasons.filter((s) => (s.elenco?.overall_base ?? s.elenco?.overall_exibido) != null)
  const goals = p.eventos.filter((e) => e.tipo === 'Gol').reduce((n, e) => n + (e.quantidade ?? 1), 0)
  const current = seasons.find((s) => s.temporada.temporada_id === tid)?.elenco
  return (
    <div className="grid gap-5">
      <div><a className="link text-[0.9rem]" href="#elenco">← Voltar ao elenco</a></div>
      <section className="card card-pad" style={{ background: 'linear-gradient(120deg, color-mix(in oklab, var(--club) 22%, transparent), transparent 55%), var(--surface)' }}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><Pos p={p.jogador.posicao_principal} />{p.jogador.posicoes_secundarias && <span className="text-[0.86rem] text-muted">também {p.jogador.posicoes_secundarias}</span>}</div>
            <h2 className="mt-2 text-[clamp(1.6rem,1.2rem+2vw,2.4rem)] font-extrabold">{p.jogador.nome}</h2>
            <p className="mt-1 text-muted">{[p.jogador.nacionalidade, seasons.length ? `${seasons.length} ${seasons.length === 1 ? 'temporada' : 'temporadas'} no clube` : 'sem temporada registrada'].filter(Boolean).join(' · ')}</p>
            {p.jogador.observacao && <p className="mt-2 max-w-[62ch] text-[0.9rem] text-muted">{p.jogador.observacao}</p>}
          </div>
          <div className="flex gap-2"><button className="btn btn-sm" onClick={() => form.open({ table: 'jogadores', row: p.jogador as never })}>Editar cadastro</button>{current && <button className="btn btn-sm" onClick={() => form.open({ table: 'elenco', row: current as never })}>Editar {seasonLabel(tid)}</button>}</div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Jogos na carreira"><V v={p.totais.jogos} /></Stat>
          <Stat label="Gols" accent><V v={p.totais.gols} /></Stat>
          <Stat label="Assistências"><V v={p.totais.assistencias} /></Stat>
          <Stat label="Gols + assist. por jogo">{p.totais.jogos && p.totais.gols != null ? nf((p.totais.gols + (p.totais.assistencias ?? 0)) / p.totais.jogos, 2) : <Missing />}</Stat>
          <Stat label="Nota média" sub={p.notas.length ? `em ${p.notas.length} ${p.notas.length === 1 ? 'partida' : 'partidas'} com nota` : 'nenhuma nota registrada'}><V v={p.notaMedia} digits={2} /></Stat>
          <Stat label="Overall" sub={current?.potencial != null ? `potencial ${current.potencial}` : 'potencial sem registro'}><V v={current?.overall_base ?? current?.overall_exibido} why="Overall não registrado nesta temporada" /></Stat>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card title="Temporada a temporada" pad={false}>
          {seasons.length === 0 ? <p className="p-5 text-muted">Sem registro de elenco para este jogador.</p> : (
            <div className="overflow-x-auto px-1 pb-2">
              <table className="tbl">
                <caption className="sr-only">Números do jogador por temporada</caption>
                <thead><tr><th scope="col">Temporada</th><th scope="col" className="num">Idade</th><th scope="col" className="num">Overall</th><th scope="col" className="num">Pot.</th><th scope="col" className="num">J</th><th scope="col" className="num">G</th><th scope="col" className="num">A</th><th scope="col" className="num" title="Gols + assistências por jogo">G+A/J</th><th scope="col" className="num" title="Jogos sem sofrer gols">SSG</th><th scope="col">Situação</th></tr></thead>
                <tbody>
                  {seasons.map((s) => (
                    <tr key={s.temporada.temporada_id}>
                      <th scope="row">{seasonLabel(s.temporada.temporada_id)}</th>
                      <td className="num"><V v={s.elenco?.idade} /></td><td className="num font-bold"><V v={s.elenco?.overall_base ?? s.elenco?.overall_exibido} /></td><td className="num"><V v={s.elenco?.potencial} /></td>
                      <td className="num"><V v={s.elenco?.jogos} /></td><td className="num font-bold"><V v={s.elenco?.gols} /></td><td className="num"><V v={s.elenco?.assistencias} /></td><td className="num"><V v={s.gaPorJogo} digits={2} /></td><td className="num"><V v={s.elenco?.sem_sofrer_gols} /></td>
                      <td className="text-[0.86rem] text-muted">{s.elenco?.situacao ?? s.elenco?.recorte ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {seasons.some((s) => s.estat.length > 0) && (
            <div className="border-t border-line px-1 pb-2 pt-3">
              <h3 className="px-4 pb-1">Por competição</h3>
              <table className="tbl">
                <caption className="sr-only">Números por competição</caption>
                <thead><tr><th scope="col">Temporada</th><th scope="col">Competição</th><th scope="col" className="num">J</th><th scope="col" className="num">G</th><th scope="col" className="num">A</th><th scope="col" className="num">SSG</th><th scope="col" className="num">Nota</th></tr></thead>
                <tbody>{seasons.flatMap((s) => s.estat.map((e) => <tr key={e.estat_id}><td>{seasonLabel(s.temporada.temporada_id)}</td><th scope="row">{e.competicao?.nome ?? e.competicao_id}</th><td className="num"><V v={e.jogos} /></td><td className="num"><V v={e.gols} /></td><td className="num"><V v={e.assistencias} /></td><td className="num"><V v={e.sem_sofrer_gols} /></td><td className="num"><V v={e.nota_media} digits={2} /></td></tr>))}</tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="self-start" title="Evolução do overall" hint="Overall registrado ao fim de cada temporada.">
          {ovr.length >= 2
            ? <LineChart caption={`Overall de ${p.jogador.nome} por temporada`} xLabel="Temporada" yLabel="de overall" xFormat={(x) => seasonLabel(ovr[x]?.temporada.temporada_id ?? '')}
                series={[{ name: 'Overall', color: SERIES.main, points: ovr.map((s, i) => ({ x: i, y: s.elenco!.overall_base ?? s.elenco!.overall_exibido })) }, ...(ovr.some((s) => s.elenco?.potencial != null) ? [{ name: 'Potencial', color: SERIES.other, dashed: true, points: ovr.map((s, i) => ({ x: i, y: s.elenco!.potencial })) }] : [])]} />
            : <p className="text-muted">{ovr.length === 1 ? `Só há overall registrado em ${seasonLabel(ovr[0].temporada.temporada_id)} (${ovr[0].elenco!.overall_base ?? ovr[0].elenco!.overall_exibido}). Com duas temporadas a linha aparece.` : 'O overall deste jogador não foi registrado em nenhuma temporada.'}</p>}
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Partidas com registro" hint={`${goals} ${goals === 1 ? 'gol' : 'gols'} com autoria e ${p.notas.length} ${p.notas.length === 1 ? 'nota' : 'notas'} no registro de partidas. É uma amostra, não o total da temporada.`} pad={false}>
          {p.eventos.length + p.notas.length === 0 ? <p className="p-5 text-muted">Nenhum lance ou nota deste jogador no registro de partidas.</p> : (() => {
            const map = new Map<string, { partida: (typeof p.notas)[number]['partida']; nota?: number; lances: string[] }>()
            for (const n of p.notas) map.set(n.partida_id, { partida: n.partida, nota: n.nota, lances: [] })
            for (const e of p.eventos) { const cur = map.get(e.partida_id) ?? { partida: e.partida, lances: [] }; cur.lances.push(`${e.tipo}${(e.quantidade ?? 1) > 1 ? ` ×${e.quantidade}` : ''}${e.minuto != null ? ` ${e.minuto}'` : ''}`); map.set(e.partida_id, cur) }
            const list = [...map.values()]
            return <div className="px-1 pb-2"><DataTable caption="Partidas com lance ou nota do jogador" rows={list} rowKey={(r) => r.partida.partida_id} limit={10}
              cols={[
                { key: 'jogo', label: 'Partida', sort: (r) => r.partida.partida_id, render: (r) => <a className="link" href={`#partidas/${encodeURIComponent(r.partida.partida_id)}`}>{r.partida.adversario}</a> },
                { key: 'comp', label: 'Competição', sort: (r) => r.partida.competicao_id, render: (r) => <span className="text-muted">{comps.get(r.partida.competicao_id)?.nome ?? r.partida.competicao_id} · {seasonLabel(r.partida.temporada_id)}</span> },
                { key: 'placar', label: 'Placar', render: (r) => <span className="flex items-center gap-2 whitespace-nowrap"><Res r={r.partida.resultado} />{hasScore(r.partida) ? `${r.partida.gols_pro}–${r.partida.gols_contra}` : <Missing why="Placar não recuperado" />}</span> },
                { key: 'lances', label: 'Lances', render: (r) => r.lances.join(', ') || <span className="text-faint">só nota</span> },
                { key: 'nota', label: 'Nota', num: true, sort: (r) => r.nota, render: (r) => <V v={r.nota} digits={1} why="Sem nota nesta partida" /> },
              ] satisfies Col<(typeof list)[number]>[]} /></div>
          })()}
        </Card>
        <div className="grid content-start gap-5">
          <Card title="Histórico de lesões" actions={<button className="btn btn-sm" onClick={() => form.open({ table: 'lesoes', defaults: { jogador_id: jid, temporada_id: tid } })}>Registrar lesão</button>}>
            {p.lesoes.length === 0 ? <p className="text-muted">Nenhuma lesão registrada.</p> : (
              <ul className="m-0 grid list-none gap-2 p-0">
                {p.lesoes.map((l) => <li key={l.lesao_id} className="flex flex-wrap items-baseline justify-between gap-x-3"><span><b>{l.tipo_lesao ?? 'Lesão sem tipo registrado'}</b> <span className="text-muted">· {seasonLabel(l.temporada_id)}{l.adversario ? ` · contra ${l.adversario}` : ''}{l.minuto != null ? ` · ${l.minuto}'` : ''}</span></span><span className="tnum text-muted">{l.dias_previstos != null ? `${l.dias_previstos} dias previstos` : 'tempo fora sem registro'}</span></li>)}
              </ul>
            )}
          </Card>
          <Card title="Mercado e prêmios">
            {p.transferencias.length === 0 && p.premios.length === 0 ? <p className="text-muted">Sem transferência nem prêmio registrado.</p> : (
              <ul className="m-0 grid list-none gap-2 p-0">
                {p.transferencias.map((t) => <li key={t.transferencia_id}><b>{t.tipo}</b> <span className="text-muted">· {seasonLabel(t.temporada_acordo)} · {t.origem ?? '?'} → {t.destino ?? '?'} ·</span> <Money v={t.taxa_eur} why={t.contrapartida ?? 'Taxa não registrada'} />{t.contrapartida && <span className="block text-[0.86rem] text-muted">{t.contrapartida}</span>}</li>)}
                {p.premios.map((x) => <li key={x.premio_id} className="flex flex-wrap items-baseline gap-x-2"><span>{x.premio} <span className="text-muted">· {seasonLabel(x.temporada_id)}</span></span><span className="chip">{x.natureza ?? 'natureza não informada'}</span></li>)}
              </ul>
            )}
          </Card>
        </div>
      </div>
      {form.node}
    </div>
  )
}

const SETORES = ['Todos', 'Goleiro', 'Defesa', 'Meio-campo', 'Ataque'] as const
const setorOf = (pos: string | null) => { const p = (pos ?? '').toUpperCase(); return ['GL', 'GOL', 'GK'].includes(p) ? 'Goleiro' : ['ZAG', 'LD', 'LE', 'ADD', 'ADE'].includes(p) ? 'Defesa' : ['VOL', 'MC', 'MEI', 'MD', 'ME'].includes(p) ? 'Meio-campo' : ['ATA', 'PD', 'PE', 'SA'].includes(p) ? 'Ataque' : 'Sem posição' }

export function Squad({ db, tid, arg }: PageProps) {
  const [tab, setTab] = useState<Tab>('elenco')
  const [setor, setSetor] = useState<(typeof SETORES)[number]>('Todos')
  const [q, setQ] = useState('')
  const form = useRecordForm()
  const squad = useMemo(() => squadOf(db, tid), [db, tid])
  const prev = previousSeason(db, tid)
  if (arg) return <Profile db={db} jid={arg} tid={tid} />

  const shown = squad.filter((l) => (setor === 'Todos' || setorOf(l.jogador.posicao_principal) === setor) && (!q.trim() || l.jogador.nome.toLowerCase().includes(q.trim().toLowerCase())))
  const withOvr = squad.filter((l) => l.elenco.overall_base != null || l.elenco.overall_exibido != null).length
  const cols: Col<PlayerLine>[] = [
    { key: 'nome', label: 'Jogador', sort: (l) => l.jogador.nome, render: (l) => <><PlayerLink id={l.jogador.jogador_id}>{l.jogador.nome}</PlayerLink>{l.emprestado && <span className="chip ml-2">emprestado</span>}</> },
    { key: 'pos', label: 'Pos.', sort: (l) => l.jogador.posicao_principal, render: (l) => <Pos p={l.jogador.posicao_principal} /> },
    { key: 'idade', label: 'Idade', num: true, sort: (l) => l.elenco.idade, render: (l) => <V v={l.elenco.idade} why="Idade não registrada" /> },
    { key: 'ovr', label: 'Overall', num: true, sort: (l) => l.elenco.overall_base ?? l.elenco.overall_exibido, render: (l) => <b><V v={l.elenco.overall_base ?? l.elenco.overall_exibido} why="Overall não registrado" /></b> },
    { key: 'pot', label: 'Pot.', num: true, title: 'Potencial', sort: (l) => l.elenco.potencial, render: (l) => <V v={l.elenco.potencial} why="Potencial não registrado" /> },
    { key: 'j', label: 'J', num: true, title: 'Jogos', sort: (l) => l.elenco.jogos, render: (l) => <V v={l.elenco.jogos} /> },
    { key: 'g', label: 'G', num: true, title: 'Gols', sort: (l) => l.elenco.gols, render: (l) => <b><V v={l.elenco.gols} /></b> },
    { key: 'a', label: 'A', num: true, title: 'Assistências', sort: (l) => l.elenco.assistencias, render: (l) => <V v={l.elenco.assistencias} /> },
    { key: 'gaj', label: 'G+A/J', num: true, title: 'Gols + assistências por jogo', sort: (l) => l.gaPorJogo, render: (l) => <V v={l.gaPorJogo} digits={2} /> },
    { key: 'nota', label: 'Nota', num: true, title: 'Média das notas registradas em partidas', sort: (l) => l.notaMedia, render: (l) => l.notaMedia == null ? <Missing why="Nenhuma nota registrada" /> : <span title={`${l.notas} ${l.notas === 1 ? 'partida' : 'partidas'} com nota`}>{nf(l.notaMedia, 2)}<span className="ml-1 text-[0.78rem] text-faint">({l.notas})</span></span> },
    { key: 'ssg', label: 'SSG', num: true, title: 'Jogos sem sofrer gols', sort: (l) => l.elenco.sem_sofrer_gols, render: (l) => <V v={l.elenco.sem_sofrer_gols} why="Não registrado ou não se aplica" /> },
    { key: 'ed', label: '', render: (l) => <button className="btn btn-ghost btn-sm" aria-label={`Editar ${l.jogador.nome}`} onClick={() => form.open({ table: 'elenco', row: l.elenco as never })}>Editar</button> },
  ]

  const rank = (key: RankKey, title: string, hint: string, opts: { minJogos?: number; minNotas?: number } = {}, digits = 0) => {
    const list = ranking(squad, key, opts).filter((l) => (key === 'jogos' || key === 'notaMedia' || key === 'gaPorJogo' ? true : ((key === 'ga' ? l.ga : (l.elenco[key as 'gols'] as number | null)) ?? 0) > 0)).slice(0, 8)
    const value = (l: PlayerLine) => (key === 'ga' ? l.ga : key === 'gaPorJogo' ? l.gaPorJogo : key === 'notaMedia' ? l.notaMedia : l.elenco[key as 'gols'])!
    return (
      <Card title={title} hint={hint}>
        <BarList caption={title} items={list.map((l) => ({ key: l.jogador.jogador_id, label: <PlayerLink id={l.jogador.jogador_id}>{l.jogador.nome}</PlayerLink>, value: value(l), display: nf(value(l), digits), note: key === 'notaMedia' ? `${l.notas} notas` : key === 'gaPorJogo' ? `${l.elenco.jogos} jogos` : undefined }))} />
      </Card>
    )
  }
  const evo = prev ? evolution(db, prev.temporada_id, tid) : []
  const lesoes = rows(db, 'lesoes').filter((l) => l.temporada_id === tid)
  const porJogador = [...lesoes.reduce((m, l) => m.set(l.jogador_id, [...(m.get(l.jogador_id) ?? []), l]), new Map<string, typeof lesoes>())].sort((a, b) => b[1].length - a[1].length)
  const nome = (id: string) => byId(db, 'jogadores').get(id)?.nome ?? id

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs label="Seções do elenco" value={tab} onChange={setTab} options={[{ id: 'elenco', label: 'Elenco', count: squad.length }, { id: 'rankings', label: 'Rankings' }, { id: 'evolucao', label: 'Evolução' }, { id: 'lesoes', label: 'Lesões', count: lesoes.length }]} />
        <div className="flex gap-2"><button className="btn" onClick={() => form.open({ table: 'jogadores', title: 'Novo jogador (cadastro)' })}>Novo jogador</button><button className="btn btn-primary" onClick={() => form.open({ table: 'elenco', defaults: { temporada_id: tid }, title: `Incluir jogador em ${seasonLabel(tid)}` })}>Incluir no elenco</button></div>
      </div>

      {tab === 'elenco' && (squad.length === 0 ? <Empty title={`Elenco de ${seasonLabel(tid)} vazio`} action={<a className="btn btn-primary" href="#dados">Importar elenco</a>}>Cadastre o jogador e depois inclua-o no elenco da temporada, ou importe uma planilha na Central de dados. Na Inteligência, a IA também lê capturas de tela do jogo.</Empty> : (
        <>
          <Card pad={false} title={`Elenco de ${seasonLabel(tid)}`} hint="Clique no cabeçalho para ordenar. O traço indica dado que não foi registrado."
            actions={<><label className="sr-only" htmlFor="busca-jogador">Buscar jogador</label><input id="busca-jogador" className="input !w-44" placeholder="Buscar jogador" value={q} onChange={(e) => setQ(e.target.value)} /><label className="sr-only" htmlFor="setor">Setor</label><select id="setor" className="input !w-auto" value={setor} onChange={(e) => setSetor(e.target.value as typeof setor)}>{SETORES.map((s) => <option key={s}>{s}</option>)}</select></>}>
            <div className="px-1 pb-2"><DataTable caption={`Elenco de ${seasonLabel(tid)}`} rows={shown} cols={cols} rowKey={(l) => l.elenco.elenco_id} initial={{ key: 'j', dir: 'desc' }} empty="Nenhum jogador com esse filtro." /></div>
          </Card>
          {withOvr < squad.length && <Note>{withOvr === 0 ? 'Nenhum jogador' : `Só ${withOvr} de ${squad.length} jogadores`} {withOvr === 1 ? 'tem' : 'têm'} overall registrado em {seasonLabel(tid)}. O acervo não trouxe esse dado para os demais; dá para completar em "Editar" ou importando uma planilha com as colunas elenco_id e overall_base.</Note>}
          <Card title="Profundidade por setor" hint="Quantos jogadores têm cada setor como posição principal, contra o mínimo de referência.">
            <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-4">
              {depthOf(db, tid).map((g) => <li key={g.nome} className="rounded-xl border border-line p-3"><div className="flex items-baseline justify-between gap-2"><span className="font-semibold">{g.nome}</span><span className={`chip ${g.falta ? (g.jogadores.length ? 'chip-warn' : 'chip-loss') : 'chip-win'}`}>{g.jogadores.length} de {g.minimo}</span></div><p className="mt-1.5 text-[0.86rem] text-muted">{g.jogadores.map((l) => l.jogador.nome).join(', ') || 'ninguém com essa posição principal'}</p></li>)}
            </ul>
          </Card>
        </>
      ))}

      {tab === 'rankings' && (squad.length === 0 ? <Empty title="Sem elenco para ranquear" /> : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {rank('gols', 'Gols', 'Total da temporada.')}
          {rank('assistencias', 'Assistências', 'Total da temporada.')}
          {rank('ga', 'Gols + assistências', 'Participações diretas em gol.')}
          {rank('gaPorJogo', 'Gols + assistências por jogo', `Só quem tem ${MIN_JOGOS_TENDENCIA} jogos ou mais.`, { minJogos: MIN_JOGOS_TENDENCIA }, 2)}
          {rank('notaMedia', 'Nota média', 'Só quem tem 5 notas ou mais no registro de partidas.', { minNotas: 5 }, 2)}
          {rank('jogos', 'Jogos', 'Quem mais entrou em campo.')}
        </div>
      ))}

      {tab === 'evolucao' && (!prev ? <Empty title="Falta uma temporada anterior">A evolução compara cada jogador com ele mesmo na temporada anterior da carreira.</Empty> : (
        <>
          <Card title={`Gols + assistências por jogo: ${seasonLabel(prev.temporada_id)} → ${seasonLabel(tid)}`} hint={`A tendência só é dada a quem tem ${MIN_JOGOS_TENDENCIA} jogos ou mais nas duas temporadas; diferença menor que 0,10 conta como estável.`}>
            <Dumbbell caption="Gols mais assistências por jogo, antes e depois" names={[seasonLabel(prev.temporada_id), seasonLabel(tid)]}
              rows={evo.filter((e) => e.gaJAntes != null && e.gaJDepois != null).sort((a, b) => (b.dGaJ ?? 0) - (a.dGaJ ?? 0)).map((e) => ({ key: e.jogador.jogador_id, label: <PlayerLink id={e.jogador.jogador_id}>{e.jogador.nome}</PlayerLink>, a: e.gaJAntes, b: e.gaJDepois, note: <span className={`chip ${TREND[e.tendencia][0]}`}>{TREND[e.tendencia][1]}</span> }))} />
          </Card>
          <Card title="Números das duas temporadas" pad={false}>
            <div className="px-1 pb-2"><DataTable caption="Comparação individual entre temporadas" rows={evo} rowKey={(e) => e.jogador.jogador_id} limit={14}
              cols={[
                { key: 'n', label: 'Jogador', sort: (e) => e.jogador.nome, render: (e) => <PlayerLink id={e.jogador.jogador_id}>{e.jogador.nome}</PlayerLink> },
                { key: 'j', label: 'Jogos', num: true, sort: (e) => e.depois?.jogos, render: (e) => <><span className="text-muted"><V v={e.antes?.jogos} /></span> → <V v={e.depois?.jogos} /></> },
                { key: 'g', label: 'Gols', num: true, sort: (e) => e.depois?.gols, render: (e) => <><span className="text-muted"><V v={e.antes?.gols} /></span> → <b><V v={e.depois?.gols} /></b></> },
                { key: 'a', label: 'Assistências', num: true, sort: (e) => e.depois?.assistencias, render: (e) => <><span className="text-muted"><V v={e.antes?.assistencias} /></span> → <V v={e.depois?.assistencias} /></> },
                { key: 'o', label: 'Overall', num: true, sort: (e) => e.depois?.overall_base, render: (e) => <><span className="text-muted"><V v={e.antes?.overall_base} /></span> → <V v={e.depois?.overall_base} /></> },
                { key: 'd', label: 'Δ G+A/J', num: true, sort: (e) => e.dGaJ, render: (e) => e.dGaJ == null ? <Missing why="Falta número em uma das temporadas" /> : <span className="tnum font-bold" style={{ color: e.dGaJ > 0 ? 'var(--win)' : e.dGaJ < 0 ? '#ff8a84' : undefined }}>{e.dGaJ > 0 ? '+' : e.dGaJ < 0 ? '−' : ''}{nf(Math.abs(e.dGaJ), 2)}</span> },
                { key: 't', label: 'Tendência', sort: (e) => e.tendencia, render: (e) => <span className={`chip ${TREND[e.tendencia][0]}`}>{TREND[e.tendencia][1]}</span> },
              ]} initial={{ key: 'd', dir: 'desc' }} /></div>
          </Card>
        </>
      ))}

      {tab === 'lesoes' && (
        <Card title={`Lesões em ${seasonLabel(tid)}`} hint="No FC 27 uma lesão aumenta o risco de recaída: quem aparece várias vezes aqui pede rodízio." actions={<button className="btn btn-sm" onClick={() => form.open({ table: 'lesoes', defaults: { temporada_id: tid } })}>Registrar lesão</button>}>
          {lesoes.length === 0 ? <p className="text-muted">Nenhuma lesão registrada nesta temporada.</p> : (
            <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
              {porJogador.map(([jid, list]) => (
                <li key={jid} className="rounded-xl border border-line p-3.5">
                  <div className="flex items-baseline justify-between gap-2"><PlayerLink id={jid}>{nome(jid)}</PlayerLink><span className={`chip ${list.length >= 3 ? 'chip-loss' : list.length === 2 ? 'chip-warn' : ''}`}>{list.length} {list.length === 1 ? 'lesão' : 'lesões'}</span></div>
                  <ul className="m-0 mt-2 grid list-none gap-1 p-0 text-[0.88rem] text-muted">
                    {list.map((l) => <li key={l.lesao_id} className="flex flex-wrap justify-between gap-x-3"><span>{l.tipo_lesao ?? 'tipo não registrado'}{l.adversario ? ` · contra ${l.adversario}` : ''}</span><button className="link tnum" onClick={() => form.open({ table: 'lesoes', row: l as never })}>{l.dias_previstos != null ? `${l.dias_previstos} dias` : 'sem prazo'}</button></li>)}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {form.node}
    </div>
  )
}
