import { useMemo, useState } from 'react'
import type { Career, Player, Season } from '../domain/types'
import { potOf, type Analysis } from '../domain/analysis'
import { LINE_NAME, POS_LINE, type Line } from '../domain/positions'
import { money, nameKey, num } from '../domain/format'
import { knownPlayers, useStore } from '../store'
import { Empty, Positions } from '../components/ui'
import { PlayerForm, STATUS_NAME } from '../components/PlayerForm'
import { ImportDialog } from '../components/ImportDialog'
import { ask } from '../components/confirm'

type SortKey = 'name' | 'pos' | 'age' | 'ovr' | 'pot' | 'value' | 'wage' | 'contract' | 'apps' | 'goals' | 'assists' | 'rating'
const LINE_ORDER: Record<Line, number> = { GOL: 0, DEF: 1, MEI: 2, ATA: 3 }

const sortValue = (p: Player, k: SortKey): number | string => {
  switch (k) {
    case 'name': return nameKey(p.name)
    case 'pos': return LINE_ORDER[POS_LINE[p.positions[0]]] * 100 - p.ovr
    case 'age': return p.age
    case 'ovr': return p.ovr
    case 'pot': return potOf(p)
    case 'value': return p.value ?? -1
    case 'wage': return p.wage ?? -1
    case 'contract': return p.contractEnd ?? 9999
    case 'apps': return p.stats?.apps ?? -1
    case 'goals': return p.stats?.goals ?? -1
    case 'assists': return p.stats?.assists ?? -1
    case 'rating': return p.stats?.avgRating ?? -1
  }
}

export function Squad({ career, season, analysis }: { career: Career; season: Season; analysis: Analysis }) {
  const { savePlayer, removePlayer, importPlayers } = useStore()
  const [editing, setEditing] = useState<Player | 'new' | undefined>()
  const [importing, setImporting] = useState(false)
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'pos', desc: false })
  const [line, setLine] = useState<Line | ''>('')
  const [query, setQuery] = useState('')

  const xi = useMemo(() => new Set(analysis.xi.picks.map((k) => k.player?.id)), [analysis])
  const second = useMemo(() => new Set(analysis.second.picks.map((k) => k.player?.id)), [analysis])
  const rows = useMemo(() => {
    const q = nameKey(query)
    const list = season.players.filter((p) => (!line || POS_LINE[p.positions[0]] === line) && (!q || nameKey(p.name).includes(q)))
    return list.sort((a, b) => {
      const x = sortValue(a, sort.key), y = sortValue(b, sort.key)
      const c = x < y ? -1 : x > y ? 1 : 0
      return sort.desc ? -c : c
    })
  }, [season.players, sort, line, query])

  const th = (key: SortKey, label: string, numeric = true) => (
    <th className={numeric ? 'num' : ''} aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : undefined}>
      <button onClick={() => setSort({ key, desc: sort.key === key ? !sort.desc : numeric })}>{label}{sort.key === key ? (sort.desc ? ' ↓' : ' ↑') : ''}</button>
    </th>
  )
  const cur = career.currency

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1>Elenco {season.label}</h1>
          <p className="mt-1 text-mute">{season.players.length} jogadores cadastrados. Toque em um jogador para editar.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={() => setImporting(true)}>Importar planilha</button>
          <button className="btn btn-primary" onClick={() => setEditing('new')}>Adicionar jogador</button>
        </div>
      </div>

      {season.players.length === 0 ? (
        <div className="mt-6">
          <Empty title="Nenhum jogador nesta temporada">
            Cole o elenco de uma planilha em Importar planilha, ou cadastre um a um em Adicionar jogador.
          </Empty>
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap gap-2">
            <input className="input max-w-56" placeholder="Buscar por nome" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar por nome" />
            <select className="input w-auto" value={line} onChange={(e) => setLine(e.target.value as Line | '')} aria-label="Filtrar por setor">
              <option value="">Todos os setores</option>
              {(Object.keys(LINE_NAME) as Line[]).map((l) => <option key={l} value={l}>{LINE_NAME[l]}</option>)}
            </select>
          </div>
          <div className="card mt-3 overflow-x-auto">
            <table className="grid-table">
              <thead>
                <tr>
                  {th('name', 'Jogador', false)}{th('pos', 'Posições', false)}{th('age', 'Idade')}{th('ovr', 'GER')}{th('pot', 'Pot.')}
                  {th('value', 'Valor')}{th('wage', 'Salário')}{th('contract', 'Contrato')}{th('apps', 'J')}{th('goals', 'G')}{th('assists', 'A')}{th('rating', 'Nota')}
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const tag = p.status !== 'elenco' ? STATUS_NAME[p.status] : xi.has(p.id) ? 'Titular' : second.has(p.id) ? 'Reserva imediato' : ''
                  const expiring = p.contractEnd != null && p.contractEnd <= season.endYear
                  return (
                    <tr key={p.id} className="cursor-pointer" onClick={() => setEditing(p)}>
                      <td>
                        <button className="cursor-pointer text-left font-semibold" onClick={(e) => { e.stopPropagation(); setEditing(p) }}>{p.name}</button>
                        {tag && <div className="text-xs text-mute">{tag}</div>}
                      </td>
                      <td><Positions list={p.positions} /></td>
                      <td className="num">{p.age}</td>
                      <td className="num">
                        <span className="figure text-lg">{p.ovr}</span>
                        {p.dynOvr != null && p.dynOvr !== p.ovr && <span className="ml-1 text-xs text-mute" title="GER dinâmico">({p.dynOvr})</span>}
                      </td>
                      <td className="num">{p.potMax ? `${p.pot}–${p.potMax}` : p.pot}</td>
                      <td className="num">{money(p.value, cur)}</td>
                      <td className="num">{money(p.wage, cur)}</td>
                      <td className={`num ${expiring ? 'font-bold' : ''}`} title={expiring ? 'Acaba ao fim desta temporada' : undefined}>{p.contractEnd ?? '–'}{expiring ? ' !' : ''}</td>
                      <td className="num">{num(p.stats?.apps)}</td>
                      <td className="num">{num(p.stats?.goals)}</td>
                      <td className="num">{num(p.stats?.assists)}</td>
                      <td className="num">{num(p.stats?.avgRating, 2)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {editing && (
        <PlayerForm
          player={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(undefined)}
          onSave={(p) => { savePlayer(p); setEditing(undefined) }}
          onDelete={editing === 'new' ? undefined : async () => { if (await ask(`Remover ${editing.name} desta temporada?`, 'Remover')) { removePlayer(editing.id); setEditing(undefined) } }}
        />
      )}
      {importing && (
        <ImportDialog
          known={knownPlayers(career)} hasPlayers={season.players.length > 0}
          onClose={() => setImporting(false)}
          onImport={(players, mode) => { importPlayers(players, mode); setImporting(false) }}
        />
      )}
    </>
  )
}
