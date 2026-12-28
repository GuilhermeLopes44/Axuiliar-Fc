import { useState } from 'react'
import type { Career, Season } from '../domain/types'
import { FORMATION_NAMES } from '../domain/formations'
import { money, uid } from '../domain/format'
import { nextLabel, useStore } from '../store'
import { Card, Field, NumInput } from '../components/ui'
import { exportCareer } from './Home'
import { ask } from '../components/confirm'

export function SeasonPage({ career, season }: { career: Career; season: Season }) {
  const { updateSeason, updateCareer, addSeason, deleteSeason } = useStore()
  const last = career.seasons[career.seasons.length - 1]
  const [label, setLabel] = useState(nextLabel(last.label))
  const [copy, setCopy] = useState(true)
  const rec = season.record ?? {}
  const setRec = (k: keyof NonNullable<Season['record']>, v: number | undefined) => updateSeason({ record: { ...rec, [k]: v } })
  const taken = career.seasons.some((s) => s.label === label.trim())

  return (
    <>
      <h1>Temporada {season.label}</h1>
      <p className="mt-1 text-mute">Resultados, verbas e ajustes desta temporada e da carreira.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Esta temporada">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Nome"><input className="input" value={season.label} onChange={(e) => updateSeason({ label: e.target.value })} /></Field>
            <Field label="Formação">
              <select className="input" value={season.formation} onChange={(e) => updateSeason({ formation: e.target.value })}>{FORMATION_NAMES.map((f) => <option key={f}>{f}</option>)}</select>
            </Field>
            <Field label="Verba de transferências" hint={season.transferBudget != null ? money(season.transferBudget, career.currency) : undefined}><NumInput value={season.transferBudget} onChange={(v) => updateSeason({ transferBudget: v })} /></Field>
            <Field label="Verba salarial (semana)" hint={season.wageBudget != null ? money(season.wageBudget, career.currency) : undefined}><NumInput value={season.wageBudget} onChange={(v) => updateSeason({ wageBudget: v })} /></Field>
          </div>
          <fieldset className="mt-4">
            <legend className="mb-1 text-sm font-semibold">Campanha na liga</legend>
            <div className="grid grid-cols-5 gap-2">
              {([['w', 'Vitórias'], ['d', 'Empates'], ['l', 'Derrotas'], ['gf', 'Gols pró'], ['ga', 'Gols contra']] as const).map(([k, n]) => (
                <label key={k}><span className="block text-xs text-mute">{n}</span><NumInput value={rec[k]} onChange={(v) => setRec(k, v)} /></label>
              ))}
            </div>
          </fieldset>
          <Field label="Objetivos da diretoria" className="mt-4"><textarea className="input" value={season.objectives ?? ''} onChange={(e) => updateSeason({ objectives: e.target.value || undefined })} placeholder="Ex.: terminar no top 4, chegar à semifinal da copa, revelar um jogador da base" /></Field>
          <Field label="Anotações" className="mt-4"><textarea className="input" value={season.notes ?? ''} onChange={(e) => updateSeason({ notes: e.target.value || undefined })} /></Field>
        </Card>

        <div className="space-y-6">
          <Card title="Competições" action={<button className="btn" onClick={() => updateSeason({ competitions: [...season.competitions, { id: uid(), name: '', result: '' }] })}>Adicionar</button>}>
            {season.competitions.length === 0 ? <p className="text-mute">Registre como o time terminou em cada competição.</p> : (
              <ul className="space-y-2">
                {season.competitions.map((c) => {
                  const patch = (p: Partial<typeof c>) => updateSeason({ competitions: season.competitions.map((x) => (x.id === c.id ? { ...x, ...p } : x)) })
                  return (
                    <li key={c.id} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                      <input className="input" placeholder="Competição" aria-label="Competição" value={c.name} onChange={(e) => patch({ name: e.target.value })} />
                      <input className="input" placeholder="Resultado" aria-label="Resultado" value={c.result} onChange={(e) => patch({ result: e.target.value })} />
                      <button className="btn btn-ghost btn-danger" onClick={() => updateSeason({ competitions: season.competitions.filter((x) => x.id !== c.id) })}>Remover</button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>

          <Card title="Nova temporada">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Nome"><input className="input w-32" value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
              <button className="btn btn-primary" disabled={!label.trim() || taken} onClick={() => addSeason(label.trim(), copy ? last.id : undefined)}>Criar temporada</button>
            </div>
            <label className="mt-3 flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={copy} onChange={(e) => setCopy(e.target.checked)} />
              <span>Levar o elenco de {last.label}<span className="block text-sm text-mute">Todos ficam um ano mais velhos, as estatísticas zeram e os emprestados voltam ao clube de origem. Depois é só atualizar GER e quem chegou ou saiu.</span></span>
            </label>
            {taken && <p className="mt-2 text-sm font-semibold text-[#b3261e]">Já existe uma temporada com esse nome.</p>}
          </Card>
        </div>
      </div>

      <Card title="Carreira" className="mt-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Nome da carreira"><input className="input" value={career.name} onChange={(e) => updateCareer({ name: e.target.value })} /></Field>
          <Field label="Clube"><input className="input" value={career.club} onChange={(e) => updateCareer({ club: e.target.value })} /></Field>
          <Field label="Jogo"><input className="input" value={career.game} onChange={(e) => updateCareer({ game: e.target.value })} /></Field>
          <Field label="Moeda"><select className="input" value={career.currency} onChange={(e) => updateCareer({ currency: e.target.value })}>{['€', '£', '$', 'R$'].map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Cor do clube"><input type="color" className="input h-10 p-1" value={career.color} onChange={(e) => updateCareer({ color: e.target.value })} /></Field>
          <Field label="Nível-alvo de um titular" hint="GER que você exige de um titular. Vazio: a média do melhor XI." className="col-span-2">
            <NumInput value={career.targetOvr} onChange={(v) => updateCareer({ targetOvr: v })} placeholder="automático" />
          </Field>
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
          <button className="btn" onClick={() => exportCareer(career)}>Exportar carreira</button>
          {career.seasons.length > 1 && (
            <button className="btn btn-ghost btn-danger" onClick={async () => (await ask(`Excluir a temporada ${season.label} e todo o elenco dela?`, 'Excluir')) && deleteSeason(season.id)}>Excluir a temporada {season.label}</button>
          )}
        </div>
      </Card>
    </>
  )
}
