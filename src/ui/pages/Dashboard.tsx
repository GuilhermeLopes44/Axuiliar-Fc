import { useState } from 'react'
import { rows } from '../../domain/model'
import { campaignsOf, clubOf, hasScore, leagueCampaign, leagueProgress, managementTotals, matchesOf, previousSeason, ranking, seasonLabel, seasonTotals, squadOf, titlesOf, type Totals } from '../../domain/analytics'
import { recommendationsOf } from '../../domain/insights'
import type { PageProps } from '../App'
import { Card, Empty, Missing, Note, PlayerLink, Res, Stat, Tabs, V, nf, pct } from '../components/ui'
import { LineChart, SERIES, WDL } from '../components/charts'

const TOM = { risco: 'chip-loss', 'atenção': 'chip-warn', oportunidade: 'chip-win', dados: 'chip-info' } as const

function Delta({ a, b, digits = 0, lowerIsBetter, unit = '' }: { a: number | null | undefined; b: number | null | undefined; digits?: number; lowerIsBetter?: boolean; unit?: string }) {
  if (a == null || b == null) return <Missing why="Falta o número de uma das temporadas" />
  const d = b - a
  if (Math.abs(d) < 10 ** -digits / 2) return <span className="text-muted">= igual</span>
  const good = lowerIsBetter ? d < 0 : d > 0
  return <span className="tnum font-bold" style={{ color: good ? 'var(--win)' : '#ff8a84' }}><span aria-hidden="true">{d > 0 ? '▲' : '▼'}</span> {d > 0 ? '+' : '−'}{nf(Math.abs(d), digits)}{unit}<span className="sr-only">{good ? ' (melhorou)' : ' (piorou)'}</span></span>
}

