import { useMemo, useRef, useState } from 'react'
import type { Player } from '../domain/types'
import { FIELD_LABEL, guessMapping, parseTable, rowsToPlayers, type Field as ImportField } from '../domain/importer'
import { Modal } from './ui'
import { aiError, extractPlayers, useSample } from '../ai'

const EXAMPLE = `Nome\tIdade\tPosições\tGER\tPotencial\tValor\tSalário\tContrato\tJogos\tGols\tAssistências\tNota
Bruno Fernandes\t32\tMEI MC\t86\t86\t40M\t250K\t2027\t47\t17\t18\t7,65`

export function ImportDialog({ known, hasPlayers, onImport, onClose }: { known: Map<string, string>; hasPlayers: boolean; onImport: (players: Player[], mode: 'substituir' | 'atualizar') => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const [override, setOverride] = useState<Record<number, ImportField | ''>>({})
  const [mode, setMode] = useState<'substituir' | 'atualizar'>(hasPlayers ? 'atualizar' : 'substituir')

  const sample = useSample()
  const [reading, setReading] = useState('')
  const [aiMsg, setAiMsg] = useState('')
  const ctl = useRef<AbortController | undefined>(undefined)
  const readWithAi = async (input: { text?: string; images?: Blob[] }) => {
    if (!sample || reading) return
    ctl.current = new AbortController()
    setAiMsg('')
    setReading(input.images ? `Lendo ${input.images.length} imagem${input.images.length > 1 ? 'ns' : ''}. Pode levar um minuto.` : 'Organizando o texto. Pode levar um minuto.')
    try {
      setText(await extractPlayers(sample, input, ctl.current.signal))
      setOverride({})
      setAiMsg('Pronto. Confira os números abaixo antes de importar: a leitura de imagem pode errar um dígito.')
    } catch (e) { setAiMsg(aiError(e)) } finally { setReading('') }
  }

  const table = useMemo(() => parseTable(text), [text])
  const mapping = useMemo(() => guessMapping(table.headers).map((g, i) => (i in override ? override[i] || undefined : g)), [table, override])
  const result = useMemo(() => rowsToPlayers(table, mapping, known), [table, mapping, known])
  const ready = mapping.includes('name') && mapping.includes('ovr') && result.players.length > 0
  const fields = Object.keys(FIELD_LABEL) as ImportField[]

  return (
    <Modal title="Importar elenco de planilha" onClose={onClose} wide>
      <p className="text-mute">
        Copie as células da sua planilha (com a linha de títulos) e cole abaixo, ou abra um arquivo CSV.
        Só Nome e GER são obrigatórios; o resto entra se existir.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="btn cursor-pointer">
          Abrir arquivo CSV
          <input type="file" accept=".csv,.tsv,.txt,text/csv" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setText(await f.text()); setOverride({}) } }} />
        </label>
        {sample && (
          <>
            <label className={`btn cursor-pointer ${reading ? 'pointer-events-none opacity-45' : ''}`}>
              Ler prints do jogo com IA
              <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => { const f = [...(e.target.files ?? [])].slice(0, 12); e.target.value = ''; if (f.length) void readWithAi({ images: f }) }} />
            </label>
            {text.trim() && !ready && <button className="btn" disabled={!!reading} onClick={() => readWithAi({ text })}>Organizar este texto com IA</button>}
          </>
        )}
        <button className="btn btn-ghost" onClick={() => { setText(EXAMPLE); setOverride({}) }}>Colar um exemplo</button>
      </div>
      {sample && !reading && !aiMsg && <p className="mt-2 text-sm text-mute">Sem planilha? Tire prints da tela de elenco do jogo (até 12) e a IA monta a tabela para você conferir.</p>}
      {reading && <p className="mt-2 flex items-center gap-3 text-sm"><span>{reading}</span><button className="btn" onClick={() => ctl.current?.abort()}>Parar</button></p>}
      {aiMsg && <p className="mt-2 text-sm font-semibold">{aiMsg}</p>}
      <textarea
        className="input mt-3 font-mono text-sm" rows={6} value={text} aria-label="Dados da planilha"
        placeholder="Nome  Idade  Posições  GER  Potencial  Valor  Salário  Contrato…" onChange={(e) => { setText(e.target.value); setOverride({}) }}
      />

      {table.headers.length > 0 && (
        <>
          <h3 className="mt-5">Colunas encontradas</h3>
          <p className="text-sm text-mute">Confira o que cada coluna significa. Colunas marcadas como "Ignorar" não entram.</p>
          <div className="mt-2 overflow-x-auto rounded-lg border border-line">
            <table className="grid-table text-sm">
              <thead>
                <tr>
                  {table.headers.map((h, i) => (
                    <th key={i}>
                      <div className="mb-1 text-ink">{h || `Coluna ${i + 1}`}</div>
                      <select className="input min-w-32 py-1 text-sm" value={mapping[i] ?? ''} aria-label={`Campo da coluna ${h}`} onChange={(e) => setOverride({ ...override, [i]: e.target.value as ImportField | '' })}>
                        <option value="">Ignorar</option>
                        {fields.map((f) => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}
                      </select>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.slice(0, 4).map((r, i) => <tr key={i}>{table.headers.map((_, j) => <td key={j} className="whitespace-nowrap">{r[j]}</td>)}</tr>)}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">
                {ready ? `${result.players.length} jogadores prontos para importar` : 'Indique pelo menos as colunas de Nome e GER'}
                {result.skipped > 0 && <span className="font-normal text-mute"> ({result.skipped} linhas sem nome ou GER ficam de fora)</span>}
              </p>
              {hasPlayers && (
                <div className="mt-2 flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-1.5"><input type="radio" checked={mode === 'atualizar'} onChange={() => setMode('atualizar')} /> Atualizar quem já existe e acrescentar os novos</label>
                  <label className="flex items-center gap-1.5"><input type="radio" checked={mode === 'substituir'} onChange={() => setMode('substituir')} /> Substituir o elenco inteiro</label>
                </div>
              )}
            </div>
            <button className="btn btn-primary" disabled={!ready} onClick={() => onImport(result.players, mode)}>Importar jogadores</button>
          </div>
        </>
      )}
    </Modal>
  )
}
