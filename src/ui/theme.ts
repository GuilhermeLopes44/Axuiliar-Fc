import type { CSSProperties } from 'react'

// A cor do clube manda no tom da interface. Ela entra crua em --club (que tinge as superfícies)
// e clareada em --accent, até ter contraste de leitura sobre o fundo escuro.

const SURFACE = '#13171c'
export const DEFAULT_CLUB = '#3d6fd6'

type RGB = [number, number, number]

export function parseHex(hex: string | null | undefined): RGB | undefined {
  const m = (hex ?? '').trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!m) return undefined
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1]
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB
}

const toHex = (c: RGB) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

export function luminance([r, g, b]: RGB): number {
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

export function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Clareia a cor do clube, sem trocar o matiz, até dar 4,5:1 sobre a superfície. Cinzas e pretos caem no azul padrão. */
export function accentFor(club: string | null | undefined): { club: string; accent: string; ink: string } {
  let rgb = parseHex(club)
  const flat = rgb ? Math.max(...rgb) - Math.min(...rgb) < 24 : true
  if (!rgb || (flat && luminance(rgb) < 0.5)) rgb = parseHex(DEFAULT_CLUB)!
  const base = toHex(rgb)
  const surface = parseHex(SURFACE)!
  let c = rgb
  for (let i = 0; i < 40 && contrast(c, surface) < 4.5; i++) c = c.map((v) => v + (255 - v) * 0.06) as RGB
  return { club: base, accent: toHex(c), ink: luminance(c) > 0.4 ? '#0b0d10' : '#ffffff' }
}

export function themeVars(club: string | null | undefined): CSSProperties {
  const t = accentFor(club)
  return { '--club': t.club, '--accent': t.accent, '--accent-ink': t.ink } as CSSProperties
}

/** Iniciais para o monograma do clube: "Manchester United" → "MU". Não usamos escudos. */
export const monogram = (name: string | null | undefined): string => {
  const words = (name ?? '').replace(/\b(FC|SC|CF|AC|EC|de|do|da|dos|das)\b/gi, ' ').trim().split(/\s+/).filter(Boolean)
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase()
}
