import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useCareer, useSeason, useStore } from './store'
import { analyze } from './domain/analysis'
import { Home } from './pages/Home'
import { Dashboard } from './pages/Dashboard'
import { Squad } from './pages/Squad'
import { PositionsPage } from './pages/PositionsPage'
import { Market } from './pages/Market'
import { Evolution } from './pages/Evolution'
import { SeasonPage } from './pages/SeasonPage'
import { Guide } from './pages/Guide'
import { Assistant } from './pages/Assistant'
import { ConfirmHost } from './components/confirm'
import { startCloud } from './cloud'

const PAGES = [
  ['painel', 'Painel'], ['elenco', 'Elenco'], ['posicoes', 'Posições'], ['mercado', 'Mercado'],
  ['evolucao', 'Evolução'], ['auxiliar', 'Auxiliar com IA'], ['temporada', 'Temporada'], ['guia', 'Guia do FC 27'],
] as const
export type PageId = (typeof PAGES)[number][0]

const fromHash = (): PageId => {
  const h = window.location.hash.replace('#', '')
  return (PAGES.find(([id]) => id === h)?.[0] ?? 'painel') as PageId
}

export function App() {
  const career = useCareer()
  const season = useSeason()
  const { selectCareer, selectSeason } = useStore()
  const [page, setPage] = useState<PageId>(fromHash)

  useEffect(() => { void startCloud() }, [])

  useEffect(() => {
    const onHash = () => setPage(fromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = (p: PageId) => { window.location.hash = p; setPage(p); window.scrollTo(0, 0) }

  const analysis = useMemo(() => (season ? analyze(season, career) : undefined), [season, career])

  if (!career || !season || !analysis) return <Home />

  const crit = analysis.priorities.filter((p) => p.level === 'critico').length
  return (
    <div className="min-h-screen lg:flex" style={{ '--club': career.color } as CSSProperties}>
      <aside className="bg-ink text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col">
        <div className="border-b-4 border-club px-4 py-4">
          <button onClick={() => selectCareer(undefined)} className="cursor-pointer text-left text-sm text-white/70 hover:text-white">Trocar de carreira</button>
          <div className="narrow mt-1 text-xl font-bold leading-tight">{career.club}</div>
          <label className="mt-3 block text-sm text-white/70">
            Temporada
            <select className="mt-1 block w-full rounded-md border border-white/25 bg-ink px-2 py-1.5 font-semibold text-white" value={season.id} onChange={(e) => selectSeason(e.target.value)}>
              {career.seasons.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 py-2 lg:flex-col lg:overflow-visible lg:py-3" aria-label="Seções">
          {PAGES.map(([id, label]) => (
            <button
              key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined}
              className={`narrow flex cursor-pointer items-center justify-between gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-[1.02rem] font-semibold ${page === id ? 'bg-white text-ink' : 'text-white/80 hover:bg-white/10'}`}
            >
              {label}
              {id === 'mercado' && crit > 0 && <span className="tnum rounded-full bg-crit px-1.5 text-xs text-white">{crit}</span>}
            </button>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">
          {page === 'painel' && <Dashboard career={career} season={season} analysis={analysis} go={go} />}
          {page === 'elenco' && <Squad career={career} season={season} analysis={analysis} />}
          {page === 'posicoes' && <PositionsPage season={season} analysis={analysis} />}
          {page === 'mercado' && <Market career={career} season={season} analysis={analysis} />}
          {page === 'evolucao' && <Evolution career={career} season={season} />}
          {page === 'auxiliar' && <Assistant career={career} season={season} analysis={analysis} />}
          {page === 'temporada' && <SeasonPage career={career} season={season} />}
          {page === 'guia' && <Guide />}
        </div>
      </main>
      <ConfirmHost />
    </div>
  )
}
