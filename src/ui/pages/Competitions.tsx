import { useState } from 'react'
import { rows } from '../../domain/model'
import { campaignsOf, clubOf, hasScore, leaderboardsOf, matchesOf, seasonLabel, seasonsOf, standingsOf, tiesOf, titlesOf } from '../../domain/analytics'
import { coverage } from '../../domain/audit'
import type { PageProps } from '../App'
import { go } from '../hooks'
import { Card, Empty, Missing, Note, Res, Stat, Tabs, V, pct } from '../components/ui'
import { WDL } from '../components/charts'
import { useRecordForm } from '../components/RecordForm'

const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export function Competitions({ db, tid, arg }: PageProps) {
  const form = useRecordForm()
  const camps = campaignsOf(db, tid)
  const [view, setView] = useState<'temporada' | 'historia'>('temporada')
  const cid = camps.find((c) => c.competicao_id === arg)?.competicao_id ?? camps[0]?.competicao_id
  const camp = camps.find((c) => c.competicao_id === cid)
  const club = clubOf(db, tid)
  const table = cid ? standingsOf(db, tid, cid) : []
  const ties = tiesOf(db, tid).filter((t) => t.competicao_id === cid)
  const boards = leaderboardsOf(db, tid).filter((b) => b.competicao_id === cid)
  const matches = cid ? matchesOf(db, tid, cid) : []
  const cov = coverage(db).find((c) => c.temporada_id === tid && c.competicao_id === cid)
  const all = seasonsOf(db).flatMap((t) => campaignsOf(db, t.temporada_id))
  const byComp = [...all.reduce((m, c) => m.set(c.competicao_id, [...(m.get(c.competicao_id) ?? []), c]), new Map<string, typeof all>())]

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs label="Visão" value={view} onChange={setView} options={[{ id: 'temporada', label: `Campanhas de ${seasonLabel(tid)}` }, { id: 'historia', label: 'Histórico de títulos' }]} />
        <div className="flex gap-2"><button className="btn" onClick={() => form.open({ table: 'competicoes' })}>Nova competição</button><button className="btn btn-primary" onClick={() => form.open({ table: 'campanhas', defaults: { temporada_id: tid, recorte: 'Clube inteiro', titulo: 0 } })}>Registrar campanha</button></div>
      </div>

      {view === 'historia' && (
        <>
          <Card title="Títulos da carreira" hint="Campanhas marcadas como título no acervo, em todas as temporadas.">
            {titlesOf(db).length === 0 ? <p className="text-muted">Nenhum título registrado ainda.</p> : (
              <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
                {seasonsOf(db).flatMap((t) => titlesOf(db, t.temporada_id)).map((c) => (
                  <li key={c.campanha_id} className="rounded-xl border border-line p-3.5" style={{ background: 'linear-gradient(135deg, color-mix(in oklab, var(--accent) 14%, transparent), transparent 70%)' }}>
                    <div className="wide text-[1.02rem] font-bold">{c.competicao?.nome ?? c.competicao_id}</div>
                    <div className="mt-0.5 text-muted">{seasonLabel(c.temporada_id)} · {c.competicao?.ambito ?? 'âmbito não informado'}</div>
                    {c.observacao && <p className="mt-2 text-[0.86rem] text-muted">{c.observacao}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Todas as campanhas, por competição" pad={false}>
            <div className="overflow-x-auto px-1 pb-2">
              <table className="tbl">
                <caption className="sr-only">Resultado de cada competição em cada temporada</caption>
                <thead><tr><th scope="col">Competição</th><th scope="col">Âmbito</th>{seasonsOf(db).map((t) => <th key={t.temporada_id} scope="col">{seasonLabel(t.temporada_id)}</th>)}<th scope="col" className="num">Títulos</th></tr></thead>
                <tbody>
                  {byComp.map(([id, list]) => (
                    <tr key={id}>
                      <th scope="row">{list[0].competicao?.nome ?? id}</th>
                      <td className="text-muted">{list[0].competicao?.ambito ?? <Missing />}</td>
                      {seasonsOf(db).map((t) => { const c = list.find((x) => x.temporada_id === t.temporada_id); return <td key={t.temporada_id}>{!c ? <span className="text-faint">não disputou ou sem registro</span> : c.titulo === 1 ? <span className="chip chip-accent">{c.resultado ?? 'Campeão'}</span> : c.resultado ?? <Missing />}</td> })}
                      <td className="num font-bold">{list.filter((c) => c.titulo === 1).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {view === 'temporada' && (camps.length === 0 ? <Empty title={`Nenhuma campanha em ${seasonLabel(tid)}`} action={<button className="btn btn-primary" onClick={() => form.open({ table: 'campanhas', defaults: { temporada_id: tid, recorte: 'Clube inteiro', titulo: 0 } })}>Registrar campanha</button>}>Uma campanha guarda o resumo do clube em uma competição: jogos, vitórias, gols, pontos e a que fase chegou.</Empty> : (
        <>
          <Tabs label="Competição" value={cid!} onChange={(id) => go(`#competicoes/${encodeURIComponent(id)}`)} options={camps.map((c) => ({ id: c.competicao_id, label: c.competicao?.nome ?? c.competicao_id }))} />
          {camp && (
            <Card title={camp.competicao?.nome ?? camp.competicao_id} hint={[camp.competicao?.tipo, camp.competicao?.ambito, camp.recorte].filter(Boolean).join(' · ')}
              actions={<><span className={`chip ${camp.titulo === 1 ? 'chip-accent' : ''}`}>{camp.resultado ?? 'resultado não informado'}</span><button className="btn btn-sm" onClick={() => form.open({ table: 'campanhas', row: camp as never })}>Editar campanha</button></>}>
              <div className="grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
                <Stat label="Jogos"><V v={camp.jogos} why="Total da campanha não recuperado" /></Stat>
                <Stat label="Aproveitamento" accent><V v={camp.aproveitamento} fmt={(x) => pct(x)} /></Stat>
                <Stat label="Gols pró"><V v={camp.gols_pro} /></Stat>
                <Stat label="Gols contra"><V v={camp.gols_contra} /></Stat>
                <Stat label="Gols por jogo"><V v={camp.golsPorJogo} digits={2} /></Stat>
                <Stat label="Sofridos por jogo"><V v={camp.sofridosPorJogo} digits={2} /></Stat>
              </div>
              <div className="mt-5 max-w-md"><WDL v={camp.vitorias} e={camp.empates} d={camp.derrotas} /></div>
              {camp.observacao && <p className="mt-4 text-[0.9rem] text-muted">{camp.observacao}</p>}
              {cov && cov.estado !== 'Conciliado' && <div className="mt-4"><Note tone={cov.estado === 'Divergente' ? 'loss' : 'info'}>{cov.estado === 'Sem total de referência' ? `O acervo não tem o total desta campanha. O registro de partidas traz ${cov.log.jogos} jogos com placar (${cov.log.vitorias} vitórias, ${cov.log.gols_pro} gols pró, ${cov.log.gols_contra} contra).` : cov.estado === 'Cobertura parcial' ? `O registro de partidas cobre ${cov.log.jogos} dos ${cov.controle.jogos} jogos desta campanha com placar. Os totais acima vêm do controle da campanha.` : 'O registro de partidas tem mais jogos ou gols do que o total da campanha. Confira na Central de dados.'}</Note></div>}
            </Card>
          )}

          <div className="grid gap-5 xl:grid-cols-2">
            <Card title="Classificação" hint={table.length ? 'Posições que o acervo registrou. Colunas sem registro ficam com o traço.' : undefined} pad={false} actions={<button className="btn btn-sm" onClick={() => form.open({ table: 'classificacao', defaults: { temporada_id: tid, competicao_id: cid! } })}>Incluir linha</button>}>
              {table.length === 0 ? <p className="p-5 text-muted">Nenhuma linha de classificação registrada para esta competição.</p> : (
                <div className="overflow-x-auto px-1 pb-2">
                  <table className="tbl">
                    <caption className="sr-only">Classificação registrada</caption>
                    <thead><tr><th scope="col" className="num">#</th><th scope="col">Clube</th><th scope="col" className="num">J</th><th scope="col" className="num">V</th><th scope="col" className="num">E</th><th scope="col" className="num">D</th><th scope="col" className="num">GP</th><th scope="col" className="num">GC</th><th scope="col" className="num">Pts</th></tr></thead>
                    <tbody>
                      {table.map((r) => {
                        const mine = norm(r.clube) === norm(club?.nome)
                        return (
                          <tr key={r.classificacao_id} style={mine ? { background: 'color-mix(in oklab, var(--accent) 12%, transparent)' } : undefined}>
                            <td className="num font-bold">{r.posicao}</td>
                            <th scope="row"><button className="link text-left" onClick={() => form.open({ table: 'classificacao', row: r as never })}>{r.clube}</button>{mine && <span className="sr-only"> (seu clube)</span>}</th>
                            <td className="num"><V v={r.jogos} /></td><td className="num"><V v={r.vitorias} /></td><td className="num"><V v={r.empates} /></td><td className="num"><V v={r.derrotas} /></td><td className="num"><V v={r.gols_pro} /></td><td className="num"><V v={r.gols_contra} /></td><td className="num font-bold"><V v={r.pontos} /></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card title="Confrontos eliminatórios" hint={ties.length ? 'Placar agregado de cada fase e os jogos que o compõem.' : undefined} actions={<button className="btn btn-sm" onClick={() => form.open({ table: 'confrontos', defaults: { temporada_id: tid, competicao_id: cid! } })}>Incluir confronto</button>}>
              {ties.length === 0 ? <p className="text-muted">{camp?.competicao?.tipo === 'Liga' ? 'Liga de pontos corridos: não há confrontos eliminatórios.' : 'Nenhum confronto eliminatório registrado para esta competição.'}</p> : (
                <ol className="m-0 grid list-none gap-3 p-0">
                  {ties.map((t) => (
                    <li key={t.confronto_id} className="rounded-xl border border-line p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div><span className="text-[0.84rem] text-muted">{t.fase ?? 'fase não informada'}</span><div className="font-semibold">contra {t.adversario}</div></div>
                        <div className="flex items-center gap-3"><span className="figure text-[1.5rem]">{t.agregado_pro != null ? <>{t.agregado_pro}<span className="text-muted">–</span>{t.agregado_contra ?? '?'}</> : <Missing why="Agregado não registrado" />}</span><span className={`chip ${/classific|campe|venc/i.test(t.resultado ?? '') ? 'chip-win' : /elimin|derrot|vice/i.test(t.resultado ?? '') ? 'chip-loss' : ''}`}>{t.resultado ?? 'sem resultado'}</span></div>
                      </div>
                      {t.jogos.length > 0 && <ul className="m-0 mt-2.5 grid list-none gap-1.5 border-t border-line p-0 pt-2.5 text-[0.9rem]">{t.jogos.map((p) => <li key={p.partida_id} className="flex items-center gap-2"><Res r={p.resultado} /><a className="link" href={`#partidas/${encodeURIComponent(p.partida_id)}`}>{p.rodada_fase}</a><span className="text-muted">{p.mando ?? 'mando não informado'}</span><span className="ml-auto tnum font-bold">{hasScore(p) ? `${p.gols_pro}–${p.gols_contra}` : <Missing />}{p.penaltis_pro != null && <span className="ml-1 font-normal text-muted">({p.penaltis_pro}–{p.penaltis_contra} pên.)</span>}</span></li>)}</ul>}
                      {t.observacao && <p className="mt-2 text-[0.84rem] text-muted">{t.observacao}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          <Card title="Artilharia, assistências e outros rankings" hint={boards.length ? 'Como apareceram na tela do jogo. Empate no valor não indica desempate oficial.' : undefined} actions={<button className="btn btn-sm" onClick={() => form.open({ table: 'rankings', defaults: { temporada_id: tid, competicao_id: cid! } })}>Incluir linha</button>}>
            {boards.length === 0 ? <p className="text-muted">Nenhum ranking da competição foi registrado. Os líderes do seu elenco estão em <a className="link" href="#elenco">Elenco → Rankings</a>.</p> : (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {boards.map((b) => (
                  <div key={b.metrica}>
                    <h3 className="mb-2">{b.metrica}</h3>
                    <ol className="m-0 grid list-none gap-1.5 p-0">
                      {b.linhas.map((r) => { const mine = norm(r.clube) === norm(club?.nome); return (
                        <li key={r.ranking_id} className="flex items-baseline gap-2.5">
                          <span className="w-5 flex-none text-right tnum text-muted">{r.ordem_tela ?? '·'}</span>
                          <span className="min-w-0 flex-1 truncate"><button className={`link text-left ${mine ? 'font-bold' : ''}`} onClick={() => form.open({ table: 'rankings', row: r as never })}>{r.atleta}</button> <span className="text-[0.84rem] text-muted">{r.clube ?? ''}</span></span>
                          <span className="tnum font-bold"><V v={r.valor} /></span>{r.jogos != null && <span className="tnum text-[0.84rem] text-muted">em {r.jogos} j</span>}
                        </li>) })}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title={`Jogos registrados (${matches.length})`} pad={false} actions={<a className="btn btn-sm" href="#partidas">Abrir na Central de partidas</a>}>
            {matches.length === 0 ? <p className="p-5 text-muted">Nenhuma partida desta competição no registro.</p> : (
              <ul className="m-0 grid list-none gap-0 p-0 sm:grid-cols-2">
                {matches.map((p) => <li key={p.partida_id} className="flex items-center gap-2.5 border-b border-line px-4 py-2 text-[0.92rem]"><Res r={p.resultado} /><a className="link min-w-0 truncate" href={`#partidas/${encodeURIComponent(p.partida_id)}`}>{p.adversario}</a><span className="text-[0.82rem] text-muted">{p.rodada_fase ?? ''}</span><span className="ml-auto tnum font-bold">{hasScore(p) ? `${p.gols_pro}–${p.gols_contra}` : <Missing why="Placar não recuperado" />}</span></li>)}
              </ul>
            )}
          </Card>
          {rows(db, 'competicoes').length > camps.length && <Note>Há {rows(db, 'competicoes').length - camps.length} {rows(db, 'competicoes').length - camps.length === 1 ? 'competição cadastrada' : 'competições cadastradas'} sem campanha em {seasonLabel(tid)}.</Note>}
        </>
      ))}
      {form.node}
    </div>
  )
}
