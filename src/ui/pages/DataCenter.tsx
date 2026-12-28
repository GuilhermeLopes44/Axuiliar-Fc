import { useEffect, useMemo, useState } from 'react'
import { countRows, pkOf, slug, type Row } from '../../domain/model'
import { TABLES, TABLE_NAMES, type Column, type TableName } from '../../domain/schema'
import { checkDb, errorsOf } from '../../domain/integrity'
import { coverage, fillReport, provenance } from '../../domain/audit'
import { seasonLabel } from '../../domain/analytics'
import { MODE_LABEL } from '../../domain/importPlan'
import { useStore } from '../../data/store'
import { toBackup, toCsv, toCsvZip, toJson, toSql, toSqlite, toXlsx } from '../../data/exporters'
import { loadSql } from '../../data/sqlRuntime'
import { saveFile } from '../../data/platform'
import { careersFromBackup } from '../../data/package'
import type { PageProps } from '../App'
import { go } from '../hooks'
import { Card, DataTable, Empty, Missing, Note, Stat, Tabs, nf, pct, type Col } from '../components/ui'
import { ImportFlow, loadFile } from '../components/ImportFlow'
import { useRecordForm } from '../components/RecordForm'
import { ask } from '../components/confirm'

type Tab = 'importar' | 'exportar' | 'tabelas' | 'validacao' | 'auditoria' | 'backup'
const TABS: Tab[] = ['importar', 'exportar', 'tabelas', 'validacao', 'auditoria', 'backup']
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const stamp = () => new Date().toISOString().slice(0, 10)
const STATE = { Conciliado: 'chip-win', 'Cobertura parcial': 'chip-info', 'Sem total de referência': 'chip-warn', Divergente: 'chip-loss' } as const

function cell(c: Column, v: Row[string]) {
  if (v == null || v === '') return <Missing />
  if (c.type === 'money') return <span className="tnum">€ {nf(v as number)}</span>
  if (c.type === 'bool01') return v === 1 ? 'sim' : 'não'
  if (typeof v === 'number') return <span className="tnum">{nf(v, Number.isInteger(v) ? 0 : 2)}</span>
  const s = String(v)
  return s.length > 60 ? <span title={s}>{s.slice(0, 58)}…</span> : s
}

