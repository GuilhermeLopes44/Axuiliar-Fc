import { useState } from 'react'
import type { Level, Player, PlayerStatus, Pos, SquadRole } from '../domain/types'
import { ALL_POS, POS_LABEL } from '../domain/positions'
import { uid } from '../domain/format'
import { Field, Modal, NumInput } from './ui'

const LEVELS: [Level, string][] = [[5, 'Excelente'], [4, 'Boa'], [3, 'Normal'], [2, 'Ruim'], [1, 'Muito ruim']]
export const STATUS_NAME: Record<PlayerStatus, string> = { elenco: 'Elenco principal', emprestadoPraNos: 'Emprestado para nós', emprestadoFora: 'Emprestado a outro clube', base: 'Base' }
export const ROLE_NAME: Record<SquadRole, string> = { crucial: 'Crucial', importante: 'Importante', rodizio: 'Rodízio', esporadico: 'Esporádico', promessa: 'Promessa' }

const blank = (): Player => ({ id: uid(), name: '', age: 24, positions: ['CM'], ovr: 75, pot: 78, status: 'elenco' })

export function PlayerForm({ player, onSave, onDelete, onClose }: { player?: Player; onSave: (p: Player) => void; onDelete?: () => void; onClose: () => void }) {
  const [p, setP] = useState<Player>(player ?? blank)
  const set = <K extends keyof Player>(k: K, v: Player[K]) => setP((x) => ({ ...x, [k]: v }))
  const stat = (k: keyof NonNullable<Player['stats']>, v: number | undefined) => setP((x) => ({ ...x, stats: { ...x.stats, [k]: v } }))
  const toggle = (pos: Pos) =>
    set('positions', p.positions.includes(pos) ? (p.positions.length > 1 ? p.positions.filter((x) => x !== pos) : p.positions) : [...p.positions, pos].slice(0, 7))
  const level = (k: 'form' | 'morale' | 'fitness', label: string) => (
    <Field label={label}>
      <select className="input" value={p[k] ?? ''} onChange={(e) => set(k, e.target.value ? (Number(e.target.value) as Level) : undefined)}>
        <option value="">Não informado</option>
        {LEVELS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
    </Field>
  )

  return (
    <Modal title={player ? `Editar ${player.name}` : 'Novo jogador'} onClose={onClose} wide>
      <form
        className="space-y-6"
        onSubmit={(e) => { e.preventDefault(); onSave({ ...p, name: p.name.trim(), pot: Math.max(p.pot, p.potMax ? 0 : p.ovr) }) }}
      >
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Nome" className="sm:col-span-2"><input className="input" required autoFocus value={p.name} onChange={(e) => set('name', e.target.value)} /></Field>
          <Field label="Idade"><NumInput required value={p.age} onChange={(v) => set('age', v ?? 0)} /></Field>
          <Field label="Número"><NumInput value={p.number} onChange={(v) => set('number', v)} /></Field>
        </div>

        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Posições</legend>
          <p className="mb-2 text-xs text-mute">A primeira marcada é a principal. Até 7 no FC 27. Toque na principal atual para trocá-la.</p>
          <div className="flex flex-wrap gap-1.5">
            {ALL_POS.map((pos) => {
              const i = p.positions.indexOf(pos)
              return (
                <button
                  type="button" key={pos} onClick={() => toggle(pos)} aria-pressed={i >= 0}
                  className={`narrow cursor-pointer rounded-md border px-2.5 py-1.5 text-sm font-bold ${i === 0 ? 'border-ink bg-ink text-white' : i > 0 ? 'border-ink bg-white' : 'border-line bg-white text-mute'}`}
                >
                  {POS_LABEL[pos]}
                </button>
              )
            })}
          </div>
          {p.positions.length > 1 && (
            <label className="mt-2 flex items-center gap-2 text-sm">
              Principal
              <select className="input w-auto" value={p.positions[0]} onChange={(e) => set('positions', [e.target.value as Pos, ...p.positions.filter((x) => x !== e.target.value)])}>
                {p.positions.map((x) => <option key={x} value={x}>{POS_LABEL[x]}</option>)}
              </select>
            </label>
          )}
        </fieldset>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="GER"><NumInput required value={p.ovr} onChange={(v) => set('ovr', v ?? 0)} /></Field>
          <Field label="GER dinâmico" hint="O que aparece no dia de jogo"><NumInput value={p.dynOvr} onChange={(v) => set('dynOvr', v)} /></Field>
          <Field label="Potencial"><NumInput required value={p.pot} onChange={(v) => set('pot', v ?? 0)} /></Field>
          <Field label="Potencial máximo" hint="Se o jogo mostra uma faixa"><NumInput value={p.potMax} onChange={(v) => set('potMax', v)} /></Field>
          <Field label="Valor"><NumInput value={p.value} onChange={(v) => set('value', v)} placeholder="45000000" /></Field>
          <Field label="Salário semanal"><NumInput value={p.wage} onChange={(v) => set('wage', v)} placeholder="120000" /></Field>
          <Field label="Contrato até (ano)"><NumInput value={p.contractEnd} onChange={(v) => set('contractEnd', v)} placeholder="2029" /></Field>
          <Field label="Cláusula de rescisão"><NumInput value={p.releaseClause} onChange={(v) => set('releaseClause', v)} /></Field>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Situação">
            <select className="input" value={p.status} onChange={(e) => set('status', e.target.value as PlayerStatus)}>
              {(Object.keys(STATUS_NAME) as PlayerStatus[]).map((s) => <option key={s} value={s}>{STATUS_NAME[s]}</option>)}
            </select>
          </Field>
          <Field label="Papel no elenco">
            <select className="input" value={p.squadRole ?? ''} onChange={(e) => set('squadRole', (e.target.value || undefined) as SquadRole | undefined)}>
              <option value="">Não informado</option>
              {(Object.keys(ROLE_NAME) as SquadRole[]).map((s) => <option key={s} value={s}>{ROLE_NAME[s]}</option>)}
            </select>
          </Field>
          {level('morale', 'Moral')}
          {level('form', 'Forma')}
          {level('fitness', 'Preparo físico')}
          <Field label="Perfil de crescimento"><input className="input" value={p.growthProfile ?? ''} onChange={(e) => set('growthProfile', e.target.value || undefined)} /></Field>
          <Field label="Classificação de elenco"><input className="input" value={p.squadRank ?? ''} onChange={(e) => set('squadRank', e.target.value || undefined)} /></Field>
          <Field label="Funções (Role+ / ++)"><input className="input" value={p.roles ?? ''} onChange={(e) => set('roles', e.target.value || undefined)} /></Field>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Números da temporada</legend>
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
            <Field label="Jogos"><NumInput value={p.stats?.apps} onChange={(v) => stat('apps', v)} /></Field>
            <Field label="Gols"><NumInput value={p.stats?.goals} onChange={(v) => stat('goals', v)} /></Field>
            <Field label="Assist."><NumInput value={p.stats?.assists} onChange={(v) => stat('assists', v)} /></Field>
            <Field label="Sem sofrer gol"><NumInput value={p.stats?.cleanSheets} onChange={(v) => stat('cleanSheets', v)} /></Field>
            <Field label="Nota média"><NumInput value={p.stats?.avgRating} onChange={(v) => stat('avgRating', v)} /></Field>
            <Field label="Minutos"><NumInput value={p.stats?.minutes} onChange={(v) => stat('minutes', v)} /></Field>
          </div>
        </fieldset>

        <label className="flex items-center gap-2">
          <input type="checkbox" checked={!!p.injuryProne} onChange={(e) => set('injuryProne', e.target.checked || undefined)} />
          Machuca-se com frequência
        </label>
        <Field label="Observações"><textarea className="input" value={p.notes ?? ''} onChange={(e) => set('notes', e.target.value || undefined)} /></Field>

        <div className="flex flex-wrap justify-between gap-2">
          {onDelete ? <button type="button" className="btn btn-ghost btn-danger" onClick={onDelete}>Remover do elenco</button> : <span />}
          <div className="flex gap-2">
            <button type="button" className="btn" onClick={onClose}>Cancelar</button>
            <button className="btn btn-primary">Salvar jogador</button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
