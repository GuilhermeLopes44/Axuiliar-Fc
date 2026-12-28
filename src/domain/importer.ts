import type { Level, Player, PlayerStatus, SquadRole } from './types'
import { parsePositions } from './positions'
import { nameKey, parseMoney, uid } from './format'

/** Campos que a importação entende. */
export type Field =
  | 'name' | 'number' | 'age' | 'nationality' | 'positions' | 'positions2' | 'foot' | 'ovr' | 'dynOvr' | 'pot'
  | 'value' | 'wage' | 'contractEnd' | 'releaseClause' | 'squadRole' | 'squadRank' | 'growthProfile' | 'roles'
  | 'form' | 'morale' | 'fitness' | 'status' | 'apps' | 'minutes' | 'goals' | 'assists' | 'cleanSheets'
  | 'avgRating' | 'yellow' | 'red' | 'notes'

export const FIELD_LABEL: Record<Field, string> = {
  name: 'Nome', number: 'Número', age: 'Idade', nationality: 'Nacionalidade', positions: 'Posições',
  positions2: 'Posições secundárias', foot: 'Pé', ovr: 'GER', dynOvr: 'GER dinâmico', pot: 'Potencial',
  value: 'Valor', wage: 'Salário', contractEnd: 'Fim do contrato', releaseClause: 'Cláusula de rescisão',
  squadRole: 'Papel no elenco', squadRank: 'Classificação de elenco', growthProfile: 'Perfil de crescimento',
  roles: 'Funções', form: 'Forma', morale: 'Moral', fitness: 'Preparo físico', status: 'Situação',
  apps: 'Jogos', minutes: 'Minutos', goals: 'Gols', assists: 'Assistências', cleanSheets: 'Jogos sem sofrer gol',
  avgRating: 'Nota média', yellow: 'Amarelos', red: 'Vermelhos', notes: 'Observações',
}

// Cabeçalhos reconhecidos (já normalizados: minúsculas, sem acento).
const HEADERS: [Field, string[]][] = [
  ['name', ['nome', 'jogador', 'name', 'player', 'atleta']],
  ['number', ['numero', 'n', 'no', 'camisa', 'number', 'kit', 'kit number', 'jersey']],
  ['age', ['idade', 'age']],
  ['nationality', ['nacionalidade', 'pais', 'nation', 'nationality', 'country', 'nac']],
  ['positions2', ['posicoes secundarias', 'posicao secundaria', 'pos secundarias', 'secundarias', 'alt positions', 'alternative positions', 'secondary positions', 'outras posicoes']],
  ['positions', ['posicoes', 'posicao', 'pos', 'position', 'positions', 'best position', 'posicao principal']],
  ['foot', ['pe', 'pe preferido', 'pe bom', 'foot', 'preferred foot']],
  ['dynOvr', ['ger dinamico', 'geral dinamico', 'dynamic ovr', 'ovr dinamico', 'dyn ovr', 'dinamico']],
  ['ovr', ['ger', 'geral', 'ovr', 'overall', 'rating', 'ger base', 'base ovr', 'ova']],
  ['pot', ['pot', 'potencial', 'potential', 'pot.']],
  ['value', ['valor', 'value', 'valor de mercado', 'market value', 'xtv', 'preco']],
  ['wage', ['salario', 'wage', 'salary', 'salario semanal', 'weekly wage']],
  ['contractEnd', ['contrato', 'fim do contrato', 'contract', 'contract end', 'contract until', 'contrato ate', 'vencimento', 'termino do contrato', 'ate']],
  ['releaseClause', ['clausula', 'clausula de rescisao', 'release clause', 'multa']],
  ['squadRole', ['papel', 'papel no elenco', 'squad role', 'role in squad', 'status no elenco', 'funcao no elenco']],
  ['squadRank', ['classificacao de elenco', 'squad rank', 'rank', 'classificacao']],
  ['growthProfile', ['perfil de crescimento', 'growth profile', 'crescimento', 'perfil']],
  ['roles', ['funcoes', 'funcao', 'roles', 'role', 'player roles']],
  ['form', ['forma', 'form', 'fase']],
  ['morale', ['moral', 'morale']],
  ['fitness', ['preparo fisico', 'fisico', 'fitness', 'match fitness', 'condicao fisica', 'preparo']],
  ['status', ['situacao', 'status', 'emprestimo', 'loan']],
  ['apps', ['jogos', 'partidas', 'apps', 'appearances', 'j', 'pj', 'games', 'matches']],
  ['minutes', ['minutos', 'minutes', 'min', 'mins']],
  ['goals', ['gols', 'goals', 'g']],
  ['assists', ['assistencias', 'assists', 'a', 'ast', 'assist']],
  ['cleanSheets', ['jogos sem sofrer gol', 'sem sofrer gol', 'clean sheets', 'cs', 'sg']],
  ['avgRating', ['nota', 'nota media', 'media', 'avg rating', 'average rating', 'avg', 'match rating']],
  ['yellow', ['amarelos', 'cartoes amarelos', 'yellow', 'yellow cards', 'ca']],
  ['red', ['vermelhos', 'cartoes vermelhos', 'red', 'red cards', 'cv']],
  ['notes', ['observacoes', 'obs', 'notas', 'notes', 'comentario']],
]

export interface ParsedTable {
  headers: string[]
  rows: string[][]
}

/** Lê texto colado de planilha: detecta tabulação, ponto e vírgula ou vírgula e respeita aspas. */
export function parseTable(text: string): ParsedTable {
  const clean = text.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '')
  const first = clean.split('\n').find((l) => l.trim()) ?? ''
  const count = (ch: string) => first.split(ch).length - 1
  const delim = count('\t') > 0 ? '\t' : count(';') > count(',') ? ';' : ','

  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === delim) { row.push(cell.trim()); cell = '' }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  row.push(cell.trim())
  rows.push(row)
  const filled = rows.filter((r) => r.some((c) => c !== ''))
  return { headers: filled[0] ?? [], rows: filled.slice(1) }
}

