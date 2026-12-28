import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Origem } from '../../domain/model'
import type { HealthLevel } from '../../domain/planner/analysis'

// Peças de interface usadas por todas as telas.

export const nf = (v: number, digits = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
export const pct = (v: number, digits = 1) => `${nf(v * 100, digits)}%`

/** € 60.625.001 → "€ 60,6 mi". Para o valor exato, use o atributo title que acompanha. */
export function eurShort(v: number): string {
  const a = Math.abs(v)
  if (a >= 1e9) return `€ ${nf(v / 1e9, 2)} bi`
  if (a >= 1e6) return `€ ${nf(v / 1e6, 1)} mi`
  if (a >= 1e3) return `€ ${nf(v / 1e3, 0)} mil`
  return `€ ${nf(v)}`
}

/** O que o acervo não tem aparece assim, nunca como zero. */
export function Missing({ why = 'Sem registro no acervo' }: { why?: string }) {
  return <abbr className="missing" title={why}><span aria-hidden="true">—</span><span className="sr-only">sem registro</span></abbr>
}

/** Mostra o valor formatado ou o traço de "sem registro". */
export function V({ v, digits = 0, fmt, why }: { v: number | string | null | undefined; digits?: number; fmt?: (n: number) => string; why?: string }) {
  if (v == null || v === '') return <Missing why={why} />
  if (typeof v === 'string') return <>{v}</>
  return <>{fmt ? fmt(v) : nf(v, digits)}</>
}

export function Money({ v, why }: { v: number | null | undefined; why?: string }) {
  if (v == null) return <Missing why={why ?? 'Valor não registrado'} />
  return <span className="whitespace-nowrap" title={`€ ${nf(v)}`}>{eurShort(v)}</span>
}

export function Res({ r, title }: { r: string | null | undefined; title?: string }) {
  const name = r === 'V' ? 'Vitória' : r === 'E' ? 'Empate' : r === 'D' ? 'Derrota' : 'Resultado não registrado'
  return <span className={`res ${r === 'V' || r === 'E' || r === 'D' ? `res-${r}` : 'res-none'}`} title={title ?? name}><span aria-hidden="true">{r ?? '?'}</span><span className="sr-only">{name}</span></span>
}

export function OriginBadge({ origem }: { origem: Origem }) {
  return origem === 'teste'
    ? <span className="chip chip-warn" title="Esta carreira usa dados fictícios, criados para testar a plataforma."><svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1l5.2 9.5H.8z" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M6 5v2.6M6 9.1v.2" stroke="currentColor" strokeWidth="1.4" /></svg>Dados de teste</span>
    : <span className="chip chip-win" title="Esta carreira guarda dados reais do seu save."><svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.3l2.6 2.6L10 3.4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>Save real</span>
}

export function Card({ title, hint, actions, children, className = '', pad = true }: { title?: ReactNode; hint?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-[1.15rem] pt-4">
          <div className="min-w-0">
            {title && <h2>{title}</h2>}
            {hint && <p className="mt-1 max-w-[68ch] text-[0.86rem] text-muted">{hint}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={pad ? 'card-pad' : ''}>{children}</div>
    </section>
  )
}

export function Stat({ label, children, sub, accent }: { label: string; children: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="narrow text-[0.82rem] font-semibold text-muted">{label}</div>
      <div className={`figure mt-1.5 text-[clamp(1.4rem,1.05rem+1.5vw,1.9rem)] ${accent ? 'text-accent' : ''}`}>{children}</div>
      {sub && <div className="mt-1.5 text-[0.82rem] text-muted">{sub}</div>}
    </div>
  )
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong px-5 py-8 text-center">
      <h3>{title}</h3>
      {children && <p className="mx-auto mt-2 max-w-[56ch] text-muted">{children}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export function Note({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'loss'; children: ReactNode }) {
  const color = tone === 'warn' ? 'var(--warn)' : tone === 'loss' ? 'var(--loss)' : 'var(--info)'
  return <div className="rounded-lg border border-line bg-bg px-3.5 py-2.5 text-[0.88rem] text-muted" style={{ borderLeft: `3px solid ${color}` }}>{children}</div>
}

export function Field({ label, help, error, children, className = '' }: { label: string; help?: string; error?: string; children: (id: string, describedBy?: string) => ReactNode; className?: string }) {
  const id = useId()
  const note = error ?? help
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-[0.86rem] font-semibold">{label}</label>
      {children(id, note ? `${id}-n` : undefined)}
      {note && <p id={`${id}-n`} className={`mt-1 text-[0.8rem] ${error ? 'text-[#ff8a84]' : 'text-muted'}`}>{note}</p>}
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { id: T; label: string; count?: number }[]; label: string }) {
  return (
    <div className="seg max-w-full overflow-x-auto" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} tabIndex={value === o.id ? 0 : -1} onClick={() => onChange(o.id)}
          onKeyDown={(e) => {
            const i = options.findIndex((x) => x.id === value)
            const next = e.key === 'ArrowRight' ? options[(i + 1) % options.length] : e.key === 'ArrowLeft' ? options[(i - 1 + options.length) % options.length] : undefined
            if (next) { e.preventDefault(); onChange(next.id); ((e.currentTarget.parentElement?.children[options.indexOf(next)]) as HTMLElement | undefined)?.focus() }
          }}>
          {o.label}{o.count != null && <span className="ml-1.5 text-faint tnum">{o.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const box = ref.current
    const focusables = () => [...(box?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])') ?? [])]
    if (box && !box.contains(document.activeElement)) (box.querySelector<HTMLElement>('[autofocus],input,select,textarea') ?? focusables()[0] ?? box).focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key !== 'Tab') return
      const f = focusables()
      if (f.length === 0) return
      const first = f[0], last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey, true)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey, true); document.body.style.overflow = overflow; prev?.focus?.() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/70 sm:place-items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className={`card max-h-[92dvh] w-full overflow-y-auto rounded-b-none sm:rounded-b-[14px] ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`} style={{ background: 'var(--raised)' }}>
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line px-5 py-3" style={{ background: 'var(--raised)' }}>
          <h2 id={titleId}>{title}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fechar"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.8" /></svg></button>
        </header>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  )
}

export interface Col<T> {
  key: string
  label: string
  num?: boolean
  /** Valor usado para ordenar. Sem ele a coluna não ordena. Vazios vão sempre para o fim. */
  sort?: (row: T) => number | string | null | undefined
  render: (row: T) => ReactNode
  title?: string
  className?: string
}

export function DataTable<T>({ rows, cols, rowKey, initial, caption, empty = 'Nada para mostrar.', limit }: { rows: T[]; cols: Col<T>[]; rowKey: (row: T) => string; initial?: { key: string; dir: 'asc' | 'desc' }; caption: string; empty?: string; limit?: number }) {
  const [sort, setSort] = useState(initial)
  const [all, setAll] = useState(false)
  const sorted = useMemo(() => {
    const col = cols.find((c) => c.key === sort?.key)
    if (!col?.sort || !sort) return rows
    const get = col.sort
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b)
      if (x == null || x === '') return y == null || y === '' ? 0 : 1
      if (y == null || y === '') return -1
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR', { numeric: true })
      return sort.dir === 'asc' ? d : -d
    })
  }, [rows, cols, sort])
  const shown = limit && !all ? sorted.slice(0, limit) : sorted
  if (rows.length === 0) return <p className="py-3 text-muted">{empty}</p>
  return (
    <>
      <div className="overflow-x-auto">
        <table className="tbl">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {cols.map((c) => {
                const active = sort?.key === c.key
                return (
                  <th key={c.key} scope="col" className={c.num ? 'num' : ''} title={c.title} aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                    {c.sort
                      ? <button onClick={() => setSort({ key: c.key, dir: active ? (sort!.dir === 'asc' ? 'desc' : 'asc') : c.num ? 'desc' : 'asc' })}>{c.label}<span aria-hidden="true" className={active ? 'text-accent' : 'text-faint'}>{active ? (sort!.dir === 'asc' ? '▲' : '▼') : '↕'}</span></button>
                      : c.label}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => <tr key={rowKey(r)}>{cols.map((c) => <td key={c.key} className={`${c.num ? 'num' : ''} ${c.className ?? ''}`}>{c.render(r)}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      {limit && sorted.length > limit && <button className="btn btn-ghost btn-sm mt-2" onClick={() => setAll(!all)}>{all ? 'Mostrar menos' : `Mostrar todos os ${sorted.length}`}</button>}
    </>
  )
}

export const PlayerLink = ({ id, children }: { id: string; children: ReactNode }) => <a className="link font-semibold" href={`#elenco/${encodeURIComponent(id)}`}>{children}</a>

export const Pos = ({ p }: { p: string | null | undefined }) => (p ? <span className="narrow inline-block min-w-[2.4rem] rounded border border-line-strong px-1.5 text-center text-[0.78rem] font-bold text-muted">{p}</span> : <Missing why="Posição não registrada" />)

export const LEVEL_COLOR: Record<HealthLevel, string> = { critico: '#e5534b', atencao: '#f2b233', ok: '#58a6ff', forte: '#2fb457' }

/** Monograma do clube: iniciais sobre a cor do clube. A plataforma não usa escudos. */
export function Crest({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return (
    <span aria-hidden="true" className="wide inline-grid flex-none place-items-center rounded-[10px] font-extrabold" style={{ width: size, height: size, fontSize: size * 0.36, background: color, color: 'var(--accent-ink)', boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / 0.18)' }}>{name}</span>
  )
}
