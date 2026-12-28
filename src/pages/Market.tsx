import { useState } from 'react'
import type { Career, Pos, Season, Target, Transfer, TransferDir } from '../domain/types'
import { evaluateTarget, potOf, type Analysis, type PlayerAction } from '../domain/analysis'
import { ALL_POS, POS_LABEL, parsePositions } from '../domain/positions'
import { money, uid } from '../domain/format'
import { useStore } from '../store'
import { Card, Field, HealthBadge, Modal, NumInput, PosTag, Positions } from '../components/ui'

const DIR_NAME: Record<TransferDir, string> = { compra: 'Compra', venda: 'Venda', emprestimoEntrada: 'Empréstimo (chegou)', emprestimoSaida: 'Empréstimo (saiu)' }

function ActionList({ title, empty, items }: { title: string; empty: string; items: PlayerAction[] }) {
  return (
    <Card title={`${title} (${items.length})`}>
      {items.length === 0 ? <p className="text-mute">{empty}</p> : (
        <ul className="space-y-3">
          {items.map(({ player: p, reason }) => (
            <li key={p.id} className="flex gap-3">
              <PosTag pos={p.positions[0]} />
              <div>
                <div className="font-semibold">{p.name} <span className="font-normal text-mute">{p.age} anos, GER {p.ovr}, pot. {potOf(p)}</span></div>
                <div className="text-sm text-mute">{reason}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function Market({ career, season, analysis: a }: { career: Career; season: Season; analysis: Analysis }) {
  const updateSeason = useStore((s) => s.updateSeason)
  const [target, setTarget] = useState<Target | 'new' | undefined>()
  const [transfer, setTransfer] = useState<Transfer | 'new' | undefined>()
  const cur = career.currency
  const spent = season.transfers.filter((t) => t.dir === 'compra').reduce((s, t) => s + (t.fee ?? 0), 0)
  const earned = season.transfers.filter((t) => t.dir === 'venda').reduce((s, t) => s + (t.fee ?? 0), 0)

  return (
    <>
      <h1>Plano de mercado {season.label}</h1>
      <p className="mt-1 max-w-3xl text-mute">O que contratar, quem segurar e quem negociar, na ordem de urgência.</p>

      <Card title="Prioridades de contratação" className="mt-6">
        {a.priorities.length === 0 ? <p className="text-mute">Nenhuma posição abaixo do aceitável. Se quiser exigir mais, aumente o nível-alvo em Temporada.</p> : (
          <ol className="divide-y divide-[#e8ece8]">
            {a.priorities.map((p, i) => (
              <li key={p.pos} className="grid gap-x-4 gap-y-1 py-4 first:pt-0 last:pb-0 sm:grid-cols-[2rem_1fr_auto]">
                <span className="figure text-2xl text-mute">{i + 1}</span>
                <div>
                  <h3 className="flex flex-wrap items-center gap-2"><PosTag pos={p.pos} /> {p.title}</h3>
                  <p className="mt-1">{p.detail}</p>
                  {p.internal.length > 0 && (
                    <p className="mt-1 text-sm text-mute">Antes de gastar, olhe em casa: {p.internal.map((x) => `${x.name} (GER ${x.ovr}, pot. ${potOf(x)})`).join(', ')}.</p>
                  )}
                </div>
                <HealthBadge level={p.level} health={p.health} />
              </li>
            ))}
          </ol>
        )}
      </Card>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <ActionList title="Renovar contrato" empty="Ninguém importante perto do fim do contrato." items={a.actions.renew} />
        <ActionList title="Vender" empty="Nenhum excedente claro no elenco." items={a.actions.sell} />
        <ActionList title="Emprestar" empty="Nenhum jovem parado sem espaço." items={a.actions.loan} />
        <ActionList title="Dar minutos" empty="Nenhuma promessa entre os 22 principais." items={a.actions.develop} />
      </div>

      <Card title="Jogadores observados" className="mt-6" action={<button className="btn" onClick={() => setTarget('new')}>Adicionar alvo</button>}>
        {season.targets.length === 0 ? <p className="text-mute">Anote aqui quem você está de olho. O auxiliar compara com quem já joga na posição.</p> : (
          <div className="overflow-x-auto">
            <table className="grid-table">
              <thead><tr><th>Jogador</th><th>Posições</th><th className="num">Idade</th><th className="num">GER</th><th className="num">Pot.</th><th className="num">Preço</th><th>Leitura</th></tr></thead>
              <tbody>
                {season.targets.map((t) => {
                  const ev = evaluateTarget(t, a)
                  return (
                    <tr key={t.id} className="cursor-pointer" onClick={() => setTarget(t)}>
                      <td><span className="font-semibold">{t.name}</span>{t.club && <div className="text-xs text-mute">{t.club}</div>}</td>
                      <td><Positions list={t.positions} /></td>
                      <td className="num">{t.age}</td><td className="num"><span className="figure text-lg">{t.ovr}</span></td><td className="num">{t.pot}</td>
                      <td className="num">{money(t.value, cur)}</td>
                      <td>{ev?.verdict ?? 'Joga numa posição que a formação atual não usa'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Negócios da temporada" className="mt-6" action={<button className="btn" onClick={() => setTransfer('new')}>Registrar negócio</button>}>
        <p className="mb-3 text-mute">
          Gasto {money(spent, cur)}, recebido {money(earned, cur)}, saldo {money(earned - spent, cur)}.
          {season.transferBudget != null && <> Verba de transferências: {money(season.transferBudget, cur)}.</>}
        </p>
        {season.transfers.length > 0 && (
          <div className="overflow-x-auto">
            <table className="grid-table">
              <thead><tr><th>Negócio</th><th>Jogador</th><th>Clube</th><th className="num">Valor</th><th>Condições</th></tr></thead>
              <tbody>
                {season.transfers.map((t) => (
                  <tr key={t.id} className="cursor-pointer" onClick={() => setTransfer(t)}>
                    <td>{DIR_NAME[t.dir]}{t.window && <div className="text-xs text-mute">Janela de {t.window === 'verao' ? 'verão' : 'inverno'}</div>}</td>
                    <td><span className="font-semibold">{t.name}</span><div className="text-xs text-mute">{[t.pos && POS_LABEL[t.pos], t.age && `${t.age} anos`, t.ovr && `GER ${t.ovr}`].filter(Boolean).join(', ')}</div></td>
                    <td>{t.club ?? '–'}</td>
                    <td className="num">{money(t.fee, cur)}</td>
                    <td className="text-sm">{[t.sellOn && `${t.sellOn}% de revenda`, t.buyBack && `recompra por ${money(t.buyBack, cur)}`, t.terms].filter(Boolean).join('; ') || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {target && (
        <TargetForm
          value={target === 'new' ? undefined : target} onClose={() => setTarget(undefined)}
          onSave={(t) => { updateSeason({ targets: season.targets.some((x) => x.id === t.id) ? season.targets.map((x) => (x.id === t.id ? t : x)) : [...season.targets, t] }); setTarget(undefined) }}
          onDelete={target === 'new' ? undefined : () => { updateSeason({ targets: season.targets.filter((x) => x.id !== target.id) }); setTarget(undefined) }}
        />
      )}
      {transfer && (
        <TransferForm
          value={transfer === 'new' ? undefined : transfer} onClose={() => setTransfer(undefined)}
          onSave={(t) => { updateSeason({ transfers: season.transfers.some((x) => x.id === t.id) ? season.transfers.map((x) => (x.id === t.id ? t : x)) : [...season.transfers, t] }); setTransfer(undefined) }}
          onDelete={transfer === 'new' ? undefined : () => { updateSeason({ transfers: season.transfers.filter((x) => x.id !== transfer.id) }); setTransfer(undefined) }}
        />
      )}
    </>
  )
}

function Buttons({ onClose, onDelete, save }: { onClose: () => void; onDelete?: () => void; save: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 sm:col-span-4">
      {onDelete ? <button type="button" className="btn btn-ghost btn-danger" onClick={onDelete}>Excluir</button> : <span />}
      <div className="flex gap-2"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn btn-primary">{save}</button></div>
    </div>
  )
}

function TargetForm({ value, onSave, onDelete, onClose }: { value?: Target; onSave: (t: Target) => void; onDelete?: () => void; onClose: () => void }) {
  const [t, setT] = useState<Target>(value ?? { id: uid(), name: '', age: 24, positions: [], ovr: 80, pot: 84 })
  const [pos, setPos] = useState(value ? value.positions.map((p) => POS_LABEL[p]).join(' ') : '')
  const parsed = parsePositions(pos)
  return (
    <Modal title={value ? `Editar ${value.name}` : 'Novo alvo'} onClose={onClose}>
      <form className="grid grid-cols-2 gap-4 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); if (parsed.length) onSave({ ...t, positions: parsed }) }}>
        <Field label="Nome" className="col-span-2"><input className="input" required autoFocus value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></Field>
        <Field label="Clube" className="col-span-2"><input className="input" value={t.club ?? ''} onChange={(e) => setT({ ...t, club: e.target.value || undefined })} /></Field>
        <Field label="Posições" className="col-span-2" hint={parsed.length ? `Entendi: ${parsed.map((p) => POS_LABEL[p]).join(', ')}` : `Use as siglas: ${ALL_POS.map((p) => POS_LABEL[p]).join(' ')}`}>
          <input className="input" required value={pos} onChange={(e) => setPos(e.target.value)} placeholder="LE ME" />
        </Field>
        <Field label="Idade"><NumInput required value={t.age} onChange={(v) => setT({ ...t, age: v ?? 0 })} /></Field>
        <Field label="GER"><NumInput required value={t.ovr} onChange={(v) => setT({ ...t, ovr: v ?? 0 })} /></Field>
        <Field label="Potencial"><NumInput required value={t.pot} onChange={(v) => setT({ ...t, pot: v ?? 0 })} /></Field>
        <Field label="Preço ou xTV"><NumInput value={t.value} onChange={(v) => setT({ ...t, value: v })} /></Field>
        <Field label="Salário pedido"><NumInput value={t.wage} onChange={(v) => setT({ ...t, wage: v })} /></Field>
        <Field label="Observações" className="col-span-2 sm:col-span-4"><input className="input" value={t.notes ?? ''} onChange={(e) => setT({ ...t, notes: e.target.value || undefined })} /></Field>
        <Buttons onClose={onClose} onDelete={onDelete} save="Salvar alvo" />
      </form>
    </Modal>
  )
}

function TransferForm({ value, onSave, onDelete, onClose }: { value?: Transfer; onSave: (t: Transfer) => void; onDelete?: () => void; onClose: () => void }) {
  const [t, setT] = useState<Transfer>(value ?? { id: uid(), dir: 'compra', name: '', window: 'verao' })
  return (
    <Modal title={value ? `Editar negócio de ${value.name}` : 'Registrar negócio'} onClose={onClose}>
      <form className="grid grid-cols-2 gap-4 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); onSave(t) }}>
        <Field label="Tipo" className="col-span-2">
          <select className="input" value={t.dir} onChange={(e) => setT({ ...t, dir: e.target.value as TransferDir })}>
            {(Object.keys(DIR_NAME) as TransferDir[]).map((d) => <option key={d} value={d}>{DIR_NAME[d]}</option>)}
          </select>
        </Field>
        <Field label="Janela" className="col-span-2">
          <select className="input" value={t.window ?? ''} onChange={(e) => setT({ ...t, window: (e.target.value || undefined) as Transfer['window'] })}>
            <option value="verao">Verão</option><option value="inverno">Inverno</option>
          </select>
        </Field>
        <Field label="Jogador" className="col-span-2"><input className="input" required autoFocus value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></Field>
        <Field label="Outro clube" className="col-span-2"><input className="input" value={t.club ?? ''} onChange={(e) => setT({ ...t, club: e.target.value || undefined })} /></Field>
        <Field label="Posição">
          <select className="input" value={t.pos ?? ''} onChange={(e) => setT({ ...t, pos: (e.target.value || undefined) as Pos | undefined })}>
            <option value="">–</option>{ALL_POS.map((p) => <option key={p} value={p}>{POS_LABEL[p]}</option>)}
          </select>
        </Field>
        <Field label="Idade"><NumInput value={t.age} onChange={(v) => setT({ ...t, age: v })} /></Field>
        <Field label="GER"><NumInput value={t.ovr} onChange={(v) => setT({ ...t, ovr: v })} /></Field>
        <Field label="Valor"><NumInput value={t.fee} onChange={(v) => setT({ ...t, fee: v })} /></Field>
        <Field label="% de revenda"><NumInput value={t.sellOn} onChange={(v) => setT({ ...t, sellOn: v })} /></Field>
        <Field label="Recompra"><NumInput value={t.buyBack} onChange={(v) => setT({ ...t, buyBack: v })} /></Field>
        <Field label="Parcelas, bônus e outras condições" className="col-span-2"><input className="input" value={t.terms ?? ''} onChange={(e) => setT({ ...t, terms: e.target.value || undefined })} /></Field>
        <Buttons onClose={onClose} onDelete={onDelete} save="Salvar negócio" />
      </form>
    </Modal>
  )
}
