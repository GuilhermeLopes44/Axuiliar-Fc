import { rows } from '../../domain/model'
import { seasonLabel, seasonsOf, titlesOf } from '../../domain/analytics'
import { legendsOf, recordsOf, retrospectiveOf, timelineOf, type TimelineItem } from '../../domain/museum'
import type { PageProps } from '../App'
import { Card, DataTable, Empty, Missing, PlayerLink, Pos, Stat, V, pct } from '../components/ui'
import { WDL } from '../components/charts'

/** Taça desenhada com formas simples: não é a taça oficial de nenhuma competição. */
const Cup = ({ size = 54 }: { size?: number }) => (
  <svg className="mx-auto block" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <path d="M15 7h18v11a9 9 0 01-18 0z" fill="var(--accent)" />
    <path d="M15 10H8v3a7 7 0 007 7M33 10h7v3a7 7 0 01-7 7" fill="none" stroke="var(--accent)" strokeWidth="2.5" />
    <path d="M24 27v8M16 41h16M19 36h10v5H19z" fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M19 10v7a5 5 0 002 4" fill="none" stroke="rgb(255 255 255 / 0.55)" strokeWidth="2" strokeLinecap="round" />
  </svg>
)

const DOT: Record<TimelineItem['tipo'], string> = { 'início': 'var(--muted)', mercado: 'var(--info)', marco: 'var(--draw)', final: 'var(--warn)', 'título': 'var(--accent)', 'prêmio': 'var(--win)' }

