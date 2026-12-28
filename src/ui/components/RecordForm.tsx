import { useMemo, useState } from 'react'
import { TABLES, type Column, type TableName } from '../../domain/schema'
import { pkOf, type Database, type Row } from '../../domain/model'
import { coerceRow } from '../../domain/integrity'
import { dependentsOf, suggestId } from '../../domain/career'
import { useCareer, useStore } from '../../data/store'
import { Field, Modal, Note } from './ui'
import { ask } from './confirm'

// Formulário de qualquer tabela, montado a partir do esquema: tipos, opções e referências vêm de lá.
// O que for deixado em branco é gravado como "não informado" (nulo), nunca como zero.

const labelOf = (table: TableName, row: Row): string => {
  const def = TABLES[table]
  const id = pkOf(table, row)
  const title = row[def.title]
  return title != null && String(title) !== id ? `${title} (${id})` : id
}

function Input({ col, value, onChange, id, describedBy, db, disabled }: { col: Column; value: string; onChange: (v: string) => void; id: string; describedBy?: string; db: Database; disabled?: boolean }) {
  const common = { id, 'aria-describedby': describedBy, className: 'input', value, disabled, 'aria-required': col.required || undefined, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => onChange(e.target.value) }
  if (col.ref) {
    const options = db[col.ref] ?? []
    return (
      <select {...common}>
        <option value="">{col.required ? 'Escolha…' : 'Não informado'}</option>
        {value && !options.some((r) => pkOf(col.ref!, r) === value) && <option value={value}>{value} (não existe)</option>}
        {options.map((r) => <option key={pkOf(col.ref!, r)} value={pkOf(col.ref!, r)}>{labelOf(col.ref!, r)}</option>)}
      </select>
    )
  }
  if (col.type === 'enum') return <select {...common}><option value="">{col.required ? 'Escolha…' : 'Não informado'}</option>{col.options!.map((o) => <option key={o} value={o}>{o}</option>)}</select>
  if (col.type === 'bool01') return <select {...common}><option value="">Não informado</option><option value="1">Sim</option><option value="0">Não</option></select>
  if (col.name === 'observacao' || col.name === 'descricao' || col.name === 'localizador') return <textarea {...common} rows={2} />
  if (col.suggest) return <><input {...common} list={`${id}-l`} /><datalist id={`${id}-l`}>{col.suggest.map((s) => <option key={s} value={s} />)}</datalist></>
  if (col.type === 'date') return <input {...common} type="text" inputMode="numeric" placeholder="AAAA-MM-DD" />
  if (col.name === 'cor') return <div className="flex gap-2"><input type="color" aria-label="Escolher cor" className="h-10 w-12 flex-none cursor-pointer rounded-lg border border-line-strong bg-bg" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#3d6fd6'} onChange={(e) => onChange(e.target.value)} /><input {...common} placeholder="#DA291C" /></div>
  const numeric = col.type === 'int' || col.type === 'num' || col.type === 'money'
  return <input {...common} type="text" inputMode={numeric ? 'decimal' : undefined} placeholder={numeric ? 'em branco = não informado' : undefined} />
}

export interface FormRequest { table: TableName; row?: Row; defaults?: Row; title?: string }

export function RecordForm({ table, row, defaults, title, onClose }: FormRequest & { onClose: () => void }) {
  const career = useCareer()
  const saveRow = useStore((s) => s.saveRow)
  const deleteRow = useStore((s) => s.deleteRow)
  const def = TABLES[table]
  const editing = !!row
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(def.columns.map((c) => { const v = (row ?? defaults ?? {})[c.name]; return [c.name, v == null ? '' : String(v)] })))
  const [touchedId, setTouchedId] = useState(editing)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [general, setGeneral] = useState('')
  const db = career?.db
  const suggested = useMemo(() => (db && !editing ? suggestId(db, table, Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v === '' ? null : v]))) : ''), [db, editing, table, draft])
  if (!db) return null
  const idValue = touchedId ? draft[def.pk] : suggested

  const submit = () => {
    const raw = { ...draft, [def.pk]: idValue }
    const { row: clean, errors: found } = coerceRow(table, raw)
    const errs: Record<string, string> = {}
    for (const e of found) if (e.column) errs[e.column] = e.message
    if (!touchedId && !idValue && errs[def.pk]) errs[def.pk] = 'O ID é sugerido a partir dos outros campos: preencha os obrigatórios ou digite um.'
    const id = pkOf(table, clean)
    if (!editing && id && db[table].some((r) => pkOf(table, r) === id)) errs[def.pk] = 'Já existe um registro com este ID.'
    for (const c of def.columns) { const v = clean[c.name]; if (c.ref && v != null && !db[c.ref].some((r) => pkOf(c.ref!, r) === String(v))) errs[c.name] = `Não existe em ${TABLES[c.ref].label}.` }
    setErrors(errs)
    if (Object.keys(errs).length) { setGeneral('Corrija os campos marcados para gravar.'); return }
    saveRow(table, clean)
    onClose()
  }

  const del = async () => {
    const id = pkOf(table, row!)
    const deps = dependentsOf(db, table, id)
    if (deps.length) { setGeneral(`Não dá para excluir: ${deps.map((d) => `${d.count} em ${TABLES[d.table].label}`).join(', ')} ${deps.reduce((n, d) => n + d.count, 0) === 1 ? 'depende' : 'dependem'} deste registro.`); return }
    if (!(await ask(`Excluir ${def.singular} "${id}"? Um ponto de restauração é guardado antes.`, 'Excluir'))) return
    const refused = deleteRow(table, id)
    if (refused) setGeneral(refused); else onClose()
  }

  return (
    <Modal title={title ?? `${editing ? 'Editar' : 'Novo registro:'} ${def.singular}`} onClose={onClose} wide>
      <form onSubmit={(e) => { e.preventDefault(); submit() }} noValidate>
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          {def.columns.map((c) => {
            const isPk = c.name === def.pk
            const long = c.name === 'observacao' || c.name === 'descricao' || c.name === 'localizador'
            return (
              <Field key={c.name} label={`${c.label}${c.required ? ' *' : ''}`} help={isPk && !editing ? 'Sugerido pelo padrão do acervo. Pode trocar antes de gravar; depois não muda.' : c.help} error={errors[c.name]} className={long ? 'sm:col-span-2' : ''}>
                {(id, describedBy) => <Input col={c} id={id} describedBy={describedBy} db={db} disabled={isPk && editing} value={isPk ? idValue : draft[c.name]}
                  onChange={(v) => { if (isPk) setTouchedId(true); setDraft((d) => ({ ...d, [c.name]: v })) }} />}
              </Field>
            )
          })}
        </div>
        {general && <div className="mt-4" role="alert"><Note tone="loss">{general}</Note></div>}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <div>{editing && <button type="button" className="btn btn-danger" onClick={del}>Excluir</button>}</div>
          <div className="flex gap-2">
            <button type="button" className="btn" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary">{editing ? 'Gravar alterações' : 'Gravar'}</button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

/** Guarda qual formulário está aberto. Uso: const form = useRecordForm(); form.open({ table: 'partidas' }); {form.node} */
export function useRecordForm() {
  const [req, setReq] = useState<FormRequest | undefined>()
  return { open: setReq, node: req ? <RecordForm key={`${req.table}:${req.row ? pkOf(req.table, req.row) : 'novo'}`} {...req} onClose={() => setReq(undefined)} /> : null }
}