/** Para cada coluna, o campo que o cabeçalho parece indicar. */
export function guessMapping(headers: string[]): (Field | undefined)[] {
  const used = new Set<Field>()
  return headers.map((h) => {
    const key = nameKey(h)
    for (const [field, names] of HEADERS) {
      if (!used.has(field) && names.includes(key)) { used.add(field); return field }
    }
    return undefined
  })
}

const int = (s: string | undefined): number | undefined => {
  if (!s) return undefined
  const n = parseInt(s.replace(/[^\d-]/g, ''), 10)
  return Number.isFinite(n) ? n : undefined
}
const dec = (s: string | undefined): number | undefined => {
  if (!s) return undefined
  const n = Number(s.replace(',', '.').replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : undefined
}

function level(s: string | undefined): Level | undefined {
  if (!s) return undefined
  const n = int(s)
  if (n != null && n >= 1 && n <= 5 && /^\d$/.test(s.trim())) return n as Level
  const k = nameKey(s)
  if (/(excelente|otim|pico|peak|excellent|muito feliz|very happy|em chamas|on fire)/.test(k)) return 5
  if (/(muito ruim|pessim|very poor|very bad|furioso|inapto|unfit|muito infeliz|esgotado)/.test(k)) return 1
  if (/(ruim|mal|ma |baix|poor|bad|low|infeliz|unhappy|cansado|tired)/.test(k)) return 2
  if (/(bo[am]|good|feliz|happy|alt[ao]|high|pronto|fit)/.test(k)) return 4
  if (/(ok|normal|regular|medi|neutr|content|average|razoavel)/.test(k)) return 3
  return undefined
}

function squadRole(s: string | undefined): SquadRole | undefined {
  if (!s) return undefined
  const k = nameKey(s)
  if (/crucial/.test(k)) return 'crucial'
  if (/import/.test(k)) return 'importante'
  if (/(rod|rota)/.test(k)) return 'rodizio'
  if (/(espor|spor)/.test(k)) return 'esporadico'
  if (/(promes|prospect|futur)/.test(k)) return 'promessa'
  return undefined
}

function status(s: string | undefined): PlayerStatus | undefined {
  if (!s) return undefined
  const k = nameKey(s)
  if (/(base|academ|youth|juvenil)/.test(k)) return 'base'
  if (/(fora|saida|out|emprestado para|loaned out)/.test(k)) return 'emprestadoFora'
  if (/(emprest|loan)/.test(k)) return 'emprestadoPraNos'
  if (/(elenco|squad|principal|sim|nao)/.test(k)) return 'elenco'
  return undefined
}

function year(s: string | undefined): number | undefined {
  const m = s?.match(/(19|20)\d{2}/)
  return m ? Number(m[0]) : undefined
}

export interface ImportResult {
  players: Player[]
  skipped: number
}

/**
 * Converte as linhas em jogadores. `known` liga nomes já existentes na carreira ao id deles,
 * para que o jogador importado continue sendo o mesmo entre temporadas.
 */
export function rowsToPlayers(table: ParsedTable, mapping: (Field | undefined)[], known: Map<string, string> = new Map()): ImportResult {
  const players: Player[] = []
  let skipped = 0
  for (const row of table.rows) {
    const get = (f: Field): string | undefined => {
      const i = mapping.indexOf(f)
      const v = i >= 0 ? row[i] : undefined
      return v === '' ? undefined : v
    }
    const name = get('name')
    const ovr = int(get('ovr'))
    if (!name || ovr == null) { skipped++; continue }
    const positions = parsePositions([get('positions'), get('positions2')].filter(Boolean).join(' '))
    const potRaw = get('pot')
    const range = potRaw?.match(/(\d{2})\D+(\d{2})/)
    const pot = range ? Number(range[1]) : int(potRaw) ?? ovr
    const foot = get('foot') ? nameKey(get('foot')!) : undefined
    const stats = {
      apps: int(get('apps')), minutes: int(get('minutes')), goals: int(get('goals')), assists: int(get('assists')),
      cleanSheets: int(get('cleanSheets')), avgRating: dec(get('avgRating')), yellow: int(get('yellow')), red: int(get('red')),
    }
    const hasStats = Object.values(stats).some((v) => v != null)
    players.push({
      id: known.get(nameKey(name)) ?? uid(),
      name,
      number: int(get('number')),
      age: int(get('age')) ?? 0,
      nationality: get('nationality'),
      positions: positions.length ? positions : ['CM'],
      foot: foot ? (/^(e|l|esq|left|canhoto)/.test(foot) ? 'E' : /^(a|amb|both)/.test(foot) ? 'A' : 'D') : undefined,
      ovr,
      dynOvr: int(get('dynOvr')),
      pot: Math.max(pot, range ? pot : ovr),
      potMax: range ? Number(range[2]) : undefined,
      value: parseMoney(get('value')),
      wage: parseMoney(get('wage')),
      contractEnd: year(get('contractEnd')),
      releaseClause: parseMoney(get('releaseClause')),
      squadRole: squadRole(get('squadRole')),
      squadRank: get('squadRank'),
      growthProfile: get('growthProfile'),
      roles: get('roles'),
      form: level(get('form')),
      morale: level(get('morale')),
      fitness: level(get('fitness')),
      status: status(get('status')) ?? 'elenco',
      stats: hasStats ? stats : undefined,
      notes: get('notes'),
    })
  }
  return { players, skipped }
}