export function Museum({ career, db }: PageProps) {
  const seasons = seasonsOf(db)
  const titles = seasons.flatMap((t) => titlesOf(db, t.temporada_id))
  const records = recordsOf(db)
  const legends = legendsOf(db)
  const timeline = timelineOf(db)
  const premios = rows(db, 'premios')
  if (seasons.length === 0) return <Empty title="O museu ainda está vazio">Ele se enche sozinho conforme a carreira ganha temporadas, partidas e títulos.</Empty>
  const nome = (id: string | null) => (id ? rows(db, 'jogadores').find((j) => j.jogador_id === id)?.nome : undefined)

  return (
    <div className="grid gap-5">
      <Card title="Galeria de troféus" hint={`${titles.length} ${titles.length === 1 ? 'título' : 'títulos'} em ${seasons.length} ${seasons.length === 1 ? 'temporada' : 'temporadas'} de ${career.nome}.`}>
        {titles.length === 0 ? <p className="text-muted">Nenhum título registrado. Uma campanha marcada como título aparece aqui.</p> : (
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {titles.map((c) => (
              <li key={c.campanha_id} className="rounded-xl border border-line p-4 text-center" style={{ background: 'radial-gradient(120% 90% at 50% 0%, color-mix(in oklab, var(--accent) 20%, transparent), transparent 70%)' }}>
                <Cup />
                <div className="wide mt-2 font-bold leading-tight">{c.competicao?.nome ?? c.competicao_id}</div>
                <div className="mt-1 text-[0.88rem] text-muted">{seasonLabel(c.temporada_id)}</div>
                <div className="mt-2"><span className="chip">{c.competicao?.ambito ?? 'âmbito não informado'}</span></div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Recordes" hint="Tirados do que está registrado. Sequências seguem a ordem do registro de partidas e param em jogo sem resultado.">
        {records.length === 0 ? <p className="text-muted">Ainda não há partidas com placar nem números de elenco para apurar recordes.</p> : (
          <dl className="m-0 grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
            {records.map((r) => <div key={r.titulo} className="border-l-2 border-accent pl-3.5"><dt className="narrow text-[0.84rem] font-semibold text-muted">{r.titulo}</dt><dd className="figure m-0 mt-1 text-[1.6rem]">{r.valor}</dd><dd className="m-0 mt-1 text-[0.88rem] text-muted">{r.detalhe}</dd></div>)}
          </dl>
        )}
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card pad={false} title="Jogadores históricos" hint="Totais somados em todas as temporadas da carreira. Só entra na soma o que foi registrado.">
          <div className="px-1 pb-2"><DataTable caption="Jogadores históricos da carreira" rows={legends} rowKey={(l) => l.jogador.jogador_id} limit={12} initial={{ key: 'g', dir: 'desc' }}
            cols={[
              { key: 'n', label: 'Jogador', sort: (l) => l.jogador.nome, render: (l) => <PlayerLink id={l.jogador.jogador_id}>{l.jogador.nome}</PlayerLink> },
              { key: 'p', label: 'Pos.', render: (l) => <Pos p={l.jogador.posicao_principal} /> },
              { key: 't', label: 'Temp.', num: true, title: 'Temporadas no elenco', sort: (l) => l.temporadas, render: (l) => l.temporadas },
              { key: 'j', label: 'Jogos', num: true, sort: (l) => l.jogos, render: (l) => <V v={l.jogos} /> },
              { key: 'g', label: 'Gols', num: true, sort: (l) => l.gols, render: (l) => <b><V v={l.gols} /></b> },
              { key: 'a', label: 'Assist.', num: true, sort: (l) => l.assistencias, render: (l) => <V v={l.assistencias} /> },
              { key: 'ti', label: 'Títulos', num: true, title: 'Títulos do clube nas temporadas em que esteve no elenco', sort: (l) => l.titulos, render: (l) => l.titulos },
              { key: 'pr', label: 'Prêmios', num: true, sort: (l) => l.premios, render: (l) => l.premios || <span className="text-faint">0</span> },
            ]} /></div>
        </Card>
        <Card title="Prêmios individuais" hint="A natureza diz de onde vem o prêmio: ranking do jogo, relato ou escolha editorial do acervo.">
          {premios.length === 0 ? <p className="text-muted">Nenhum prêmio registrado.</p> : (
            <ul className="m-0 grid list-none gap-2 p-0">
              {premios.map((p) => <li key={p.premio_id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"><span className="min-w-0">{p.premio}{nome(p.jogador_id) ? <>: <PlayerLink id={p.jogador_id!}>{nome(p.jogador_id)}</PlayerLink></> : ''}{p.valor != null ? <span className="tnum text-muted"> ({p.valor})</span> : ''}</span><span className="flex flex-none items-center gap-1.5 text-[0.84rem] text-muted">{seasonLabel(p.temporada_id)}<span className={`chip ${p.natureza === 'Editorial' ? '' : 'chip-accent'}`}>{p.natureza ?? 'natureza não informada'}</span></span></li>)}
            </ul>
          )}
        </Card>
      </div>

      <section aria-labelledby="retro" className="grid gap-4">
        <h2 id="retro">Retrospectivas</h2>
        <div className="grid gap-5 xl:grid-cols-2">
          {[...seasons].reverse().map((t) => {
            const r = retrospectiveOf(db, t.temporada_id)!
            return (
              <article key={t.temporada_id} className="card card-pad">
                <header className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-[1.25rem] font-extrabold">{seasonLabel(t.temporada_id)}{r.nome ? <span className="font-semibold text-muted"> · {r.nome}</span> : ''}</h3><span className="text-[0.88rem] text-muted">{[r.clube, r.treinador].filter(Boolean).join(' · ')}</span></header>
                <div className="mt-4 grid grid-cols-3 gap-4">
                  <Stat label="Liga">{r.liga?.posicao != null ? <>{r.liga.posicao}º</> : <Missing />}</Stat>
                  <Stat label="Títulos" accent>{r.titulos.length}</Stat>
                  <Stat label="Aproveitamento" sub={r.totais.comTotais < r.totais.campanhas ? `${r.totais.comTotais} de ${r.totais.campanhas} campanhas` : undefined}><V v={r.totais.aproveitamento} fmt={(x) => pct(x)} /></Stat>
                </div>
                <div className="mt-4 max-w-sm"><WDL v={r.totais.vitorias} e={r.totais.empates} d={r.totais.derrotas} /></div>
                <dl className="m-0 mt-4 grid gap-x-4 gap-y-2 text-[0.92rem] sm:grid-cols-[auto_minmax(0,1fr)]">
                  <dt className="text-muted">Campanhas</dt><dd className="m-0">{r.campanhas.map((c) => `${c.nome}: ${c.resultado ?? 'sem registro'}`).join(' · ') || <Missing />}</dd>
                  <dt className="text-muted">Artilheiro</dt><dd className="m-0">{r.artilheiro ? `${r.artilheiro.nome}, ${r.artilheiro.gols} gols` : <Missing />}</dd>
                  <dt className="text-muted">Mais assistências</dt><dd className="m-0">{r.garcom ? `${r.garcom.nome}, ${r.garcom.assistencias}` : <Missing />}</dd>
                  <dt className="text-muted">Maior vitória</dt><dd className="m-0">{r.maiorVitoria ?? <Missing why="Sem partidas com placar" />}</dd>
                  <dt className="text-muted">Chegaram</dt><dd className="m-0">{r.chegadas.join(', ') || 'ninguém registrado'}</dd>
                  <dt className="text-muted">Saíram</dt><dd className="m-0">{r.saidas.join(', ') || 'ninguém registrado'}</dd>
                  {r.objetivos.length > 0 && <><dt className="text-muted">Objetivos</dt><dd className="m-0">{r.objetivos.map((o) => `${o.descricao} (${o.estado ?? 'sem estado'})`).join(' · ')}</dd></>}
                </dl>
              </article>
            )
          })}
        </div>
      </section>

      <Card title="Linha do tempo da carreira">
        <ol className="relative m-0 grid list-none gap-0 p-0">
          {timeline.map((item, i) => (
            <li key={i} className={`relative grid grid-cols-[1.4rem_minmax(0,1fr)] gap-x-3 ${item.tipo === 'início' ? 'pt-4 first:pt-0' : ''}`}>
              <span className="relative flex justify-center" aria-hidden="true"><span className="absolute inset-y-0 w-px bg-line-strong" /><span className="relative mt-[0.45rem] h-3 w-3 rounded-full" style={{ background: DOT[item.tipo], boxShadow: '0 0 0 4px var(--surface)' }} /></span>
              <div className="pb-4">
                {item.tipo === 'início' ? <h3 className="text-[1.1rem] font-extrabold">{item.titulo}</h3> : <div className="font-semibold">{item.titulo} <span className="chip ml-1 align-middle">{item.tipo}</span></div>}
                {item.detalhe && <p className="mt-0.5 text-[0.9rem] text-muted">{item.detalhe}</p>}
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  )
}
