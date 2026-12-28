import { useState } from 'react'

/** Linha de uma medida ao longo das temporadas. Poucos pontos: cada um leva o próprio valor. */
export function TrendChart({ title, points, format }: { title: string; points: { label: string; value: number }[]; format: (v: number) => string }) {
  const [hover, setHover] = useState<number | undefined>()
  const W = 260, H = 150, padX = 40, top = 30, bottom = 28
  const vals = points.map((p) => p.value)
  const min = Math.min(...vals), max = Math.max(...vals)
  const span = max - min || 1
  const x = (i: number) => (points.length === 1 ? W / 2 : padX + (i * (W - 2 * padX)) / (points.length - 1))
  const y = (v: number) => top + (1 - (v - min) / span) * (H - top - bottom)
  return (
    <figure className="m-0">
      <figcaption className="text-sm font-semibold">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 block w-full" role="img" aria-label={`${title}: ${points.map((p) => `${p.label} ${format(p.value)}`).join(', ')}`}>
        <line x1={padX - 14} x2={W - padX + 14} y1={H - bottom} y2={H - bottom} stroke="#d6ddd7" />
        <polyline fill="none" stroke="#257de0" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
        {points.map((p, i) => (
          <g key={p.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(undefined)}>
            <rect x={x(i) - 22} y={0} width={44} height={H} fill="transparent" />
            <circle cx={x(i)} cy={y(p.value)} r={hover === i ? 6 : 4.5} fill="#257de0" stroke="#fff" strokeWidth="2" />
            <text x={x(i)} y={y(p.value) - 10} textAnchor="middle" fontSize="15" fontWeight="700" fill="#16201b" style={{ fontStretch: '72%' }}>{format(p.value)}</text>
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="13" fill="#5a6860">{p.label}</text>
          </g>
        ))}
      </svg>
    </figure>
  )
}

/** Barras a partir do zero: azul para quem subiu, vermelho para quem caiu. O valor escrito carrega o sinal. */
export function DeltaBars({ rows, max }: { rows: { key: string; label: string; detail: string; delta: number }[]; max: number }) {
  const scale = Math.max(max, 1)
  return (
    <ul className="space-y-1">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,1.3fr)_1fr_2.6rem] sm:grid-cols-[15rem_1fr_2.6rem] items-center gap-3" title={`${r.label}: ${r.detail}`}>
          <span className="truncate"><span className="font-semibold">{r.label}</span> <span className="text-sm text-mute">{r.detail}</span></span>
          <span className="relative block h-4">
            <span className="absolute inset-y-0 left-1/2 w-px bg-line" />
            {r.delta !== 0 && (
              <span
                className="absolute inset-y-0.5"
                style={{
                  background: r.delta > 0 ? '#257de0' : '#dc3c3d',
                  width: `${(Math.abs(r.delta) / scale) * 50}%`,
                  ...(r.delta > 0 ? { left: '50%', borderRadius: '0 4px 4px 0' } : { right: '50%', borderRadius: '4px 0 0 4px' }),
                }}
              />
            )}
          </span>
          <span className="tnum text-right font-bold">{r.delta > 0 ? '+' : r.delta < 0 ? '−' : ''}{Math.abs(r.delta)}</span>
        </li>
      ))}
    </ul>
  )
}
