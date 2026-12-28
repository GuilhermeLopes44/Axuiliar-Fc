import { useRef, useState } from 'react'
import { TABLE_NAMES, TABLES, type TableName } from '../../domain/schema'
import type { Database } from '../../domain/model'
import { MODE_LABEL, planImport, type ImportMode, type ImportPlan, type RawTables } from '../../domain/importPlan'
import { readCsv, readFile, type ReadResult } from '../../data/readers'
import { loadSql } from '../../data/sqlRuntime'
import { Field, Note } from './ui'

// Importação em duas etapas: o arquivo vira um plano que o usuário confere, e só então é aplicado.

export interface Loaded { name: string; read: ReadResult }

export async function loadFile(file: File, hint?: TableName): Promise<Loaded> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  return { name: file.name, read: await readFile(file.name, bytes, { hint, sql: loadSql }) }
}

export function PlanView({ plan, notes }: { plan: ImportPlan; notes: string[] }) {
  const errors = plan.problems.filter((p) => p.level === 'erro'), warns = plan.problems.filter((p) => p.level === 'aviso')
  return (
    <div className="grid gap-4">
      <div className="overflow-x-auto">
        <table className="tbl">
          <caption className="sr-only">O que a importação faria em cada tabela</caption>
          <thead><tr><th scope="col">Tabela</th><th scope="col" className="num">No arquivo</th><th scope="col" className="num">Novos</th><th scope="col" className="num">Alterados</th><th scope="col" className="num">Idênticos</th><th scope="col" className="num">Ignorados</th><th scope="col" className="num">Recusados</th>{plan.mode === 'substituir' && <th scope="col" className="num">Removidos</th>}</tr></thead>
          <tbody>
            {plan.tables.map((t) => (
              <tr key={t.table}>
                <th scope="row" className="!font-semibold !text-text">{TABLES[t.table].label}</th>
                <td className="num">{t.total}</td>
                <td className="num font-bold" style={{ color: t.novos ? 'var(--win)' : undefined }}>{t.novos}</td>
                <td className="num font-bold" style={{ color: t.atualizados ? 'var(--info)' : undefined }}>{t.atualizados}</td>
                <td className="num text-muted">{t.identicos}</td>
                <td className="num text-muted">{t.ignorados}</td>
                <td className="num font-bold" style={{ color: t.invalidos ? '#ff8a84' : undefined }}>{t.invalidos}</td>
                {plan.mode === 'substituir' && <td className="num font-bold" style={{ color: t.removidos ? 'var(--warn)' : undefined }}>{t.removidos}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {plan.novosErros.length > 0 && (
        <Note tone="loss">
          <b className="text-text">Importação bloqueada:</b> aplicar este arquivo deixaria {plan.novosErros.length} {plan.novosErros.length === 1 ? 'erro de integridade' : 'erros de integridade'} no banco.
          <ul className="mb-0 mt-1.5 list-disc pl-5">{plan.novosErros.slice(0, 6).map((i, k) => <li key={k}>{TABLES[i.table].label}{i.id ? ` "${i.id}"` : ''}: {i.message}</li>)}{plan.novosErros.length > 6 && <li>e mais {plan.novosErros.length - 6}.</li>}</ul>
        </Note>
      )}
      {errors.length > 0 && (
        <Note tone="warn">
          <b className="text-text">{errors.length} {errors.length === 1 ? 'linha recusada' : 'linhas recusadas'}</b> (ficam de fora; o resto entra):
          <ul className="mb-0 mt-1.5 list-disc pl-5">{errors.slice(0, 8).map((p, k) => <li key={k}>{TABLES[p.table].label}, linha {p.linha}{p.id ? ` (${p.id})` : ''}: {p.message}</li>)}{errors.length > 8 && <li>e mais {errors.length - 8}.</li>}</ul>
        </Note>
      )}
      {warns.length > 0 && (
        <Note>
          <b className="text-text">{warns.length} {warns.length === 1 ? 'possível duplicata' : 'possíveis duplicatas'}:</b>
          <ul className="mb-0 mt-1.5 list-disc pl-5">{warns.slice(0, 6).map((p, k) => <li key={k}>{TABLES[p.table].label}, linha {p.linha} ({p.id}): {p.message}</li>)}{warns.length > 6 && <li>e mais {warns.length - 6}.</li>}</ul>
        </Note>
      )}
      {notes.length > 0 && <Note><ul className="m-0 list-disc pl-5">{notes.map((n, k) => <li key={k}>{n}</li>)}</ul></Note>}
    </div>
  )
}

export function ImportFlow({ db, onApply }: { db: Database; onApply: (plan: ImportPlan, source: string) => void }) {
  const [mode, setMode] = useState<ImportMode>('mesclar')
  const [hint, setHint] = useState<TableName | ''>('')
  const [loaded, setLoaded] = useState<{ name: string; tables: RawTables; notes: string[] } | undefined>()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const plan = loaded ? planImport(db, loaded.tables, mode) : undefined

  const pick = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true); setError('')
    try {
      const tables: RawTables = {}
      const notes: string[] = []
      for (const f of [...files]) {
        const { read } = await loadFile(f, hint || undefined)
        if (read.backup) throw new Error('Este arquivo é um backup completo. Restaure-o na aba Backup.')
        for (const [t, list] of Object.entries(read.tables)) tables[t as TableName] = [...(tables[t as TableName] ?? []), ...(list ?? [])]
        notes.push(...read.notes)
      }
      if (Object.keys(tables).length === 0) throw new Error(notes[0] ?? 'Não encontrei tabelas neste arquivo.')
      setLoaded({ name: [...files].map((f) => f.name).join(', '), tables, notes })
    } catch (e) { setLoaded(undefined); setError(e instanceof Error ? e.message : 'Não consegui ler o arquivo.') }
    finally { setBusy(false); if (input.current) input.current.value = '' }
  }

  const paste = () => {
    setError('')
    if (!hint) { setError('Escolha a tabela de destino para o texto colado.'); return }
    const read = readCsv(text, 'texto colado', hint)
    if (Object.keys(read.tables).length === 0) { setError('Não encontrei linhas no texto. A primeira linha precisa ser o cabeçalho.'); return }
    setLoaded({ name: 'texto colado', tables: read.tables, notes: read.notes })
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Como tratar o que já existe" help="Em qualquer modo, um registro só é reconhecido como o mesmo quando o ID é igual.">
          {(id, d) => <select id={id} aria-describedby={d} className="input" value={mode} onChange={(e) => setMode(e.target.value as ImportMode)}>{(Object.keys(MODE_LABEL) as ImportMode[]).map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}</select>}
        </Field>
        <Field label="Tabela de destino" help="Deixe em automático para pacotes, planilhas com várias abas e arquivos com nome de tabela.">
          {(id, d) => <select id={id} aria-describedby={d} className="input" value={hint} onChange={(e) => setHint(e.target.value as TableName | '')}><option value="">Detectar automaticamente</option>{TABLE_NAMES.map((t) => <option key={t} value={t}>{TABLES[t].label}</option>)}</select>}
        </Field>
      </div>
      <div className="rounded-xl border border-dashed border-line-strong p-5 text-center"
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void pick(e.dataTransfer.files) }}>
        <input ref={input} id="import-file" type="file" multiple className="sr-only" accept=".csv,.tsv,.txt,.json,.xlsx,.sqlite,.sqlite3,.db,.zip" onChange={(e) => void pick(e.target.files)} />
        <label htmlFor="import-file" className="btn btn-primary cursor-pointer focus-within:outline-2">{busy ? 'Lendo…' : 'Escolher arquivo'}</label>
        <p className="mt-2 text-[0.88rem] text-muted">CSV, JSON, Excel (.xlsx), SQLite ou .zip com um CSV por tabela. Também dá para arrastar o arquivo para cá.</p>
      </div>
      <details className="rounded-xl border border-line px-4 py-3">
        <summary className="cursor-pointer font-semibold">Colar dados copiados de uma planilha</summary>
        <div className="mt-3 grid gap-3">
          <textarea className="input narrow" rows={5} aria-label="Dados colados, com cabeçalho na primeira linha" placeholder={'jogador_id\tnome\tposicao_principal\nnovo_jogador\tNovo Jogador\tZAG'} value={text} onChange={(e) => setText(e.target.value)} />
          <div><button className="btn" onClick={paste} disabled={!text.trim()}>Conferir texto colado</button></div>
        </div>
      </details>
      {error && <div role="alert"><Note tone="loss">{error}</Note></div>}
      {plan && loaded && (
        <div className="grid gap-4" aria-live="polite">
          <h3>Plano de importação: {loaded.name}</h3>
          <PlanView plan={plan} notes={loaded.notes} />
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-primary" disabled={plan.novosErros.length > 0 || plan.mudancas === 0} onClick={() => { onApply(plan, loaded.name); setLoaded(undefined); setText('') }}>
              {plan.mudancas === 0 ? 'Nada a importar' : `Aplicar ${plan.mudancas} ${plan.mudancas === 1 ? 'alteração' : 'alterações'}`}
            </button>
            <button className="btn" onClick={() => setLoaded(undefined)}>Descartar</button>
            {plan.mudancas === 0 && plan.novosErros.length === 0 && <span className="text-muted">Tudo o que está no arquivo já existe, igual, na carreira.</span>}
          </div>
        </div>
      )}
    </div>
  )
}