export function DataCenter({ career, db, arg }: PageProps) {
  const tab: Tab = TABS.find((t) => t === arg) ?? 'importar'
  const setTab = (t: Tab) => go(`#dados/${t}`)
  const [table, setTable] = useState<TableName>('partidas')
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState<{ tone: 'info' | 'loss'; text: string } | undefined>()
  const [busy, setBusy] = useState('')
  const form = useRecordForm()
  useEffect(() => setMsg(undefined), [tab])
  const careers = useStore((s) => s.careers)
  const points = useStore((s) => s.points)
  const commit = useStore((s) => s.commit)
  const restore = useStore((s) => s.restore)
  const dropPoint = useStore((s) => s.dropPoint)
  const replaceAll = useStore((s) => s.replaceAll)
  const issues = useMemo(() => checkDb(db), [db])
  const errors = errorsOf(issues), warnings = issues.filter((i) => i.level === 'aviso')
  const base = `${slug(career.nome) || 'carreira'}-${stamp()}`

  const run = async (label: string, fn: () => Promise<boolean>) => {
    setBusy(label); setMsg(undefined)
    try { const ok = await fn(); setMsg(ok ? { tone: 'info', text: `${label}: arquivo gerado com ${countRows(db)} registros.` } : { tone: 'loss', text: `${label}: o download não foi concluído.` }) }
    catch (e) { setMsg({ tone: 'loss', text: `${label}: ${e instanceof Error ? e.message : 'não consegui gerar o arquivo.'}` }) }
    finally { setBusy('') }
  }
  const formats: { id: string; title: string; text: string; go: () => Promise<boolean> }[] = [
    { id: 'JSON', title: 'Pacote da carreira (JSON)', text: 'Um arquivo com as 22 tabelas e a identificação da carreira. É o formato que volta idêntico: use para levar a carreira a outro navegador.', go: () => saveFile(`${base}.json`, toJson(career), 'application/json') },
    { id: 'Excel', title: 'Planilha Excel (XLSX)', text: 'Uma aba por tabela, com os cabeçalhos do modelo. Boa para editar em lote e importar de volta.', go: async () => saveFile(`${base}.xlsx`, await toXlsx(db)) },
    { id: 'CSV', title: 'CSVs em um ZIP', text: 'Um CSV por tabela, separado por ponto e vírgula, pronto para Excel em português ou Google Planilhas.', go: () => saveFile(`${base}-csv.zip`, toCsvZip(career), 'application/zip') },
    { id: 'SQLite', title: 'Banco SQLite', text: 'Arquivo .sqlite com chaves primárias e estrangeiras declaradas, para consultar com SQL em qualquer ferramenta.', go: async () => saveFile(`${base}.sqlite`, toSqlite(await loadSql(), db), 'application/vnd.sqlite3') },
    { id: 'SQL', title: 'Script SQL', text: 'O mesmo banco em texto: CREATE TABLE e INSERT, para versionar ou carregar em outro banco relacional.', go: () => saveFile(`${base}.sql`, toSql(db), 'application/sql') },
  ]

  const def = TABLES[table]
  const list = db[table] as unknown as Row[]
  const shown = q.trim() ? list.filter((r) => Object.values(r).some((v) => v != null && String(v).toLowerCase().includes(q.trim().toLowerCase()))) : list
  const cols: Col<Row>[] = def.columns.map((c) => ({
    key: c.name, label: c.label, num: c.type === 'int' || c.type === 'num' || c.type === 'money', sort: (r) => r[c.name] as string | number | null,
    render: (r) => c.name === def.pk ? <button className="link narrow whitespace-nowrap text-left" onClick={() => form.open({ table, row: r })}>{String(r[c.name])}</button> : cell(c, r[c.name]),
  }))
  const prov = useMemo(() => provenance(db), [db])
  const fill = useMemo(() => fillReport(db), [db])
  const cov = useMemo(() => coverage(db), [db])
  const compName = (id: string) => db.competicoes.find((c) => c.competicao_id === id)?.nome ?? id

  const restoreBackup = async (file: File | undefined) => {
    // Recebe o File, não a FileList: a lista é viva e esvazia quando o campo é limpo para permitir escolher o mesmo arquivo de novo.
    if (!file) return
    setMsg(undefined)
    try {
      const { read } = await loadFile(file)
      if (!read.backup) throw new Error(read.carreira ? 'Este arquivo é o pacote de uma carreira, não um backup completo. Abra-o em Carreiras → Criar a partir de um arquivo.' : 'Este arquivo não é um backup da plataforma.')
      const { careers: list, recusadas } = careersFromBackup(read.backup)
      if (list.length === 0) throw new Error(`Nenhuma carreira do backup passou na validação. ${recusadas.join(' ')}`)
      if (!(await ask(`Restaurar ${list.length} ${list.length === 1 ? 'carreira' : 'carreiras'} do backup "${file.name}"? As ${careers.length} carreiras atuais serão trocadas pelas do arquivo; o estado de cada uma fica guardado como ponto de restauração.`, 'Restaurar backup'))) return
      replaceAll(list, file.name)
      setMsg({ tone: 'info', text: `Backup restaurado: ${list.map((c) => c.nome).join(', ')}.${recusadas.length ? ` Recusadas: ${recusadas.join(' ')}` : ''}` })
    } catch (e) { setMsg({ tone: 'loss', text: e instanceof Error ? e.message : 'Não consegui ler o backup.' }) }
  }

  return (
    <div className="grid gap-5">
      <Tabs label="Seções da central de dados" value={tab} onChange={(t) => { setTab(t); setMsg(undefined) }} options={[{ id: 'importar', label: 'Importar' }, { id: 'exportar', label: 'Exportar' }, { id: 'tabelas', label: 'Tabelas', count: countRows(db) }, { id: 'validacao', label: 'Validação', count: issues.length }, { id: 'auditoria', label: 'Auditoria' }, { id: 'backup', label: 'Backup', count: points.length }]} />
      {msg && <div role="status"><Note tone={msg.tone}>{msg.text}</Note></div>}

      {tab === 'importar' && (
        <>
          <Card title={`Importar para "${career.nome}"`} hint="CSV, JSON, Excel (XLSX), SQLite ou um ZIP de CSVs. Primeiro a plataforma monta um plano com o que entra, o que muda e o que é recusado; só depois você aplica.">
            <ImportFlow db={db} onApply={(plan, source) => { commit(plan.result, 'importação', `${source} · ${MODE_LABEL[plan.mode]} · ${plan.mudancas} ${plan.mudancas === 1 ? 'linha alterada' : 'linhas alteradas'}`, true); setMsg({ tone: 'info', text: `Importação aplicada: ${plan.mudancas} ${plan.mudancas === 1 ? 'linha' : 'linhas'} de ${source}. Um ponto de restauração foi guardado na aba Backup.` }) }} />
          </Card>
          <Card title="Como a importação protege os dados">
            <ul className="m-0 grid list-disc gap-1.5 pl-5 text-[0.92rem] text-muted">
              <li>A chave de cada linha é o ID. Mesmo ID atualiza a linha; ID novo cria. Sem ID, a plataforma monta um a partir dos campos que identificam o fato.</li>
              <li>Arquivo parcial só mexe nas colunas que traz: uma planilha com elenco_id e overall_base não apaga gols nem jogos.</li>
              <li>Célula vazia fica "sem registro". Zero só entra quando o arquivo diz zero.</li>
              <li>Linha com tipo errado, opção inexistente ou referência a um ID que não existe é recusada com o motivo, sem bloquear as demais.</li>
              <li>Se aplicar o plano criasse um erro de integridade novo, o botão de aplicar fica bloqueado.</li>
            </ul>
          </Card>
        </>
      )}

      {tab === 'exportar' && (
        <Card title="Exportar a carreira completa" hint={`${countRows(db)} registros em ${TABLE_NAMES.filter((t) => db[t].length > 0).length} tabelas. Todos os formatos levam IDs, relacionamentos e fontes.`}>
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 xl:grid-cols-3">
            {formats.map((f) => (
              <li key={f.id} className="flex flex-col rounded-xl border border-line p-4">
                <h3>{f.title}</h3>
                <p className="mt-1.5 flex-1 text-[0.9rem] text-muted">{f.text}</p>
                <button className="btn mt-3 self-start" disabled={!!busy} onClick={() => void run(f.id, f.go)}>{busy === f.id ? 'Gerando…' : `Baixar ${f.id}`}</button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {tab === 'tabelas' && (
        <Card pad={false} title={def.label} hint={`${shown.length}${shown.length !== list.length ? ` de ${list.length}` : ''} ${list.length === 1 ? 'linha' : 'linhas'} · chave: ${def.pk}. Clique no ID para editar.`}
          actions={<>
            <label className="sr-only" htmlFor="tabela">Tabela</label>
            <select id="tabela" className="input !w-auto" value={table} onChange={(e) => { setTable(e.target.value as TableName); setQ('') }}>
              {[...new Set(TABLE_NAMES.map((t) => TABLES[t].group))].map((g) => <optgroup key={g} label={g}>{TABLE_NAMES.filter((t) => TABLES[t].group === g).map((t) => <option key={t} value={t}>{TABLES[t].label} ({db[t].length})</option>)}</optgroup>)}
            </select>
            <label className="sr-only" htmlFor="busca-tabela">Buscar na tabela</label>
            <input id="busca-tabela" className="input !w-40" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn btn-sm" onClick={() => void saveFile(`${table}.csv`, toCsv(table, list), 'text/csv')}>Baixar CSV</button>
            <button className="btn btn-primary btn-sm" onClick={() => form.open({ table })}>Nova linha</button>
          </>}>
          <div className="narrow px-1 pb-2"><DataTable key={table} caption={`Tabela ${def.label}`} rows={shown} cols={cols} rowKey={(r) => pkOf(table, r)} limit={25} empty={list.length ? 'Nenhuma linha com essa busca.' : 'Tabela vazia. "Baixar CSV" entrega o modelo com os cabeçalhos para preencher.'} /></div>
        </Card>
      )}

      {tab === 'validacao' && (
        <>
          <Card title="Integridade do banco" hint="Chaves, campos obrigatórios, tipos, opções válidas, referências entre tabelas, duplicatas prováveis e coerência dos números.">
            <div className="grid grid-cols-3 gap-5">
              <Stat label="Erros" accent={errors.length > 0}>{errors.length}</Stat>
              <Stat label="Avisos">{warnings.length}</Stat>
              <Stat label="Registros verificados">{nf(countRows(db))}</Stat>
            </div>
            {issues.length === 0 && <p className="mt-4 text-win">Nenhum problema encontrado: todas as referências apontam para linhas que existem e não há ID repetido.</p>}
          </Card>
          {([['Erros', errors, 'chip-loss'], ['Avisos', warnings, 'chip-warn']] as const).map(([label, group, tone]) => group.length > 0 && (
            <Card key={label} title={label} hint={label === 'Avisos' ? 'Avisos não bloqueiam nada: apontam números que não fecham entre si ou linhas que parecem repetidas.' : 'Erros precisam de correção: a linha quebra uma regra do modelo.'} pad={false}>
              <ul className="m-0 list-none p-0">
                {group.slice(0, 80).map((i, k) => { const row = i.id ? (db[i.table] as unknown as Row[]).find((r) => pkOf(i.table, r) === i.id) : undefined; return (
                  <li key={k} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line px-5 py-2.5 last:border-0">
                    <span className={`chip ${tone}`}>{TABLES[i.table].label}</span>
                    <span className="min-w-0 flex-1">{i.message}</span>
                    {row && <button className="btn btn-ghost btn-sm" onClick={() => form.open({ table: i.table, row })}>Abrir {i.id}</button>}
                  </li>) })}
              </ul>
              {group.length > 80 && <p className="px-5 py-3 text-muted">E mais {group.length - 80}.</p>}
            </Card>
          ))}
        </>
      )}

      {tab === 'auditoria' && (
        <>
          <Card pad={false} title="Conciliação: campanha × registro de partidas" hint="O total de cada campanha (controle) comparado com o que o registro de partidas soma. Cobertura parcial é esperada quando só parte dos jogos foi recuperada.">
            {cov.length === 0 ? <p className="p-5 text-muted">Nenhuma campanha para conciliar.</p> : (
              <div className="overflow-x-auto px-1 pb-2">
                <table className="tbl">
                  <caption className="sr-only">Conciliação por campanha</caption>
                  <thead><tr><th scope="col">Temporada</th><th scope="col">Competição</th><th scope="col" className="num">Jogos (controle)</th><th scope="col" className="num">Jogos (registro)</th><th scope="col" className="num">Gols pró</th><th scope="col" className="num">Gols contra</th><th scope="col" className="num">Inferidos</th><th scope="col" className="num">Sem placar</th><th scope="col">Estado</th></tr></thead>
                  <tbody>{cov.map((c) => <tr key={c.campanha_id}><td>{seasonLabel(c.temporada_id)}</td><th scope="row">{compName(c.competicao_id)}</th><td className="num">{c.controle.jogos ?? <Missing />}</td><td className="num">{c.log.jogos}</td><td className="num">{c.log.gols_pro}<span className="text-muted"> / {c.controle.gols_pro ?? '?'}</span></td><td className="num">{c.log.gols_contra}<span className="text-muted"> / {c.controle.gols_contra ?? '?'}</span></td><td className="num">{c.log.inferidas}</td><td className="num">{c.log.semPlacar}</td><td><span className={`chip ${STATE[c.estado]}`}>{c.estado}</span></td></tr>)}</tbody>
                </table>
              </div>
            )}
          </Card>
          <div className="grid gap-5 xl:grid-cols-2">
            <Card title="Fontes dos dados" hint={prov.totalSemFonte ? `${prov.totalSemFonte} ${prov.totalSemFonte === 1 ? 'linha não tem' : 'linhas não têm'} fonte informada.` : 'Toda linha com campo de fonte aponta para uma fonte cadastrada.'}>
              <ul className="m-0 grid list-none gap-3 p-0">
                {prov.fontes.map((f) => <li key={f.fonte_id}><div className="flex flex-wrap items-baseline justify-between gap-x-3"><b>{f.descricao}</b><span className="tnum text-muted">{f.total} {f.total === 1 ? 'linha' : 'linhas'}</span></div><p className="mt-0.5 text-[0.84rem] text-muted"><span className="narrow">{f.fonte_id}</span>{f.tipo ? ` · ${f.tipo}` : ''}{Object.keys(f.porTabela).length ? ` · ${Object.entries(f.porTabela).map(([t, n]) => `${TABLES[t as TableName].label} ${n}`).join(', ')}` : ''}</p></li>)}
              </ul>
            </Card>
            <Card title="Preenchimento por tabela" hint="Quanto de cada tabela tem valor. O que está vazio aparece como 'sem registro' nas telas, nunca como zero.">
              <ul className="m-0 grid list-none gap-3 p-0">
                {fill.map((f) => (
                  <li key={f.table}>
                    <div className="flex items-baseline justify-between gap-3"><span><b>{TABLES[f.table].label}</b> <span className="text-muted">· {f.linhas} {f.linhas === 1 ? 'linha' : 'linhas'}</span></span><span className="tnum font-bold">{pct(f.preenchimento, 0)}</span></div>
                    <div className="bar-track mt-1 h-[6px]"><span className="bar-fill block" style={{ width: `${f.preenchimento * 100}%` }} /></div>
                    {f.colunasVazias.length > 0 && <p className="mt-1 text-[0.82rem] text-muted">Mais vazias: {f.colunasVazias.slice(0, 3).map((c) => `${c.label} (${c.vazias})`).join(', ')}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <Card title="Histórico de alterações" hint="As últimas 300 ações nesta carreira: edições, importações, restaurações." pad={false}>
            {career.log.length === 0 ? <p className="p-5 text-muted">Nenhuma alteração registrada desde que a carreira foi aberta.</p> : (
              <ol className="m-0 max-h-[26rem] list-none overflow-y-auto p-0">{career.log.slice(0, 120).map((l, i) => <li key={i} className="grid gap-x-4 border-b border-line px-5 py-2 text-[0.9rem] last:border-0 sm:grid-cols-[8.5rem_9rem_minmax(0,1fr)]"><span className="tnum text-muted">{when(l.em)}</span><b>{l.acao}</b><span className="text-muted">{l.detalhe}</span></li>)}</ol>
            )}
          </Card>
        </>
      )}

      {tab === 'backup' && (
        <>
          <div className="grid gap-5 xl:grid-cols-2">
            <Card title="Backup completo" hint={`Um arquivo com ${careers.length === 1 ? 'a sua carreira' : `as suas ${careers.length} carreiras`}, incluindo histórico de alterações e leituras da IA.`}>
              <button className="btn btn-primary" disabled={!!busy} onClick={() => void run('Backup', () => saveFile(`auxiliar-fc-backup-${stamp()}.json`, toBackup(careers), 'application/json'))}>Baixar backup</button>
              <p className="mt-3 text-[0.88rem] text-muted">Guarde o arquivo fora do navegador. Ele é a única cópia que sobrevive a limpar os dados do site ou trocar de computador fora do Claude.</p>
            </Card>
            <Card title="Restaurar de um backup" hint="Troca todas as carreiras pelas do arquivo. Cada carreira do arquivo passa pela mesma validação de uma importação.">
              <label className="grid gap-1 text-[0.86rem] font-semibold">Arquivo de backup (.json)<input type="file" accept=".json,application/json" className="input" onChange={(e) => { void restoreBackup(e.target.files?.[0]); e.target.value = '' }} /></label>
            </Card>
          </div>
          <Card title="Pontos de restauração" hint="Antes de importar, substituir, restaurar ou excluir, a plataforma guarda o estado anterior da carreira. Ficam os 6 mais recentes, só neste navegador." pad={false}>
            {points.length === 0 ? <p className="p-5 text-muted">Nenhum ponto guardado ainda. O primeiro aparece na próxima importação.</p> : (
              <ul className="m-0 list-none p-0">
                {points.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3 last:border-0">
                    <div className="min-w-0 flex-1"><b>{p.carreira.nome}</b><div className="text-[0.88rem] text-muted">{when(p.em)} · {p.motivo} · {countRows(p.carreira.db)} registros</div></div>
                    <button className="btn btn-sm" onClick={async () => { if (await ask(`Voltar "${p.carreira.nome}" ao estado de ${when(p.em)}? O estado atual fica guardado como novo ponto.`, 'Restaurar')) { restore(p.id); setMsg({ tone: 'info', text: `"${p.carreira.nome}" voltou ao estado de ${when(p.em)}.` }) } }}>Restaurar</button>
                    <button className="btn btn-ghost btn-sm" onClick={async () => { if (await ask(`Descartar o ponto de ${when(p.em)}? Não dá para desfazer.`, 'Descartar')) dropPoint(p.id) }}>Descartar</button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
      {tab !== 'tabelas' && tab !== 'importar' && countRows(db) === 0 && <Empty title="Carreira sem dados" action={<button className="btn btn-primary" onClick={() => setTab('importar')}>Importar</button>} />}
      {form.node}
    </div>
  )
}
