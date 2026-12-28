import { useEffect, useRef, useState, type ReactNode } from 'react'
import { nf } from './ui'

// Gráficos desenhados à mão em SVG e HTML: um eixo só, legenda quando há mais de uma série,
// dica ao passar o mouse ou focar com o teclado, e uma tabela equivalente para leitores de tela.

/** Série do clube usa o destaque; a de comparação é neutra e tracejada, para não depender só da cor. */
export const SERIES = { main: 'var(--accent)', other: '#d9dee4' }

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth)
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

export function Legend({ items }: { items: { name: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[0.82rem] text-muted">
      {items.map((i) => (
        <li key={i.name} className="flex items-center gap-1.5">
          <svg width="18" height="8" aria-hidden="true"><line x1="0" y1="4" x2="18" y2="4" stroke={i.color} strokeWidth="3" strokeDasharray={i.dashed ? '4 3' : undefined} /></svg>{i.name}
        </li>
      ))}
    </ul>
  )
}

const niceMax = (v: number) => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); const m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p }

export interface LineSeries { name: string; color: string; dashed?: boolean; points: { x: number; y: number | null; note?: string | null }[] }

export function LineChart({ series, xLabel, yLabel, height = 240, caption, xFormat = (x) => String(x) }: { series: LineSeries[]; xLabel: string; yLabel: string; height?: number; caption: string; xFormat?: (x: number) => string }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const xs = [...new Set(series.flatMap((s) => s.points.filter((p) => p.y != null).map((p) => p.x)))].sort((a, b) => a - b)
  const ys = series.flatMap((s) => s.points.flatMap((p) => (p.y == null ? [] : [p.y])))
  if (xs.length === 0) return <p className="text-muted">Sem pontos registrados para desenhar.</p>
  const W = Math.max(width, 280), m = { l: 38, r: 16, t: 12, b: 34 }
  const x0 = Math.min(...xs, 0), x1 = Math.max(...xs, 1), yMax = niceMax(Math.max(...ys))
  const px = (x: number) => m.l + ((x - x0) / (x1 - x0 || 1)) * (W - m.l - m.r)
  const py = (y: number) => m.t + (1 - y / yMax) * (height - m.t - m.b)
  const ticksY = [0, 0.25, 0.5, 0.75, 1].map((t) => t * yMax)
  const step = Math.max(1, Math.ceil(xs.length / Math.max(2, Math.floor(W / 56))))
  const at = hover == null ? null : xs[hover]
  const move = (clientX: number, rect: DOMRect) => {
    const x = clientX - rect.left
    let best = 0
    xs.forEach((v, i) => { if (Math.abs(px(v) - x) < Math.abs(px(xs[best]) - x)) best = i })
    setHover(best)
  }
  return (
    <figure className="m-0">
      {series.length > 1 && <div className="mb-2"><Legend items={series} /></div>}
      <div ref={ref} className="relative" tabIndex={0} role="group" aria-label={`${caption}. Use as setas para percorrer os pontos.`}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); setHover((h) => Math.min(xs.length - 1, (h ?? -1) + 1)) } if (e.key === 'ArrowLeft') { e.preventDefault(); setHover((h) => Math.max(0, (h ?? xs.length) - 1)) } }}
        onBlur={() => setHover(null)}>
        <svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`} aria-hidden="true"
          onMouseMove={(e) => move(e.clientX, e.currentTarget.getBoundingClientRect())} onMouseLeave={() => setHover(null)}
          onTouchStart={(e) => move(e.touches[0].clientX, e.currentTarget.getBoundingClientRect())} onTouchMove={(e) => move(e.touches[0].clientX, e.currentTarget.getBoundingClientRect())}>
          {ticksY.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={W - m.r} y1={py(t)} y2={py(t)} stroke="rgb(255 255 255 / 0.08)" />
              <text x={m.l - 8} y={py(t) + 4} textAnchor="end" fontSize="11" fill="#a0a8b2">{nf(t)}</text>
            </g>
          ))}
          {xs.filter((_, i) => i % step === 0 || i === xs.length - 1).map((x) => <text key={x} x={px(x)} y={height - m.b + 16} textAnchor="middle" fontSize="11" fill="#a0a8b2">{xFormat(x)}</text>)}
          <text x={(m.l + W - m.r) / 2} y={height - 3} textAnchor="middle" fontSize="11" fill="#838c97">{xLabel}</text>
          {at != null && <line x1={px(at)} x2={px(at)} y1={m.t} y2={height - m.b} stroke="rgb(255 255 255 / 0.3)" />}
          {series.map((s) => {
            const pts = s.points.filter((p) => p.y != null) as { x: number; y: number }[]
            return (
              <g key={s.name}>
                <polyline fill="none" stroke={s.color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '6 5' : undefined} points={pts.map((p) => `${px(p.x)},${py(p.y)}`).join(' ')} />
                {pts.map((p) => <circle key={p.x} cx={px(p.x)} cy={py(p.y)} r={p.x === at ? 5 : 3.2} fill={s.color} stroke="var(--surface)" strokeWidth="2" />)}
                {pts.length > 0 && <text x={Math.min(px(pts[pts.length - 1].x), W - m.r - 4)} y={py(pts[pts.length - 1].y) - 10} textAnchor="end" fontSize="12" fontWeight="700" fill="#eceff2">{nf(pts[pts.length - 1].y)}</text>}
              </g>
            )
          })}
        </svg>
        {at != null && (
          <div className="tip" style={{ left: Math.min(Math.max(px(at) - 70, 0), Math.max(W - 190, 0)), top: 4 }} role="status">
            <div className="font-bold">{xLabel} {xFormat(at)}</div>
            {series.map((s) => { const p = s.points.find((q) => q.x === at); return p?.y == null ? null : <div key={s.name} className="flex items-center gap-1.5"><span style={{ width: 8, height: 8, borderRadius: 2, background: s.color, display: 'inline-block' }} />{s.name}: <b className="tnum">{nf(p.y)}</b> {yLabel}{p.note ? <span className="text-muted"> · {p.note}</span> : null}</div> })}
          </div>
        )}
      </div>
      <div className="sr-only"><table>
        <caption>{caption}</caption>
        <thead><tr><th>{xLabel}</th>{series.map((s) => <th key={s.name}>{s.name} ({yLabel})</th>)}</tr></thead>
        <tbody>{xs.map((x) => <tr key={x}><td>{xFormat(x)}</td>{series.map((s) => <td key={s.name}>{s.points.find((p) => p.x === x)?.y ?? 'sem registro'}</td>)}</tr>)}</tbody>
      </table></div>
    </figure>
  )
}

export interface BarGroup { label: string; values: (number | null)[]; note?: string }

export function GroupedBars({ groups, names, colors = [SERIES.main, SERIES.other], height = 220, caption, unit = '', format = (v) => nf(v) }: { groups: BarGroup[]; names: string[]; colors?: string[]; height?: number; caption: string; unit?: string; format?: (v: number) => string }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const all = groups.flatMap((g) => g.values.flatMap((v) => (v == null ? [] : [v])))
  if (all.length === 0) return <p className="text-muted">Sem valores registrados para desenhar.</p>
  const W = Math.max(width, 280), m = { l: 8, r: 8, t: 20, b: 26 }
  const yMax = niceMax(Math.max(...all, 0))
  const band = (W - m.l - m.r) / groups.length
  const n = names.length
  const bw = Math.min(26, (band * 0.74 - (n - 1) * 2) / n)
  const py = (v: number) => m.t + (1 - v / yMax) * (height - m.t - m.b)
  const base = height - m.b
  return (
    <figure className="m-0">
      {n > 1 && <div className="mb-2"><Legend items={names.map((name, i) => ({ name, color: colors[i] }))} /></div>}
      <div ref={ref} className="relative">
        <svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`} role="group" aria-label={caption} onMouseLeave={() => setHover(null)}>
          <line x1={m.l} x2={W - m.r} y1={base} y2={base} stroke="rgb(255 255 255 / 0.22)" />
          {groups.map((g, gi) => {
            const cx = m.l + band * gi + band / 2
            const start = cx - (n * bw + (n - 1) * 2) / 2
            return (
              <g key={g.label} tabIndex={0} role="img" aria-label={`${g.label}: ${g.values.map((v, i) => `${names[i]} ${v == null ? 'sem registro' : format(v) + unit}`).join(', ')}`}
                onMouseEnter={() => setHover(gi)} onFocus={() => setHover(gi)} onBlur={() => setHover(null)} style={{ outline: 'none' }}>
                <rect x={m.l + band * gi} y={m.t - 16} width={band} height={height - m.t + 16} fill={hover === gi ? 'rgb(255 255 255 / 0.05)' : 'transparent'} />
                {g.values.map((v, i) => {
                  const x = start + i * (bw + 2)
                  if (v == null) return <text key={i} x={x + bw / 2} y={base - 6} textAnchor="middle" fontSize="11" fill="#838c97">—</text>
                  const h = Math.max(base - py(v), v > 0 ? 2 : 0)
                  return (
                    <g key={i}>
                      <path d={`M${x} ${base}V${base - h + Math.min(3, h)}q0 -${Math.min(3, h)} ${Math.min(3, h)} -${Math.min(3, h)}H${x + bw - Math.min(3, h)}q${Math.min(3, h)} 0 ${Math.min(3, h)} ${Math.min(3, h)}V${base}Z`} fill={colors[i]} />
                      {(band > 44 || hover === gi) && <text x={x + bw / 2} y={base - h - 5} textAnchor="middle" fontSize="11" fontWeight="700" fill="#eceff2">{format(v)}</text>}
                    </g>
                  )
                })}
                <text x={cx} y={height - 8} textAnchor="middle" fontSize="11" fill="#a0a8b2">{g.label}</text>
              </g>
            )
          })}
        </svg>
        {hover != null && (
          <div className="tip" style={{ left: Math.min(Math.max(m.l + band * hover + band / 2 - 70, 0), Math.max(W - 180, 0)), top: 0 }} role="status">
            <div className="font-bold">{groups[hover].label}</div>
            {groups[hover].values.map((v, i) => <div key={i} className="flex items-center gap-1.5"><span style={{ width: 8, height: 8, borderRadius: 2, background: colors[i], display: 'inline-block' }} />{names[i]}: <b className="tnum">{v == null ? 'sem registro' : format(v) + unit}</b></div>)}
            {groups[hover].note && <div className="text-muted">{groups[hover].note}</div>}
          </div>
        )}
      </div>
      <div className="sr-only"><table>
        <caption>{caption}</caption>
        <thead><tr><th>Grupo</th>{names.map((x) => <th key={x}>{x}</th>)}</tr></thead>
        <tbody>{groups.map((g) => <tr key={g.label}><td>{g.label}</td>{g.values.map((v, i) => <td key={i}>{v == null ? 'sem registro' : format(v) + unit}</td>)}</tr>)}</tbody>
      </table></div>
    </figure>
  )
}

