import { TABLE_NAMES, TABLES, headerKey, type Column, type TableName } from './schema'
import { pkOf, type Database, type Row, type Value } from './model'

export interface Issue {
  level: 'erro' | 'aviso'
  code: 'pk' | 'duplicado' | 'obrigatorio' | 'tipo' | 'opcao' | 'referencia' | 'provavel_duplicata' | 'coerencia'
  table: TableName
  id?: string
  column?: string
  message: string
}

const plain = (s: string) => headerKey(s)

/** Números como o usuário digita ou cola: "8,10", "€ 60.625.001", "1.234", "45,5 mi". Texto vazio = null. */
export function parseNumber(raw: unknown, type: 'int' | 'num' | 'money'): number | null | undefined {
  if (raw == null) return null
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : undefined
  let s = String(raw).trim().replace(/[€£$]|R\$|EUR|USD|GBP/gi, '').replace(/\s/g, '')
  if (s === '' || s === '-' || s === '–' || s === '—') return null
  const neg = /^\(.*\)$/.test(s) // (11) em planilha contábil = −11
  if (neg) s = s.slice(1, -1)
  let mult = 1
  const unit = s.match(/(bi|mi|mil|m|k)$/i)
  if (unit && type === 'money') { mult = { bi: 1e9, mi: 1e6, m: 1e6, mil: 1e3, k: 1e3 }[unit[1].toLowerCase()] ?? 1; s = s.slice(0, -unit[1].length) }
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.') // 1.234.567,8
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) && type !== 'num') s = s.replace(/,/g, '') // 1,234,567.8
  else if (mult === 1 && type !== 'num' && /^-?\d{1,3}\.\d{3}$/.test(s)) s = s.replace('.', '') // 1.234 em coluna inteira
  else s = s.replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(s)) return undefined
  const n = Number(s) * mult * (neg ? -1 : 1)
  if (type === 'int' || type === 'money') return Math.abs(n - Math.round(n)) < 1e-9 ? Math.round(n) : type === 'money' ? Math.round(n) : undefined
  return n
}

/** Datas como "2028-04-16", "16/04/2028" ou um Date de planilha → "2028-04-16". */
export function parseDate(raw: unknown): string | null | undefined {
  if (raw == null || raw === '') return null
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? undefined : raw.toISOString().slice(0, 10)
  const s = String(raw).trim()
  if (s === '') return null
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (!m) { const br = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/); if (br) m = [s, br[3], br[2], br[1]] as unknown as RegExpMatchArray }
  if (!m) return undefined
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return undefined
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function coerceCell(col: Column, raw: unknown): { value: Value; error?: string } {
  if (raw == null || (typeof raw === 'string' && raw.trim() === '')) return { value: null }
  switch (col.type) {
    case 'int': case 'num': case 'money': {
      const n = parseNumber(raw, col.type)
      return n === undefined ? { value: null, error: `"${String(raw)}" não é um número válido` } : { value: n }
    }
    case 'bool01': {
      const k = plain(String(raw))
      if (['1', 'sim', 'true', 's', 'x'].includes(k)) return { value: 1 }
      if (['0', 'nao', 'false', 'n'].includes(k)) return { value: 0 }
      return { value: null, error: `"${String(raw)}" deveria ser 0 ou 1` }
    }
    case 'date': {
      const d = parseDate(raw)
      return d === undefined ? { value: null, error: `"${String(raw)}" não é uma data (use AAAA-MM-DD)` } : { value: d }
    }
    case 'enum': {
      const hit = col.options?.find((o) => plain(o) === plain(String(raw)))
      return hit ? { value: hit } : { value: String(raw).trim(), error: `"${String(raw)}" não está entre: ${col.options?.join(', ')}` }
    }
    default:
      return { value: String(raw).trim() }
  }
}

/** Converte uma linha vinda de arquivo ou formulário para os tipos do esquema, sem inventar nada. */
export function coerceRow(table: TableName, raw: Record<string, unknown>): { row: Row; errors: { column: string; message: string }[] } {
  const row: Row = {}
  const errors: { column: string; message: string }[] = []
  for (const col of TABLES[table].columns) {
    const { value, error } = coerceCell(col, raw[col.name])
    row[col.name] = value
    if (error) errors.push({ column: col.name, message: error })
    else if (col.required && value == null) errors.push({ column: col.name, message: 'campo obrigatório vazio' })
  }
  return { row, errors }
}

const n = (v: Value | undefined): number | undefined => (typeof v === 'number' ? v : undefined)

