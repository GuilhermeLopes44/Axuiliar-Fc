import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import type { Career } from '../domain/types'
import { normalizeCareer } from '../domain/normalize'
import { saveFile } from '../platform'
import { useCloudStatus, type CloudStatus } from '../cloud'
import { ask, ConfirmHost } from '../components/confirm'
import { demoCareer } from '../domain/demo'
import { Field, Modal } from '../components/ui'

interface RepoEntry { file: string; name: string; club: string; updatedAt?: string }

/** Entrega a carreira como arquivo .json. */
export const exportCareer = (c: Career) => saveFile(`${c.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'carreira'}.json`, JSON.stringify(c, null, 2))

const WHERE: Record<CloudStatus, string> = {
  conta: 'Os dados ficam salvos na sua conta do Claude e aparecem em qualquer aparelho em que você abrir esta página.',
  conectando: 'Buscando os dados salvos na sua conta do Claude…',
  falhou: 'Não consegui falar com a sua conta do Claude agora. O que você fizer fica salvo neste navegador; recarregue a página para tentar de novo.',
  navegador: 'Os dados ficam salvos neste navegador. Use Exportar para guardar uma cópia ou levar a carreira para outro aparelho.',
}

export function Home() {
  const { careers, selectCareer, deleteCareer, importCareer, createCareer } = useStore()
  const [creating, setCreating] = useState(false)
  const [repo, setRepo] = useState<RepoEntry[]>([])
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)

  // Carreiras guardadas junto com o app (pasta public/careers do repositório).
  useEffect(() => {
    fetch('./careers/index.json').then((r) => (r.ok ? r.json() : [])).then((x) => Array.isArray(x) && setRepo(x)).catch(() => {})
  }, [])

  const cloud = useCloudStatus()
  const load = async (raw: unknown) => {
    const c = normalizeCareer(raw)
    if (!c) { setError('Esse arquivo não é uma carreira do Auxiliar FC.'); return }
    if (careers.some((x) => x.id === c.id) && !(await ask(`Já existe "${c.name}" aqui. Substituir pela versão do arquivo?`, 'Substituir'))) return
    setError('')
    importCareer(c)
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-8">
      <h1 className="text-4xl">Auxiliar FC</h1>
      <p className="mt-2 max-w-2xl text-lg text-mute">
        Seu auxiliar técnico para o modo carreira: mostra onde o elenco está fraco, quem renovar, vender ou emprestar e o que procurar no mercado.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={() => setCreating(true)}>Nova carreira</button>
        <button className="btn" onClick={() => file.current?.click()}>Abrir arquivo de carreira</button>
        <button className="btn" onClick={() => importCareer(demoCareer())}>Ver carreira de exemplo</button>
        <input
          ref={file} type="file" accept=".json,application/json" className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            try { await load(JSON.parse(await f.text())) } catch { setError('Não consegui ler o arquivo. Ele precisa ser o .json exportado pelo app.') }
            e.target.value = ''
          }}
        />
      </div>
      {error && <p className="mt-3 font-semibold text-[#b3261e]">{error}</p>}

      <h2 className="mt-10">Suas carreiras</h2>
      {careers.length === 0 ? (
        <p className="mt-2 text-mute">Nenhuma carreira ainda. Crie uma ou abra o exemplo para conhecer o app.</p>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {careers.map((c) => (
            <li key={c.id} className="card overflow-hidden">
              <div className="h-1.5" style={{ background: c.color }} />
              <div className="p-4">
                <h3 className="text-lg">{c.name}</h3>
                <p className="text-sm text-mute">{c.club}, {c.game}. {c.seasons.length} temporada{c.seasons.length === 1 ? '' : 's'} ({c.seasons.map((s) => s.label).join(', ')})</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn btn-primary" onClick={() => selectCareer(c.id)}>Abrir</button>
                  <button className="btn" onClick={() => exportCareer(c)}>Exportar</button>
                  <button className="btn btn-ghost btn-danger" onClick={async () => (await ask(`Excluir "${c.name}" com todas as temporadas? Exporte antes se quiser guardar uma cópia.`, 'Excluir')) && deleteCareer(c.id)}>Excluir</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {repo.length > 0 && (
        <>
          <h2 className="mt-10">Carreiras do repositório</h2>
          <p className="mt-1 text-mute">Bancos de dados já preparados e guardados junto com o app.</p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {repo.map((r) => (
              <li key={r.file} className="card flex items-center justify-between gap-3 p-4">
                <div>
                  <h3>{r.name}</h3>
                  <p className="text-sm text-mute">{r.club}{r.updatedAt ? `, atualizado em ${new Date(r.updatedAt).toLocaleDateString('pt-BR')}` : ''}</p>
                </div>
                <button className="btn" onClick={() => fetch(`./careers/${r.file}`).then((x) => x.json()).then(load).catch(() => setError('Não consegui carregar essa carreira.'))}>Carregar</button>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-10 max-w-2xl text-sm text-mute">
        {WHERE[cloud]}
      </p>
      <ConfirmHost />

      {creating && <NewCareer onClose={() => setCreating(false)} onCreate={(v) => { createCareer(v); setCreating(false) }} />}
    </main>
  )
}

function NewCareer({ onClose, onCreate }: { onClose: () => void; onCreate: (v: { name: string; club: string; game: string; currency: string; color: string; firstSeason: string }) => void }) {
  const [v, setV] = useState({ name: '', club: '', game: 'EA SPORTS FC 27', currency: '€', color: '#c8102e', firstSeason: '2026/27' })
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value })
  return (
    <Modal title="Nova carreira" onClose={onClose}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onCreate({ ...v, name: v.name || v.club }) }}>
        <Field label="Clube"><input className="input" required autoFocus value={v.club} onChange={set('club')} placeholder="Manchester United" /></Field>
        <Field label="Nome da carreira" hint="Opcional. Ajuda a separar dois saves do mesmo clube."><input className="input" value={v.name} onChange={set('name')} placeholder={v.club || 'Carreira principal'} /></Field>
        <Field label="Jogo"><input className="input" value={v.game} onChange={set('game')} /></Field>
        <Field label="Primeira temporada"><input className="input" required value={v.firstSeason} onChange={set('firstSeason')} placeholder="2026/27" /></Field>
        <Field label="Moeda">
          <select className="input" value={v.currency} onChange={set('currency')}>{['€', '£', '$', 'R$'].map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="Cor do clube"><input type="color" className="input h-10 p-1" value={v.color} onChange={set('color')} /></Field>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary">Criar carreira</button>
        </div>
      </form>
    </Modal>
  )
}