export interface BarItem { key: string; label: ReactNode; value: number; display?: string; note?: ReactNode; color?: string }

/** Ranking em barras horizontais. É uma lista de verdade, então leitor de tela e teclado leem direto. */
export function BarList({ items, max, caption }: { items: BarItem[]; max?: number; caption: string }) {
  const top = max ?? Math.max(...items.map((i) => i.value), 0)
  if (items.length === 0) return <p className="text-muted">Sem valores registrados.</p>
  return (
    <ol className="m-0 grid list-none gap-2.5 p-0" aria-label={caption}>
      {items.map((i) => (
        <li key={i.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1">
          <span className="min-w-0 truncate">{i.label}</span>
          <span className="tnum font-bold">{i.display ?? nf(i.value)}{i.note && <span className="ml-1.5 font-normal text-muted">{i.note}</span>}</span>
          <span className="bar-track col-span-2 h-[7px]"><span className="bar-fill block" style={{ width: `${top > 0 ? Math.max((i.value / top) * 100, 1) : 0}%`, background: i.color ?? SERIES.main }} /></span>
        </li>
      ))}
    </ol>
  )
}

/** Vitórias, empates e derrotas em uma barra só, com a letra e o número dentro de cada trecho. */
export function WDL({ v, e, d }: { v: number | null; e: number | null; d: number | null }) {
  if (v == null || e == null || d == null || v + e + d === 0) return <span className="text-faint">sem V/E/D registrado</span>
  const parts = [{ k: 'V', n: v, c: 'var(--win)', ink: '#0b0d10' }, { k: 'E', n: e, c: 'var(--draw)', ink: '#0b0d10' }, { k: 'D', n: d, c: 'var(--loss)', ink: '#fff' }]
  return (
    <span className="flex h-[1.45rem] min-w-[9rem] gap-[2px] overflow-hidden rounded-[5px]" role="img" aria-label={`${v} vitórias, ${e} empates, ${d} derrotas`}>
      {parts.filter((p) => p.n > 0).map((p) => <span key={p.k} className="narrow grid place-items-center px-1 text-[0.74rem] font-bold tnum" style={{ flex: `${p.n} 0 1.9rem`, background: p.c, color: p.ink }}>{p.n}{p.k}</span>)}
    </span>
  )
}

export interface DumbbellRow { key: string; label: ReactNode; a: number | null; b: number | null; note?: ReactNode }

/** Antes e depois na mesma régua: o ponto vazado é o valor anterior, o cheio é o atual. */
export function Dumbbell({ rows, names, digits = 2, caption }: { rows: DumbbellRow[]; names: [string, string]; digits?: number; caption: string }) {
  const max = niceMax(Math.max(...rows.flatMap((r) => [r.a ?? 0, r.b ?? 0]), 0.1))
  const pos = (v: number) => `${(v / max) * 100}%`
  if (rows.length === 0) return <p className="text-muted">Sem jogadores com números nas duas temporadas.</p>
  return (
    <figure className="m-0">
      <ul className="m-0 mb-3 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[0.82rem] text-muted">
        <li className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: SERIES.other }} />{names[0]}</li>
        <li className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: SERIES.main }} />{names[1]}</li>
      </ul>
      <ol className="m-0 grid list-none gap-3 p-0" aria-label={caption}>
        {rows.map((r) => {
          const up = r.a != null && r.b != null && r.b >= r.a
          return (
            <li key={r.key} className="grid grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)_auto] items-center gap-3 max-sm:grid-cols-[minmax(0,1fr)_auto]">
              <span className="min-w-0 truncate">{r.label}</span>
              <span className="relative h-4 max-sm:order-3 max-sm:col-span-2" role="img" aria-label={`${names[0]}: ${r.a == null ? 'sem registro' : nf(r.a, digits)}; ${names[1]}: ${r.b == null ? 'sem registro' : nf(r.b, digits)}`}>
                <span className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
                {r.a != null && r.b != null && <span className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded" style={{ left: pos(Math.min(r.a, r.b)), width: pos(Math.abs(r.b - r.a)), background: up ? 'color-mix(in oklab, var(--win) 70%, transparent)' : 'color-mix(in oklab, var(--loss) 75%, transparent)' }} />}
                {r.a != null && <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: pos(r.a), borderColor: SERIES.other, background: 'var(--surface)' }} />}
                {r.b != null && <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: pos(r.b), background: SERIES.main, boxShadow: '0 0 0 2px var(--surface)' }} />}
              </span>
              <span className="tnum whitespace-nowrap text-right text-[0.88rem]"><span className="text-muted">{r.a == null ? '—' : nf(r.a, digits)}</span> → <b>{r.b == null ? '—' : nf(r.b, digits)}</b>{r.note && <span className="ml-2">{r.note}</span>}</span>
            </li>
          )
        })}
      </ol>
    </figure>
  )
}
