import { useEffect, type ReactNode } from 'react'
import type { Career, Database } from '../domain/model'
import { clubOf, coachOf, seasonLabel, seasonsOf } from '../domain/analytics'
import { useCareer, useStore } from '../data/store'
import { startCloud, useCloudStatus } from '../data/cloud'
import { PAGES, useRoute, type PageId } from './hooks'
import { accentFor, monogram, themeVars } from './theme'
import { Crest, Empty, OriginBadge } from './components/ui'
import { ConfirmHost } from './components/confirm'
import { Careers } from './pages/Careers'
import { Dashboard } from './pages/Dashboard'
import { Squad } from './pages/Squad'
import { Competitions } from './pages/Competitions'
import { Matches } from './pages/Matches'
import { Market } from './pages/Market'
import { Intelligence } from './pages/Intelligence'
import { Museum } from './pages/Museum'
import { DataCenter } from './pages/DataCenter'

export interface PageProps { career: Career; db: Database; tid: string; arg?: string }

const icon = (d: string) => <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none"><path d={d} /></svg>

const NAV: Record<PageId, { label: string; title: string; icon: ReactNode }> = {
  carreiras: { label: 'Carreiras', title: 'Central de carreiras', icon: icon('M3 6.5h14v10H3zM7 6.5V4h6v2.5M3 11h14') },
  painel: { label: 'Painel', title: 'Painel executivo', icon: icon('M3 17V9m4.7 8V3m4.6 14v-6M17 17V7') },
  elenco: { label: 'Elenco', title: 'Central do elenco', icon: icon('M7 9a3 3 0 100-6 3 3 0 000 6zM1.5 17c0-3 2.5-5 5.5-5s5.5 2 5.5 5M13.5 9a2.5 2.5 0 000-5M15 12c2 .5 3.5 2.2 3.5 5') },
  competicoes: { label: 'Competições', title: 'Competições', icon: icon('M6 3h8v5a4 4 0 01-8 0zM6 5H3v1a3 3 0 003 3M14 5h3v1a3 3 0 01-3 3M10 12v3M6.5 17h7') },
  partidas: { label: 'Partidas', title: 'Central de partidas', icon: icon('M3 4.5h14v12H3zM3 8h14M7 2.5v3M13 2.5v3M6.5 11.5h2M11.5 11.5h2M6.5 14h2') },
  mercado: { label: 'Mercado', title: 'Mercado de transferências', icon: icon('M4 7h11l-3-3M16 13H5l3 3') },
  inteligencia: { label: 'Inteligência', title: 'Inteligência esportiva', icon: icon('M10 2.5a5 5 0 00-3 9V14h6v-2.5a5 5 0 00-3-9zM7.5 17h5') },
  museu: { label: 'Museu', title: 'Museu e história', icon: icon('M2.5 8L10 3l7.5 5M4 8v7M8 8v7M12 8v7M16 8v7M2.5 17h15') },
  dados: { label: 'Dados', title: 'Central de dados', icon: icon('M3.5 5c0-1.4 2.9-2.5 6.5-2.5s6.5 1.1 6.5 2.5-2.9 2.5-6.5 2.5S3.5 6.4 3.5 5zM3.5 5v10c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5V5M3.5 10c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5') },
}

const CLOUD: Record<string, { text: string; tone: string; tip: string }> = {
  navegador: { text: 'Salvo neste navegador', tone: 'var(--muted)', tip: 'Os dados ficam só neste navegador. Faça backup na Central de dados.' },
  conectando: { text: 'Conectando à conta…', tone: 'var(--info)', tip: 'Procurando seus dados salvos na conta do Claude.' },
  conta: { text: 'Salvo na sua conta', tone: 'var(--win)', tip: 'As carreiras ficam guardadas na sua conta do Claude e aparecem em qualquer aparelho.' },
  falhou: { text: 'Sem conexão com a conta', tone: 'var(--warn)', tip: 'Não foi possível confirmar os dados da conta. As alterações estão só neste navegador por enquanto.' },
}

