import { useEffect, useRef, useState } from 'react'
import { countRows, rows, type Career } from '../../domain/model'
import { nextSeasonId, seasonId as toSeasonId, type NewCareer } from '../../domain/career'
import { campaignsOf, clubOf, coachOf, leagueCampaign, seasonLabel, seasonsOf, titlesOf } from '../../domain/analytics'
import { demoCareer } from '../../domain/demo'
import { checkDb, errorsOf } from '../../domain/integrity'
import { useCareer, useStore } from '../../data/store'
import { careerFromRead, openShelf, shelf, type ShelfItem } from '../../data/package'
import { accentFor, monogram } from '../theme'
import { go } from '../hooks'
import { Card, Crest, Empty, Field, Missing, Modal, Note, OriginBadge } from '../components/ui'
import { loadFile } from '../components/ImportFlow'
import { useRecordForm } from '../components/RecordForm'
import { ask } from '../components/confirm'

const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) }

function NewCareerForm({ onClose }: { onClose: () => void }) {
  const createCareer = useStore((s) => s.createCareer)
  const [f, setF] = useState<NewCareer>({ nome: '', jogo: 'EA SPORTS FC 27', origem: 'save', clube: '', pais: '', cor: '#3d6fd6', treinador: '', temporada: '2026/27' })
  const [tried, setTried] = useState(false)
  const set = <K extends keyof NewCareer>(k: K, v: NewCareer[K]) => setF((x) => ({ ...x, [k]: v }))
  const miss = (k: 'nome' | 'clube' | 'treinador' | 'temporada') => (tried && !f[k].trim() ? 'Preencha este campo.' : undefined)
  const submit = () => {
    setTried(true)
    if (!f.nome.trim() || !f.clube.trim() || !f.treinador.trim() || !toSeasonId(f.temporada)) return
    createCareer(f)
    onClose()
    go('painel')
  }
  return (
    <Modal title="Nova carreira" onClose={onClose} wide>
      <form onSubmit={(e) => { e.preventDefault(); submit() }} noValidate className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        <Field label="Nome da carreira *" error={miss('nome')} className="sm:col-span-2">{(id, d) => <input id={id} aria-describedby={d} className="input" autoFocus value={f.nome} onChange={(e) => set('nome', e.target.value)} placeholder="Ex.: Reconstrução no Norte" />}</Field>
        <Field label="Clube *" error={miss('clube')}>{(id, d) => <input id={id} aria-describedby={d} className="input" value={f.clube} onChange={(e) => set('clube', e.target.value)} />}</Field>
        <Field label="País do clube">{(id) => <input id={id} className="input" value={f.pais} onChange={(e) => set('pais', e.target.value)} />}</Field>
        <Field label="Treinador *" error={miss('treinador')}>{(id, d) => <input id={id} aria-describedby={d} className="input" value={f.treinador} onChange={(e) => set('treinador', e.target.value)} />}</Field>
        <Field label="Primeira temporada *" error={miss('temporada')} help="No formato 2026/27.">{(id, d) => <input id={id} aria-describedby={d} className="input" value={f.temporada} onChange={(e) => set('temporada', e.target.value)} />}</Field>
        <Field label="Cor do clube" help="Dá o tom de toda a interface desta carreira.">{(id, d) => <div className="flex gap-2"><input type="color" aria-label="Escolher cor" className="h-10 w-12 flex-none cursor-pointer rounded-lg border border-line-strong bg-bg" value={f.cor} onChange={(e) => set('cor', e.target.value)} /><input id={id} aria-describedby={d} className="input" value={f.cor} onChange={(e) => set('cor', e.target.value)} /></div>}</Field>
        <Field label="Jogo">{(id) => <input id={id} className="input" value={f.jogo} onChange={(e) => set('jogo', e.target.value)} />}</Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-[0.86rem] font-semibold">Que dados esta carreira guarda?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([['save', 'Dados reais do meu save', 'O que você anotar ou importar do jogo.'], ['teste', 'Dados de teste', 'Números inventados, para experimentar. Fica marcada em todas as telas.']] as const).map(([v, t, s]) => (
              <label key={v} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${f.origem === v ? 'border-accent bg-raised' : 'border-line-strong'}`}>
                <input type="radio" name="origem" className="mt-1 accent-[var(--accent)]" checked={f.origem === v} onChange={() => set('origem', v)} />
                <span><span className="block font-semibold">{t}</span><span className="block text-[0.84rem] text-muted">{s}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button type="submit" className="btn btn-primary">Criar carreira</button></div>
      </form>
    </Modal>
  )
}

function EditCareerForm({ career, onClose }: { career: Career; onClose: () => void }) {
  const updateCareer = useStore((s) => s.updateCareer)
  const [f, setF] = useState({ nome: career.nome, jogo: career.jogo, descricao: career.descricao ?? '', origem: career.origem })
  return (
    <Modal title="Editar carreira" onClose={onClose}>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (!f.nome.trim()) return; updateCareer({ nome: f.nome.trim(), jogo: f.jogo.trim(), descricao: f.descricao.trim() || undefined, origem: f.origem }); onClose() }}>
        <Field label="Nome">{(id) => <input id={id} className="input" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />}</Field>
        <Field label="Jogo">{(id) => <input id={id} className="input" value={f.jogo} onChange={(e) => setF({ ...f, jogo: e.target.value })} />}</Field>
        <Field label="Descrição">{(id) => <textarea id={id} className="input" rows={3} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />}</Field>
        <Field label="Dados da carreira" help="Marque como teste qualquer carreira que tenha números inventados.">{(id, d) => <select id={id} aria-describedby={d} className="input" value={f.origem} onChange={(e) => setF({ ...f, origem: e.target.value as Career['origem'] })}><option value="save">Dados reais do save</option><option value="teste">Dados de teste</option></select>}</Field>
        <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button type="submit" className="btn btn-primary">Gravar</button></div>
      </form>
    </Modal>
  )
}

function SeasonForm({ career, onClose }: { career: Career; onClose: () => void }) {
  const startSeason = useStore((s) => s.startSeason)
  const commit = useStore((s) => s.commit)
  const seasons = seasonsOf(career.db)
  const last = seasons[seasons.length - 1]
  const [f, setF] = useState({ temporada: last ? seasonLabel(nextSeasonId(last.temporada_id)) : '2026/27', nome: '', clube_id: last?.clube_id ?? career.db.clubes[0]?.clube_id as string ?? '', treinador_id: last?.treinador_id ?? career.db.treinadores[0]?.treinador_id as string ?? '', copiar: !!last, encerrar: true })
  const [novoClube, setNovoClube] = useState({ nome: '', cor: '#3d6fd6' })
  const [novoTreinador, setNovoTreinador] = useState('')
  const [error, setError] = useState('')
  const submit = () => {
    try {
      let { clube_id, treinador_id } = f
      // Clube ou treinador novos entram antes, para a temporada já apontar para eles.
      if (clube_id === '+' || treinador_id === '+') {
        let db = career.db
        if (clube_id === '+') { if (!novoClube.nome.trim()) throw new Error('Informe o nome do novo clube.'); clube_id = novoClube.nome.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_'); db = { ...db, clubes: [...db.clubes.filter((c) => c.clube_id !== clube_id), { clube_id, nome: novoClube.nome.trim(), pais: null, cor: novoClube.cor, observacao: null }] } }
        if (treinador_id === '+') { if (!novoTreinador.trim()) throw new Error('Informe o nome do novo treinador.'); treinador_id = novoTreinador.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_'); db = { ...db, treinadores: [...db.treinadores.filter((c) => c.treinador_id !== treinador_id), { treinador_id, nome: novoTreinador.trim(), nome_no_jogo: null, observacao: null }] } }
        commit(db, 'inclusão', 'Clube ou treinador cadastrado para a nova temporada.')
      }
      const sameClub = clube_id === last?.clube_id
      startSeason({ temporada: f.temporada, nome: f.nome, clube_id, treinador_id, copiarElencoDe: f.copiar && last && sameClub ? last.temporada_id : undefined, encerrarAnteriores: f.encerrar })
      onClose()
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível abrir a temporada.') }
  }
  return (
    <Modal title="Abrir nova temporada" onClose={onClose} wide>
      <form className="grid gap-x-4 gap-y-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <Field label="Temporada *" help="No formato 2028/29.">{(id, d) => <input id={id} aria-describedby={d} className="input" autoFocus value={f.temporada} onChange={(e) => setF({ ...f, temporada: e.target.value })} />}</Field>
        <Field label="Nome da temporada" help="Opcional: o título que você dá a ela.">{(id, d) => <input id={id} aria-describedby={d} className="input" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />}</Field>
        <Field label="Clube" help="Mudou de clube? Escolha outro: a carreira continua a mesma.">{(id, d) => <select id={id} aria-describedby={d} className="input" value={f.clube_id} onChange={(e) => setF({ ...f, clube_id: e.target.value })}>{rows(career.db, 'clubes').map((c) => <option key={c.clube_id} value={c.clube_id}>{c.nome}</option>)}<option value="+">Outro clube…</option></select>}</Field>
        <Field label="Treinador">{(id) => <select id={id} className="input" value={f.treinador_id} onChange={(e) => setF({ ...f, treinador_id: e.target.value })}>{rows(career.db, 'treinadores').map((c) => <option key={c.treinador_id} value={c.treinador_id}>{c.nome}</option>)}<option value="+">Outro treinador…</option></select>}</Field>
        {f.clube_id === '+' && <Field label="Nome do novo clube *">{(id) => <div className="flex gap-2"><input type="color" aria-label="Cor do novo clube" className="h-10 w-12 flex-none cursor-pointer rounded-lg border border-line-strong bg-bg" value={novoClube.cor} onChange={(e) => setNovoClube({ ...novoClube, cor: e.target.value })} /><input id={id} className="input" value={novoClube.nome} onChange={(e) => setNovoClube({ ...novoClube, nome: e.target.value })} /></div>}</Field>}
        {f.treinador_id === '+' && <Field label="Nome do novo treinador *">{(id) => <input id={id} className="input" value={novoTreinador} onChange={(e) => setNovoTreinador(e.target.value)} />}</Field>}
        <div className="grid gap-2 sm:col-span-2">
          {last && <label className="flex items-start gap-2.5"><input type="checkbox" className="mt-1 accent-[var(--accent)]" checked={f.copiar && f.clube_id === last.clube_id} disabled={f.clube_id !== last.clube_id} onChange={(e) => setF({ ...f, copiar: e.target.checked })} /><span>Levar o elenco de {seasonLabel(last.temporada_id)} como ponto de partida<span className="block text-[0.84rem] text-muted">Mesmos jogadores, um ano mais velhos, com overall e contrato mantidos. Jogos, gols e assistências ficam em branco até você registrar.</span></span></label>}
          <label className="flex items-start gap-2.5"><input type="checkbox" className="mt-1 accent-[var(--accent)]" checked={f.encerrar} onChange={(e) => setF({ ...f, encerrar: e.target.checked })} /><span>Marcar as temporadas em andamento como encerradas</span></label>
        </div>
        {error && <div className="sm:col-span-2" role="alert"><Note tone="loss">{error}</Note></div>}
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button type="submit" className="btn btn-primary">Abrir temporada</button></div>
      </form>
    </Modal>
  )
}

function CareerCard({ career, open }: { career: Career; open: boolean }) {
  const selectCareer = useStore((s) => s.selectCareer)
  const db = career.db
  const seasons = seasonsOf(db)
  const last = seasons[seasons.length - 1]
  const club = last ? clubOf(db, last.temporada_id) : rows(db, 'clubes')[0]
  const theme = accentFor(club?.cor)
  const ativas = seasons.filter((s) => s.status === 'ativa').length
  return (
    <article className="card relative flex flex-col overflow-hidden" style={{ borderColor: open ? theme.accent : undefined }}>
      <div className="h-1.5" style={{ background: theme.accent }} />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <span style={{ ['--accent-ink' as string]: theme.ink }}><Crest name={monogram(club?.nome ?? career.nome)} color={theme.accent} size={44} /></span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[1.05rem]">{career.nome}</h3>
            <p className="truncate text-[0.86rem] text-muted">{[...new Set(seasons.map((s) => clubOf(db, s.temporada_id)?.nome).filter(Boolean))].join(' → ') || club?.nome || 'Sem clube'} · {career.jogo}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5"><OriginBadge origem={career.origem} />{open && <span className="chip chip-accent">Aberta agora</span>}</div>
        <dl className="m-0 grid grid-cols-3 gap-2 text-[0.84rem]">
          <div><dt className="narrow text-muted">Temporadas</dt><dd className="figure m-0 mt-1 text-[1.35rem]">{seasons.length}</dd><dd className="m-0 text-muted">{ativas ? `${ativas} em andamento` : 'todas encerradas'}</dd></div>
          <div><dt className="narrow text-muted">Títulos</dt><dd className="figure m-0 mt-1 text-[1.35rem]">{titlesOf(db).length}</dd></div>
          <div><dt className="narrow text-muted">Registros</dt><dd className="figure m-0 mt-1 text-[1.35rem]">{countRows(db).toLocaleString('pt-BR')}</dd></div>
        </dl>
        {career.descricao && <p className="text-[0.86rem] text-muted">{career.descricao}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className="text-[0.8rem] text-faint">Alterada em {when(career.atualizadaEm)}</span>
          <button className={`btn btn-sm ${open ? '' : 'btn-primary'}`} onClick={() => { selectCareer(career.id); go('painel') }}>{open ? 'Ir para o painel' : 'Abrir'}</button>
        </div>
      </div>
    </article>
  )
}

function CareerDetail({ career }: { career: Career }) {
  const db = career.db
  const deleteCareer = useStore((s) => s.deleteCareer)
  const commit = useStore((s) => s.commit)
  const selectSeason = useStore((s) => s.selectSeason)
  const form = useRecordForm()
  const [modal, setModal] = useState<'season' | 'edit' | undefined>()
  const seasons = seasonsOf(db)
  const issues = errorsOf(checkDb(db)).length
  const toggle = (tid: string, status: string | null) => commit({ ...db, temporadas: db.temporadas.map((t) => (t.temporada_id === tid ? { ...t, status: status === 'ativa' ? 'encerrada' : 'ativa' } : t)) }, 'edição', `Temporada ${tid} marcada como ${status === 'ativa' ? 'encerrada' : 'em andamento'}.`)
  const remove = async () => { if (await ask(`Excluir a carreira "${career.nome}" com seus ${countRows(db)} registros? Um ponto de restauração fica guardado neste navegador, na Central de dados.`, 'Excluir carreira')) deleteCareer(career.id) }
  const clubs = rows(db, 'clubes'), coaches = rows(db, 'treinadores')
  return (
    <div className="grid gap-5">
      <Card title={`Temporadas de ${career.nome}`} hint="A carreira acompanha você por qualquer clube: cada temporada aponta para o clube e o treinador daquele ano."
        actions={<><button className="btn btn-primary" onClick={() => setModal('season')}>Abrir nova temporada</button><button className="btn" onClick={() => setModal('edit')}>Editar carreira</button><button className="btn btn-danger" onClick={remove}>Excluir</button></>}>
        {seasons.length === 0 ? <Empty title="Nenhuma temporada" action={<button className="btn btn-primary" onClick={() => setModal('season')}>Abrir a primeira temporada</button>} /> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <caption className="sr-only">Temporadas da carreira</caption>
              <thead><tr><th scope="col">Temporada</th><th scope="col">Clube</th><th scope="col">Treinador</th><th scope="col">Situação</th><th scope="col">Liga</th><th scope="col">Títulos</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>
                {seasons.map((t) => {
                  const liga = leagueCampaign(db, t.temporada_id), titulos = titlesOf(db, t.temporada_id)
                  return (
                    <tr key={t.temporada_id}>
                      <th scope="row" className="!text-text"><a className="link wide" href="#painel" onClick={() => selectSeason(t.temporada_id)}>{seasonLabel(t.temporada_id)}</a>{t.nome && <span className="block text-[0.84rem] font-normal text-muted">{t.nome}</span>}</th>
                      <td>{clubOf(db, t.temporada_id)?.nome ?? <Missing />}</td>
                      <td>{coachOf(db, t.temporada_id)?.nome ?? <Missing />}{coachOf(db, t.temporada_id)?.nome_no_jogo && <span className="block text-[0.82rem] text-muted">no jogo: {coachOf(db, t.temporada_id)!.nome_no_jogo}</span>}</td>
                      <td><span className={`chip ${t.status === 'ativa' ? 'chip-info' : ''}`}>{t.status === 'ativa' ? 'Em andamento' : t.status === 'encerrada' ? 'Encerrada' : 'Não informada'}</span></td>
                      <td>{liga?.posicao != null ? `${liga.posicao}º, ${liga.pontos ?? '?'} pts` : <Missing why="Posição na liga não registrada" />}</td>
                      <td>{titulos.length ? titulos.map((c) => c.competicao?.nome ?? c.competicao_id).join(', ') : campaignsOf(db, t.temporada_id).length ? 'Nenhum' : <Missing why="Sem campanhas registradas" />}</td>
                      <td className="whitespace-nowrap text-right"><button className="btn btn-ghost btn-sm" onClick={() => toggle(t.temporada_id, t.status)}>{t.status === 'ativa' ? 'Encerrar' : 'Reabrir'}</button><button className="btn btn-ghost btn-sm" onClick={() => form.open({ table: 'temporadas', row: t as never })}>Editar</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {issues > 0 && <div className="mt-4"><Note tone="warn">Esta carreira tem {issues} {issues === 1 ? 'erro' : 'erros'} de integridade. <a className="link" href="#dados/validacao">Ver na Central de dados</a>.</Note></div>}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Objetivos e conquistas" hint="Metas de cada temporada e os títulos que vieram." actions={seasons.length > 0 && <button className="btn btn-sm" onClick={() => form.open({ table: 'objetivos', defaults: { temporada_id: seasons[seasons.length - 1].temporada_id, estado: 'pendente', fonte_id: db.fontes.some((x) => x.fonte_id === 'MANUAL') ? 'MANUAL' : null } })}>Novo objetivo</button>}>
          {seasons.length === 0 ? <p className="text-muted">Abra uma temporada para registrar objetivos.</p> : (
            <div className="grid gap-4">
              {[...seasons].reverse().map((t) => {
                const objetivos = rows(db, 'objetivos').filter((o) => o.temporada_id === t.temporada_id), titulos = titlesOf(db, t.temporada_id)
                return (
                  <div key={t.temporada_id}>
                    <h3 className="mb-2">{seasonLabel(t.temporada_id)}</h3>
                    {titulos.length > 0 && <div className="mb-2 flex flex-wrap gap-1.5">{titulos.map((c) => <span key={c.campanha_id} className="chip chip-accent"><svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1h6v3.5a3 3 0 01-6 0zM6 7.5v2M4 11h4" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>{c.competicao?.nome ?? c.competicao_id}</span>)}</div>}
                    {objetivos.length === 0 ? <p className="text-[0.88rem] text-muted">{titulos.length ? 'Nenhum objetivo registrado.' : 'Nenhum objetivo nem título registrado.'}</p> : (
                      <ul className="m-0 grid list-none gap-1.5 p-0">
                        {objetivos.map((o) => (
                          <li key={o.objetivo_id} className="flex items-center justify-between gap-3">
                            <span className="min-w-0">{o.descricao}</span>
                            <span className="flex flex-none items-center gap-1.5"><span className={`chip ${o.estado === 'cumprido' ? 'chip-win' : o.estado === 'não cumprido' ? 'chip-loss' : ''}`}>{o.estado === 'cumprido' ? '✓ Cumprido' : o.estado === 'não cumprido' ? '✕ Não cumprido' : 'Pendente'}</span><button className="btn btn-ghost btn-sm" onClick={() => form.open({ table: 'objetivos', row: o as never })}>Editar</button></span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </Card>
        <Card title="Clubes e treinadores" hint="Quem passou por esta carreira." actions={<><button className="btn btn-sm" onClick={() => form.open({ table: 'clubes' })}>Novo clube</button><button className="btn btn-sm" onClick={() => form.open({ table: 'treinadores' })}>Novo treinador</button></>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <ul className="m-0 grid list-none gap-2.5 p-0">
              {clubs.map((c) => { const used = seasons.filter((s) => s.clube_id === c.clube_id); const th = accentFor(c.cor); return (
                <li key={c.clube_id} className="flex items-center gap-2.5">
                  <span style={{ ['--accent-ink' as string]: th.ink }}><Crest name={monogram(c.nome)} color={th.accent} size={32} /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.nome}</span><span className="block text-[0.82rem] text-muted">{used.length ? used.map((s) => seasonLabel(s.temporada_id)).join(', ') : 'sem temporada'}</span></span>
                  <button className="btn btn-ghost btn-sm" onClick={() => form.open({ table: 'clubes', row: c as never })}>Editar</button>
                </li>) })}
            </ul>
            <ul className="m-0 grid list-none gap-2.5 p-0">
              {coaches.map((c) => { const used = seasons.filter((s) => s.treinador_id === c.treinador_id); return (
                <li key={c.treinador_id} className="flex items-center gap-2.5">
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.nome}</span><span className="block text-[0.82rem] text-muted">{used.length ? used.map((s) => seasonLabel(s.temporada_id)).join(', ') : 'sem temporada'}</span></span>
                  <button className="btn btn-ghost btn-sm" onClick={() => form.open({ table: 'treinadores', row: c as never })}>Editar</button>
                </li>) })}
            </ul>
          </div>
        </Card>
      </div>
      {modal === 'season' && <SeasonForm career={career} onClose={() => setModal(undefined)} />}
      {modal === 'edit' && <EditCareerForm career={career} onClose={() => setModal(undefined)} />}
      {form.node}
    </div>
  )
}

export function Careers() {
  const careers = useStore((s) => s.careers)
  const addCareer = useStore((s) => s.addCareer)
  const current = useCareer()
  const [creating, setCreating] = useState(false)
  const [items, setItems] = useState<ShelfItem[]>([])
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState<{ tone: 'info' | 'loss'; text: string } | undefined>()
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => { void shelf().then(setItems) }, [])

  const confirmReplace = async (c: Career) => !careers.some((x) => x.id === c.id) || (await ask(`Já existe uma carreira "${careers.find((x) => x.id === c.id)!.nome}" vinda deste mesmo arquivo. Substituir pelo conteúdo do arquivo? O estado atual fica guardado como ponto de restauração.`, 'Substituir'))
  const run = async (label: string, job: () => Promise<{ career: Career; recusadas?: number }>, motivo: string) => {
    setBusy(label); setMessage(undefined)
    try {
      const { career, recusadas } = await job()
      if (!(await confirmReplace(career))) return
      addCareer(career, motivo)
      setMessage({ tone: 'info', text: `"${career.nome}" aberta com ${countRows(career.db)} registros${recusadas ? `; ${recusadas} linhas do arquivo foram recusadas (detalhes na Central de dados)` : ''}.` })
    } catch (e) { setMessage({ tone: 'loss', text: e instanceof Error ? e.message : 'Não foi possível abrir o arquivo.' }) }
    finally { setBusy('') }
  }
  const fromShelf = (item: ShelfItem) => run(item.file, async () => { const o = await openShelf(item); return { career: o.career, recusadas: o.plan.problems.filter((p) => p.level === 'erro').length } }, `Acervo ${item.file}`)
  const fromFile = (f: File) => run('arquivo', async () => {
    const { read, name } = await loadFile(f)
    if (read.backup) throw new Error('Este arquivo é um backup completo. Restaure-o na Central de dados, aba Backup.')
    const o = careerFromRead(read, name.replace(/\.[a-z0-9]+$/i, ''))
    return { career: o.career, recusadas: o.plan.problems.filter((p) => p.level === 'erro').length }
  }, `Arquivo ${f.name}`)

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" onClick={() => setCreating(true)}>Nova carreira</button>
        <input ref={file} id="career-file" type="file" className="sr-only" accept=".json,.xlsx,.sqlite,.sqlite3,.db,.zip" onChange={(e) => { const f = e.target.files?.[0]; if (f) void fromFile(f); e.target.value = '' }} />
        <label htmlFor="career-file" className="btn cursor-pointer">{busy === 'arquivo' ? 'Lendo…' : 'Criar a partir de um arquivo'}</label>
        <button className="btn" disabled={!!busy} onClick={() => run('teste', async () => ({ career: demoCareer() }), 'Carreira de teste gerada')}>Criar carreira de teste</button>
      </div>
      {message && <div role="status"><Note tone={message.tone}>{message.text}</Note></div>}

      {careers.length === 0 ? (
        <Empty title="Nenhuma carreira ainda">Crie uma carreira do zero, abra um arquivo exportado (JSON, Excel, SQLite ou .zip de CSVs) ou carregue um dos acervos abaixo. Cada carreira tem o próprio banco: clubes, treinadores, temporadas, elenco, partidas e mercado.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{careers.map((c) => <CareerCard key={c.id} career={c} open={c.id === current?.id} />)}</div>
      )}

      {items.length > 0 && (
        <Card title="Acervos que acompanham a plataforma" hint="Bancos históricos prontos para abrir. Os dados entram pelo mesmo validador de qualquer importação, com IDs e fontes preservados.">
          <ul className="m-0 grid list-none gap-3 p-0">
            {items.map((item) => {
              const loaded = careers.some((c) => c.id === item.file.replace(/\.json$/, ''))
              return (
                <li key={item.file} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3.5">
                  <div className="min-w-0"><div className="font-semibold">{item.nome}</div>{item.descricao && <div className="text-[0.86rem] text-muted">{item.descricao}</div>}<div className="mt-1.5"><OriginBadge origem={item.origem === 'teste' ? 'teste' : 'save'} /></div></div>
                  <button className="btn" disabled={!!busy} onClick={() => fromShelf(item)}>{busy === item.file ? 'Carregando…' : loaded ? 'Carregar de novo' : 'Carregar acervo'}</button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      {current && <CareerDetail career={current} />}
      {creating && <NewCareerForm onClose={() => setCreating(false)} />}
    </div>
  )
}
