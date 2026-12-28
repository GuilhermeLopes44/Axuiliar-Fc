import { useSyncExternalStore } from 'react'
import { Modal } from './ui'

// Confirmação desenhada pelo próprio app: o confirm() do navegador não funciona dentro do Claude.

interface Pending { message: string; yes: string; resolve: (ok: boolean) => void }
let pending: Pending | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function ask(message: string, yes = 'Confirmar'): Promise<boolean> {
  pending?.resolve(false)
  return new Promise((resolve) => { pending = { message, yes, resolve }; emit() })
}

export function ConfirmHost() {
  const p = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => pending)
  if (!p) return null
  const done = (ok: boolean) => { pending = undefined; emit(); p.resolve(ok) }
  return (
    <Modal title="Confirmar" onClose={() => done(false)}>
      <p>{p.message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn" autoFocus onClick={() => done(false)}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => done(true)}>{p.yes}</button>
      </div>
    </Modal>
  )
}
