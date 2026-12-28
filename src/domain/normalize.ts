import type { Career, Player, Season } from './types'
import { DEFAULT_FORMATION, FORMATIONS } from './formations'
import { ALL_POS } from './positions'
import { endYearOf, uid } from './format'

// Dados que vêm de fora (arquivo, nuvem, edição à mão) podem chegar incompletos.
// Aqui eles ganham os campos que faltam para o app nunca quebrar ao abrir.

type Loose = Record<string, unknown>
const str = (v: unknown, d: string): string => (typeof v === 'string' && v ? v : d)
const numOr = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

function player(raw: Loose): Player | undefined {
  if (typeof raw?.name !== 'string' || !raw.name) return undefined
  const positions = list<string>(raw.positions).filter((p): p is Player['positions'][number] => (ALL_POS as string[]).includes(p))
  const ovr = numOr(raw.ovr, 0)
  const status = ['elenco', 'emprestadoPraNos', 'emprestadoFora', 'base'].includes(raw.status as string) ? (raw.status as Player['status']) : 'elenco'
  return { ...(raw as unknown as Player), id: str(raw.id, uid()), positions: positions.length ? positions : ['CM'], age: numOr(raw.age, 0), ovr, pot: numOr(raw.pot, ovr), status }
}

function season(raw: Loose): Season | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const label = str(raw.label, '')
  if (!label) return undefined
  return {
    ...(raw as unknown as Season),
    id: str(raw.id, uid()),
    label,
    endYear: numOr(raw.endYear, endYearOf(label)),
    formation: typeof raw.formation === 'string' && raw.formation in FORMATIONS ? raw.formation : DEFAULT_FORMATION,
    players: list<Loose>(raw.players).flatMap((p) => player(p) ?? []),
    competitions: list(raw.competitions),
    transfers: list(raw.transfers),
    targets: list(raw.targets),
  }
}

/** Devolve uma carreira completa, ou undefined se o objeto não for uma carreira. */
export function normalizeCareer(raw: unknown): Career | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Loose
  if (typeof r.id !== 'string' || !Array.isArray(r.seasons)) return undefined
  const seasons = list<Loose>(r.seasons).flatMap((s) => season(s) ?? []).sort((a, b) => a.endYear - b.endYear)
  if (seasons.length === 0) return undefined
  const now = new Date().toISOString()
  const club = str(r.club, str(r.name, 'Meu clube'))
  return {
    ...(raw as Career),
    id: r.id,
    name: str(r.name, club),
    club,
    game: str(r.game, 'EA SPORTS FC 27'),
    currency: str(r.currency, '€'),
    color: /^#[0-9a-f]{6}$/i.test(str(r.color, '')) ? (r.color as string) : '#c8102e',
    seasons,
    createdAt: str(r.createdAt, now),
    updatedAt: str(r.updatedAt, now),
  }
}
