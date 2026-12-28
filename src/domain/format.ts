/** 45_500_000 → "€45,5 mi" · 120_000 → "€120 mil". */
export function money(v: number | undefined, currency = '€'): string {
  if (v == null || Number.isNaN(v)) return '–'
  const abs = Math.abs(v)
  const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: Math.abs(n) < 100 ? 1 : 0 })
  if (abs >= 1e9) return `${currency}${fmt(v / 1e9)} bi`
  if (abs >= 1e6) return `${currency}${fmt(v / 1e6)} mi`
  if (abs >= 1e3) return `${currency}${fmt(v / 1e3)} mil`
  return `${currency}${fmt(v)}`
}

/** Aceita "€45.5M", "45,5 mi", "120K", "1.200.000", "£85m". */
export function parseMoney(raw: string | undefined): number | undefined {
  if (!raw) return undefined
  let s = raw.toLowerCase().replace(/[€£$]|r\$|eur|usd|gbp/g, '').trim()
  if (!s) return undefined
  let mult = 1
  const m = s.match(/(bi|b|milh[õo]es|mi|m|mil|k)\.?$/)
  if (m) {
    const u = m[1]
    mult = u === 'bi' || u === 'b' ? 1e9 : u === 'mil' || u === 'k' ? 1e3 : 1e6
    s = s.slice(0, -m[0].length).trim()
  }
  s = s.replace(/\s/g, '')
  if (mult > 1) {
    s = s.replace(',', '.') // com sufixo, vírgula e ponto são decimais
  } else if (/^\d{1,3}([.,]\d{3})+$/.test(s)) {
    s = s.replace(/[.,]/g, '') // separador de milhar
  } else {
    s = s.replace(',', '.')
  }
  const n = Number(s)
  return Number.isFinite(n) ? Math.round(n * mult) : undefined
}

export const num = (v: number | undefined, digits = 0): string =>
  v == null || Number.isNaN(v) ? '–' : v.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const signed = (v: number, digits = 0): string => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const uid = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

/** Chave para reconhecer o mesmo jogador entre importações: sem acento, caixa ou pontuação. */
export const nameKey = (name: string): string =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** "2026/27" → 2027 · "2027-2028" → 2028 · "2027" → 2027. */
export function endYearOf(label: string): number {
  const m = label.match(/(\d{4})\D+(\d{2,4})/)
  if (m) {
    const start = Number(m[1])
    const end = m[2].length === 4 ? Number(m[2]) : Math.floor(start / 100) * 100 + Number(m[2])
    return end < start ? end + 100 : end
  }
  const y = label.match(/\d{4}/)
  return y ? Number(y[0]) : new Date().getFullYear() + 1
}

export function nextLabel(label: string): string {
  const end = endYearOf(label)
  return `${end}/${String((end + 1) % 100).padStart(2, '0')}`
}