/** Regras entre colunas da mesma linha. Só acusa quando todos os números envolvidos são conhecidos. */
function coherence(table: TableName, r: Row): string[] {
  const out: string[] = []
  if (table === 'partidas') {
    const gp = n(r.gols_pro), gc = n(r.gols_contra), pp = n(r.penaltis_pro), pc = n(r.penaltis_contra)
    const scored = gp !== undefined && gc !== undefined
    const res = r.resultado, q = r.qualidade_placar
    if (gp !== undefined && gc !== undefined && res) {
      const expected = gp > gc ? 'V' : gp < gc ? 'D' : 'E'
      if (res !== expected) out.push(`resultado ${res} não bate com o placar ${gp}–${gc}`)
    }
    if (q === 'Sem placar' && scored) out.push('marcada como "Sem placar", mas tem placar')
    if (q && q !== 'Sem placar' && !scored) out.push(`marcada como "${q}", mas falta o placar`)
    if ((pp === undefined) !== (pc === undefined)) out.push('pênaltis informados só de um lado')
    if (pp !== undefined && pc !== undefined && scored && gp !== gc) out.push('há pênaltis, mas o tempo de jogo não terminou empatado')
  }
  if (table === 'campanhas' || table === 'classificacao' || table === 'boletins') {
    const j = n(r.jogos), v = n(r.vitorias), e = n(r.empates), d = n(r.derrotas), p = n(r.pontos)
    if (j !== undefined && v !== undefined && e !== undefined && d !== undefined && v + e + d !== j) out.push(`V+E+D (${v + e + d}) diferente de jogos (${j})`)
    if (table !== 'campanhas' && v !== undefined && e !== undefined && p !== undefined && 3 * v + e !== p) out.push(`pontos (${p}) diferente de 3V+E (${3 * v + e})`)
  }
  if (table === 'temporadas') {
    const j = n(r.j_gestao), v = n(r.v_gestao), e = n(r.e_gestao), d = n(r.d_gestao)
    if (j !== undefined && v !== undefined && e !== undefined && d !== undefined && v + e + d !== j) out.push(`gestão: V+E+D (${v + e + d}) diferente de jogos (${j})`)
  }
  const nota = n(r.nota)
  if (table === 'notas' && nota !== undefined && (nota < 0 || nota > 10)) out.push(`nota ${nota} fora de 0 a 10`)
  if (table === 'elenco') for (const k of ['overall_base', 'overall_exibido', 'potencial']) {
    const v = n(r[k])
    if (v !== undefined && (v < 1 || v > 99)) out.push(`${k} ${v} fora de 1 a 99`)
  }
  for (const col of TABLES[table].columns) {
    const v = n(r[col.name])
    if (v !== undefined && v < 0 && col.type !== 'num') out.push(`${col.label} negativo (${v})`)
  }
  return out
}

/** Verifica o banco inteiro: chaves, tipos, opções, referências, duplicatas prováveis e coerência dos números. */
export function checkDb(db: Database): Issue[] {
  const issues: Issue[] = []
  const ids = Object.fromEntries(TABLE_NAMES.map((t) => [t, new Set((db[t] ?? []).map((r) => pkOf(t, r)))])) as Record<TableName, Set<string>>
  for (const t of TABLE_NAMES) {
    const def = TABLES[t]
    const seen = new Set<string>()
    const natural = new Map<string, string>()
    for (const r of db[t] ?? []) {
      const id = pkOf(t, r)
      if (!id) { issues.push({ level: 'erro', code: 'pk', table: t, message: `linha sem ${def.pk}` }); continue }
      if (seen.has(id)) issues.push({ level: 'erro', code: 'duplicado', table: t, id, message: `${def.pk} repetido` })
      seen.add(id)
      for (const col of def.columns) {
        const v = r[col.name] ?? null
        if (v == null) { if (col.required) issues.push({ level: 'erro', code: 'obrigatorio', table: t, id, column: col.name, message: `${col.label} é obrigatório` }); continue }
        const numeric = col.type === 'int' || col.type === 'num' || col.type === 'money' || col.type === 'bool01'
        if (numeric !== (typeof v === 'number')) issues.push({ level: 'erro', code: 'tipo', table: t, id, column: col.name, message: `${col.label} deveria ser ${numeric ? 'número' : 'texto'}` })
        if (col.type === 'enum' && !col.options?.includes(String(v))) issues.push({ level: 'erro', code: 'opcao', table: t, id, column: col.name, message: `${col.label}: "${v}" não é uma opção válida` })
        if (col.ref && !ids[col.ref].has(String(v))) issues.push({ level: 'erro', code: 'referencia', table: t, id, column: col.name, message: `${col.label} aponta para "${v}", que não existe em ${TABLES[col.ref].label}` })
      }
      if (def.natural && def.natural.every((k) => r[k] != null)) {
        const key = def.natural.map((k) => plain(String(r[k]))).join('|')
        const other = natural.get(key)
        if (other) issues.push({ level: 'aviso', code: 'provavel_duplicata', table: t, id, message: `mesmo ${def.natural.join(' + ')} de ${other}` })
        else natural.set(key, id)
      }
      for (const message of coherence(t, r)) issues.push({ level: 'aviso', code: 'coerencia', table: t, id, message })
    }
  }
  return issues
}

export const errorsOf = (issues: Issue[]) => issues.filter((i) => i.level === 'erro')
