import { useEffect, type ReactNode } from 'react'
import type { HealthLevel, Severity } from '../domain/analysis'
import { LEVEL_NAME } from '../domain/analysis'
import type { Pos } from '../domain/types'
import { POS_LABEL, POS_NAME } from '../domain/positions'

export const LEVEL_COLOR: Record<HealthLevel, string> = { critico: '#dc3c3d', atencao: '#fbb315', ok: '#8a968f', forte: '#0aac23' }
const SEV_COLOR: Record<Severity, string> = { critico: '#dc3c3d', atencao: '#fbb315', info: '#8a968f' }

/** Ícone de estado: a forma muda junto com a cor, para não depender só dela. */
export function StatusIcon({ kind, size = 16 }: { kind: HealthLevel | Severity; size?: number }) {
  const color = kind in LEVEL_COLOR ? LEVEL_COLOR[kind as HealthLevel] : SEV_COLOR[kind as Severity]
  const dark = kind === 'atencao' ? '#16201b' : '#fff'
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden className="shrink-0">
      {kind === 'critico' && (<><path d="M8 1 15.5 14.5H.5Z" fill={color} /><path d="M8 6v4M8 12v.5" stroke={dark} strokeWidth="1.6" strokeLinecap="round" /></>)}
      {kind === 'atencao' && (<><circle cx="8" cy="8" r="7" fill={color} /><path d="M8 4v5M8 11.5v.5" stroke={dark} strokeWidth="1.6" strokeLinecap="round" /></>)}
      {kind === 'ok' && (<><circle cx="8" cy="8" r="7" fill={color} /><path d="M5 8h6" stroke={dark} strokeWidth="1.6" strokeLinecap="round" /></>)}
      {kind === 'info' && (<><circle cx="8" cy="8" r="7" fill={color} /><path d="M8 7v4.5M8 4.5V5" stroke={dark} strokeWidth="1.6" strokeLinecap="round" /></>)}
      {kind === 'forte' && (<><circle cx="8" cy="8" r="7" fill={color} /><path d="m4.8 8.2 2.2 2.2 4.2-4.6" stroke={dark} strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>)}
    </svg>
  )
}

export function HealthBadge({ level, health }: { level: HealthLevel; health?: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold">
      <StatusIcon kind={level} />
      {LEVEL_NAME[level]}
      {health != null && <span className="tnum font-normal text-mute">{health}</span>}
    </span>
  )
}

export function PosTag({ pos, main = true }: { pos: Pos; main?: boolean }) {
  return (
    <span title={POS_NAME[pos]} className={`narrow inline-block h-fit min-w-9 shrink-0 self-start rounded px-1.5 py-0.5 text-center text-xs font-bold ${main ? 'bg-ink text-white' : 'border border-line text-mute'}`}>
      {POS_LABEL[pos]}
    </span>
  )
}

export function Positions({ list }: { list: Pos[] }) {
  return <span className="inline-flex flex-wrap gap-1">{list.map((p, i) => <PosTag key={p} pos={p} main={i === 0} />)}</span>
}

export function Card({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2>{title}</h2>
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  )
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div>
      <div className="text-sm text-mute">{label}</div>
      <div className="figure mt-1 text-3xl">{value}</div>
      {hint && <div className="mt-1 text-sm text-mute">{hint}</div>}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line px-6 py-10 text-center">
      <h3>{title}</h3>
      {children && <div className="mx-auto mt-2 max-w-md text-mute">{children}</div>}
    </div>
  )
}

export function Field({ label, children, hint, className = '' }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-mute">{hint}</span>}
    </label>
  )
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/50 p-3 sm:p-8" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal aria-label={title} className={`card w-full ${wide ? 'max-w-5xl' : 'max-w-2xl'} shadow-xl`}>
        <header className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2>{title}</h2>
          <button className="btn btn-ghost" onClick={onClose} aria-label="Fechar">Fechar</button>
        </header>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

/** Campo numérico que aceita vazio. */
export function NumInput({ value, onChange, ...rest }: { value: number | undefined; onChange: (v: number | undefined) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <input
      className="input tnum" inputMode="decimal" value={value ?? ''} {...rest}
      onChange={(e) => {
        const v = e.target.value.replace(',', '.')
        onChange(v === '' || Number.isNaN(Number(v)) ? undefined : Number(v))
      }}
    />
  )
}