export function App() {
  const route = useRoute()
  const career = useCareer()
  const seasonId = useStore((s) => s.seasonId)
  const selectSeason = useStore((s) => s.selectSeason)
  const cloud = useCloudStatus()
  useEffect(() => { void startCloud() }, [])

  const seasons = career ? seasonsOf(career.db) : []
  const tid = seasons.find((s) => s.temporada_id === seasonId)?.temporada_id ?? seasons[seasons.length - 1]?.temporada_id
  const club = career && tid ? clubOf(career.db, tid) : career?.db.clubes[0] as { nome: string; cor: string | null } | undefined
  const page: PageId = career ? route.page : 'carreiras'
  const theme = accentFor(club?.cor)
  useEffect(() => { document.title = `${NAV[page].title}${career ? ` · ${career.nome}` : ''} · Auxiliar FC` }, [page, career])

  let body: ReactNode
  if (!career || page === 'carreiras') body = <Careers />
  else if (page === 'dados') body = <DataCenter career={career} db={career.db} tid={tid ?? ''} arg={route.arg} />
  else if (!tid) body = <Empty title="Esta carreira ainda não tem temporada" action={<a className="btn btn-primary" href="#carreiras">Abrir a primeira temporada</a>}>Abra uma temporada na Central de carreiras para começar a registrar.</Empty>
  else {
    const props: PageProps = { career, db: career.db, tid, arg: route.arg }
    body = page === 'painel' ? <Dashboard {...props} /> : page === 'elenco' ? <Squad {...props} /> : page === 'competicoes' ? <Competitions {...props} /> : page === 'partidas' ? <Matches {...props} />
      : page === 'mercado' ? <Market {...props} /> : page === 'inteligencia' ? <Intelligence {...props} /> : <Museum {...props} />
  }
  const perSeason = career && tid && !['carreiras', 'museu', 'dados'].includes(page)

  return (
    <div style={themeVars(club?.cor)} className="theme min-h-dvh bg-bg text-text lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <a href="#conteudo" className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50">Pular para o conteúdo</a>

      <aside className="sticky top-0 z-30 flex flex-col border-line bg-surface lg:h-dvh lg:border-r max-lg:border-b">
        <div className="flex items-center gap-3 px-4 py-3 lg:py-4">
          <Crest name={monogram(club?.nome ?? 'Auxiliar FC')} color={theme.accent} size={38} />
          <div className="min-w-0 flex-1">
            <div className="wide truncate text-[0.98rem] font-extrabold leading-tight">{club?.nome ?? 'Auxiliar FC'}</div>
            <div className="truncate text-[0.8rem] text-muted">{career ? career.nome : 'Carreiras do modo carreira'}</div>
          </div>
          {career && <div className="lg:hidden"><OriginBadge origem={career.origem} /></div>}
        </div>
        <nav aria-label="Módulos" className="flex gap-1 overflow-x-auto px-2 pb-2 lg:flex-col lg:overflow-visible lg:px-3">
          {PAGES.map((p) => {
            const off = !career && p !== 'carreiras'
            return off
              ? <span key={p} className="nav-link opacity-40" aria-disabled="true" title="Abra uma carreira primeiro">{NAV[p].icon}{NAV[p].label}</span>
              : <a key={p} href={`#${p}`} className="nav-link" aria-current={page === p ? 'page' : undefined}>{NAV[p].icon}{NAV[p].label}</a>
          })}
        </nav>
        <div className="mt-auto hidden gap-2 border-t border-line px-4 py-3 text-[0.8rem] lg:grid">
          {career && <div><OriginBadge origem={career.origem} /></div>}
          <div className="flex items-center gap-2 text-muted" title={CLOUD[cloud].tip}><span className="inline-block h-2 w-2 rounded-full" style={{ background: CLOUD[cloud].tone }} />{CLOUD[cloud].text}</div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-4 pb-4 pt-5 sm:px-7 lg:pt-7">
          <div className="min-w-0">
            <h1>{NAV[page].title}</h1>
            {career && page !== 'carreiras' && tid && (
              <p className="mt-1.5 text-muted">
                {perSeason ? <>{seasonLabel(tid)}{career.db.temporadas.find((t) => t.temporada_id === tid)?.nome ? `, ${career.db.temporadas.find((t) => t.temporada_id === tid)?.nome}` : ''}{coachOf(career.db, tid) ? ` · técnico ${coachOf(career.db, tid)!.nome}` : ''}</> : <>{career.nome} · {career.jogo}</>}
              </p>
            )}
          </div>
          {perSeason && seasons.length > 0 && (
            <label className="flex items-center gap-2 text-[0.88rem] font-semibold">
              Temporada
              <select className="input !w-auto" value={tid} onChange={(e) => selectSeason(e.target.value)}>
                {seasons.map((s) => <option key={s.temporada_id} value={s.temporada_id}>{seasonLabel(s.temporada_id)}{s.status === 'ativa' ? ' (em andamento)' : ''}</option>)}
              </select>
            </label>
          )}
        </header>
        <main id="conteudo" tabIndex={-1} className="mx-auto max-w-[84rem] px-4 pb-16 outline-none sm:px-7">{body}</main>
        <div className="flex items-center gap-2 px-4 pb-6 text-[0.8rem] text-muted sm:px-7 lg:hidden" title={CLOUD[cloud].tip}><span className="inline-block h-2 w-2 rounded-full" style={{ background: CLOUD[cloud].tone }} />{CLOUD[cloud].text}</div>
      </div>
      <ConfirmHost />
    </div>
  )
}