export function Dashboard({ career, db, tid }: PageProps) {
  const [scope, setScope] = useState<'clube' | 'gestao'>('clube')
  const season = rows(db, 'temporadas').find((t) => t.temporada_id === tid)!
  const camps = campaignsOf(db, tid)
  const matches = matchesOf(db, tid)
  const squad = squadOf(db, tid)
  if (camps.length === 0 && matches.length === 0 && squad.length === 0) {
    return <Empty title={`Nada registrado em ${seasonLabel(tid)}`} action={<><a className="btn btn-primary" href="#dados">Importar dados</a><a className="btn" href="#partidas">Registrar uma partida</a></>}>O painel se monta sozinho a partir das campanhas, partidas e elenco. Importe um arquivo ou registre à mão: o que ficar em branco aparece como "sem registro", nunca como zero.</Empty>
  }
  const club = clubOf(db, tid)
  const liga = leagueCampaign(db, tid)
  const prev = previousSeason(db, tid)
  const gestao = managementTotals(season)
  const totals = seasonTotals(db, tid)
  const t: Totals = scope === 'gestao' ? gestao : totals
  const titles = titlesOf(db, tid)
  const progress = leagueProgress(db, tid), progressPrev = prev ? leagueProgress(db, prev.temporada_id) : []
  const prevLiga = prev ? leagueCampaign(db, prev.temporada_id) : undefined, prevTotals = prev ? seasonTotals(db, prev.temporada_id) : undefined
  const top = (key: 'gols' | 'assistencias' | 'jogos') => ranking(squad, key)[0]
  const g = top('gols'), a = top('assistencias'), j = top('jogos'), n = ranking(squad, 'notaMedia', { minNotas: 5 })[0]
  const premios = rows(db, 'premios').filter((p) => p.temporada_id === tid)
  const recs = recommendationsOf(db, tid).slice(0, 3)
  const semPlacar = matches.filter((m) => !hasScore(m)).length

  return (
    <div className="grid gap-5">
      <section className="card overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-end" style={{ background: 'linear-gradient(120deg, color-mix(in oklab, var(--club) 26%, transparent), transparent 62%)' }}>
          <div>
            <p className="text-muted">{club?.nome ?? 'Clube não informado'}{liga?.competicao ? ` na ${liga.competicao.nome}` : ''}</p>
            <div className="mt-2 flex flex-wrap items-end gap-x-5 gap-y-2">
              {liga?.posicao != null ? <span className="figure text-[clamp(3.2rem,2rem+6vw,5.5rem)]">{liga.posicao}<span className="text-[0.42em] text-muted">º</span></span> : <span className="pb-2 text-muted">{liga ? 'Posição na liga ainda sem registro' : 'Sem campanha de liga registrada'}</span>}
              <span className="pb-2">
                <span className="figure block text-[1.8rem] text-accent"><V v={liga?.pontos} why="Pontos da liga não registrados" /> <span className="text-[0.55em] font-semibold text-muted">pontos</span></span>
                <span className="block text-[0.9rem] text-muted">{liga?.aproveitamento != null ? `${pct(liga.aproveitamento)} de aproveitamento na liga` : 'aproveitamento da liga sem registro'}</span>
              </span>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {titles.map((c) => <span key={c.campanha_id} className="chip chip-accent"><svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1h6v3.5a3 3 0 01-6 0zM6 7.5v2M4 11h4" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>Campeão: {c.competicao?.nome ?? c.competicao_id}</span>)}
              {titles.length === 0 && camps.length > 0 && <span className="chip">Sem títulos registrados na temporada</span>}
              <span className="chip">{season.status === 'ativa' ? 'Temporada em andamento' : 'Temporada encerrada'}</span>
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-baseline justify-between gap-3"><h2 className="text-[0.95rem]">A temporada, jogo a jogo</h2><a className="link text-[0.84rem]" href="#partidas">Ver partidas</a></div>
            {matches.length === 0 ? <p className="text-muted">Nenhuma partida registrada.</p> : (
              <>
                <ol className="m-0 flex list-none flex-wrap gap-[3px] p-0" aria-label="Resultados na ordem do registro">
                  {matches.map((m) => <li key={m.partida_id}><a href={`#partidas/${encodeURIComponent(m.partida_id)}`} className="block rounded-[5px]" aria-label={`${m.adversario}, ${hasScore(m) ? `${m.gols_pro} a ${m.gols_contra}` : 'sem placar'}`}><Res r={m.resultado} title={`${m.adversario} · ${hasScore(m) ? `${m.gols_pro}–${m.gols_contra}` : 'sem placar'} · ${m.competicao_id}${m.rodada_fase ? ` · ${m.rodada_fase}` : ''}`} /></a></li>)}
                </ol>
                <p className="mt-2 text-[0.82rem] text-muted">{matches.length} partidas no registro{semPlacar ? `, ${semPlacar} sem placar` : ''}. Ordem do registro, não de calendário.</p>
              </>
            )}
          </div>
        </div>
      </section>

      <Card title="Indicadores da temporada" actions={gestao.jogos != null && <Tabs label="Recorte dos indicadores" value={scope} onChange={setScope} options={[{ id: 'clube', label: 'Clube na temporada' }, { id: 'gestao', label: 'Gestão do treinador' }]} />}
        hint={scope === 'gestao' ? `Números da passagem do treinador. Recorte declarado no acervo: ${gestao.recorte ?? 'não informado'}.` : totals.comTotais < totals.campanhas ? `Soma das ${totals.comTotais} campanhas com totais registrados, de ${totals.campanhas}. As outras não entram na conta.` : 'Soma de todas as campanhas da temporada.'}>
        {t.jogos == null ? <p className="text-muted">Nenhuma campanha com totais registrados.</p> : (
          <div className="grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-4 xl:grid-cols-7">
            <Stat label="Jogos"><V v={t.jogos} /></Stat>
            <Stat label="Vitórias" sub={t.taxaVitorias != null ? `${pct(t.taxaVitorias)} dos jogos` : undefined}><V v={t.vitorias} /></Stat>
            <Stat label="Empates"><V v={t.empates} /></Stat>
            <Stat label="Derrotas"><V v={t.derrotas} /></Stat>
            <Stat label="Aproveitamento" accent sub="pontos ganhos ÷ pontos disputados"><V v={t.aproveitamento} fmt={(x) => pct(x)} /></Stat>
            <Stat label="Gols pró e contra" sub={t.saldo != null ? `saldo ${t.saldo > 0 ? '+' : ''}${t.saldo}` : undefined}><V v={t.gols_pro} /><span className="text-muted">:</span><V v={t.gols_contra} /></Stat>
            <Stat label="Gols por jogo" sub={t.gols_contra != null && t.jogos ? `${nf(t.gols_contra / t.jogos, 2)} sofridos por jogo` : undefined}>{t.gols_pro != null && t.jogos ? nf(t.gols_pro / t.jogos, 2) : <Missing />}</Stat>
          </div>
        )}
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card title="Campanha por competição" hint="Vitórias, empates e derrotas de cada campanha e a que resultado ela chegou." pad={false}>
          {camps.length === 0 ? <p className="p-5 text-muted">Nenhuma campanha registrada.</p> : (
            <div className="overflow-x-auto px-1 pb-2">
              <table className="tbl">
                <caption className="sr-only">Campanhas da temporada</caption>
                <thead><tr><th scope="col">Competição</th><th scope="col">Resultado</th><th scope="col">V · E · D</th><th scope="col" className="num">Gols</th><th scope="col" className="num" title="Pontos ganhos ÷ pontos disputados">Aprov.</th></tr></thead>
                <tbody>
                  {camps.map((c) => (
                    <tr key={c.campanha_id}>
                      <th scope="row" className="!text-text"><a className="link" href={`#competicoes/${encodeURIComponent(c.competicao_id)}`}>{c.competicao?.nome ?? c.competicao_id}</a></th>
                      <td>{c.titulo === 1 ? <span className="chip chip-accent">{c.resultado ?? 'Campeão'}</span> : c.resultado ?? <Missing />}</td>
                      <td><WDL v={c.vitorias} e={c.empates} d={c.derrotas} /></td>
                      <td className="num">{c.gols_pro != null ? `${c.gols_pro}:${c.gols_contra ?? '?'}` : <Missing />}</td>
                      <td className="num font-bold"><V v={c.aproveitamento} fmt={(x) => pct(x)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Evolução na liga" hint={progress.length ? 'Pontos acumulados a cada boletim registrado.' : undefined}>
          {progress.length < 2 ? <p className="text-muted">São precisos pelo menos dois boletins da liga (rodada e pontos) para desenhar a evolução. {progress.length === 1 ? 'Há um registrado.' : 'Nenhum foi registrado.'}</p> : (
            <LineChart caption={`Pontos na liga por rodada em ${seasonLabel(tid)}`} xLabel="Rodada" yLabel="pts"
              series={[
                { name: seasonLabel(tid), color: SERIES.main, points: progress.map((p) => ({ x: p.rodada, y: p.pontos, note: p.posicao != null ? `${p.posicao}º lugar` : null })) },
                ...(progressPrev.length >= 2 ? [{ name: seasonLabel(prev!.temporada_id), color: SERIES.other, dashed: true, points: progressPrev.map((p) => ({ x: p.rodada, y: p.pontos, note: p.posicao != null ? `${p.posicao}º lugar` : null })) }] : []),
              ]} />
          )}
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title={prev ? `Comparação com ${seasonLabel(prev.temporada_id)}` : 'Comparação entre temporadas'} pad={false}>
          {!prev ? <p className="p-5 text-muted">Esta é a primeira temporada da carreira. A comparação aparece quando houver uma anterior.</p> : (
            <div className="overflow-x-auto px-1 pb-2">
              <table className="tbl">
                <caption className="sr-only">Indicadores das duas temporadas</caption>
                <thead><tr><th scope="col">Indicador</th><th scope="col" className="num">{seasonLabel(prev.temporada_id)}</th><th scope="col" className="num">{seasonLabel(tid)}</th><th scope="col" className="num">Diferença</th></tr></thead>
                <tbody>
                  {([
                    ['Posição na liga', prevLiga?.posicao, liga?.posicao, 0, true, 'º'], ['Pontos na liga', prevLiga?.pontos, liga?.pontos, 0, false, ''],
                    ['Gols pró na liga', prevLiga?.gols_pro, liga?.gols_pro, 0, false, ''], ['Gols contra na liga', prevLiga?.gols_contra, liga?.gols_contra, 0, true, ''],
                    ['Aproveitamento na liga (%)', prevLiga?.aproveitamento != null ? prevLiga.aproveitamento * 100 : null, liga?.aproveitamento != null ? liga.aproveitamento * 100 : null, 1, false, ' p.p.'],
                    ['Títulos', titlesOf(db, prev.temporada_id).length, titles.length, 0, false, ''],
                    ['Jogos com totais registrados', prevTotals?.jogos, totals.jogos, 0, false, ''],
                  ] as const).map(([label, x, y, digits, lower, unit]) => (
                    <tr key={label}><th scope="row" className="!text-text">{label}</th><td className="num"><V v={x} digits={digits} /></td><td className="num font-bold"><V v={y} digits={digits} /></td><td className="num">{label === 'Jogos com totais registrados' ? <span className="text-muted">não comparável</span> : <Delta a={x} b={y} digits={digits} lowerIsBetter={lower} unit={unit === 'º' ? '' : unit} />}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Destaques individuais" hint="Quem lidera cada número no elenco registrado da temporada.">
          {squad.length === 0 ? <p className="text-muted">Nenhum jogador registrado nesta temporada.</p> : (
            <dl className="m-0 grid gap-x-5 gap-y-4 sm:grid-cols-2">
              {([['Artilheiro', g, g?.elenco.gols, 'gols'], ['Mais assistências', a, a?.elenco.assistencias, 'assistências'], ['Mais jogos', j, j?.elenco.jogos, 'jogos'], ['Maior nota média', n, n?.notaMedia, n ? `em ${n.notas} jogos com nota` : '']] as const).map(([label, line, value, unit]) => (
                <div key={label}>
                  <dt className="narrow text-[0.82rem] font-semibold text-muted">{label}</dt>
                  <dd className="m-0 mt-1">{line && value != null && value > 0
                    ? <><PlayerLink id={line.jogador.jogador_id}>{line.jogador.nome}</PlayerLink><span className="ml-2 figure text-[1.15rem]">{label === 'Maior nota média' ? nf(value, 2) : value}</span> <span className="text-[0.84rem] text-muted">{unit}</span></>
                    : <span className="text-muted">{label === 'Maior nota média' ? 'ninguém com 5 ou mais notas registradas' : 'sem registro'}</span>}</dd>
                </div>
              ))}
            </dl>
          )}
          {premios.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <h3 className="mb-2">Prêmios e reconhecimentos</h3>
              <ul className="m-0 grid list-none gap-1.5 p-0 text-[0.92rem]">
                {premios.slice(0, 6).map((p) => { const who = squad.find((l) => l.jogador.jogador_id === p.jogador_id)?.jogador.nome; return <li key={p.premio_id} className="flex flex-wrap items-baseline gap-x-2"><span>{p.premio}{who ? <>: <b>{who}</b></> : ''}</span><span className="chip">{p.natureza ?? 'natureza não informada'}</span></li> })}
              </ul>
              {premios.length > 6 && <a className="link mt-2 inline-block text-[0.86rem]" href="#museu">Ver os {premios.length} no museu</a>}
            </div>
          )}
        </Card>
      </div>

      {recs.length > 0 && (
        <Card title="O que merece atenção" hint="As três leituras mais importantes da temporada, cada uma com o número que a sustenta." actions={<a className="btn btn-sm" href="#inteligencia">Ver todas</a>}>
          <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-3">
            {recs.map((r) => <li key={r.titulo} className="rounded-xl border border-line p-3.5"><span className={`chip ${TOM[r.tom]}`}>{r.tom}</span><h3 className="mt-2">{r.titulo}</h3><p className="mt-1.5 text-[0.88rem] text-muted">{r.evidencia}</p></li>)}
          </ul>
        </Card>
      )}
      {career.origem === 'teste' && <Note tone="warn">Esta carreira usa dados de teste: clube, jogadores e resultados são fictícios.</Note>}
    </div>
  )
}
