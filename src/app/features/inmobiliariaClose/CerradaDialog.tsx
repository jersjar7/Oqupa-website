// PLN-03 — «Cerraste Tangarará» (concept F71 w-close-done), over Mis
// propiedades right after the close, from the server's own answer (how many
// listings came back, the last day to reopen). REABRIR runs
// inmobiliaria.reopen from his own account; the server checks the 30 days and
// that he is in no other inmobiliaria, and its sentence is shown as it is
// (the screens for those refusals are not drawn: missing-designs).
//
// Only right after the close: the facts travel in the navigation's state,
// which is forgotten as soon as the window opens, so a reload or Atrás shows
// nothing (reopening later is not drawn).
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import { useAuthStore } from '@/stores/authStore'
import { newIdempotencyKey } from '@/app/features/inmobiliaria/services/membershipService'
import { reopenInmobiliaria } from './closeService'
import { doneLine } from './closeWords'
import { CLOSED_STATE_KEY } from './closeSwitches'

interface Closed { inmId: string; name: string; returned: number; reopenUntilWords: string }

const ID = /^[A-Za-z0-9]{1,120}$/

export function closedFrom(state: unknown): Closed | null {
  const c = (state as Record<string, unknown> | null)?.[CLOSED_STATE_KEY] as Record<string, unknown> | undefined
  if (!c || typeof c !== 'object') return null
  if (typeof c.inmId !== 'string' || !ID.test(c.inmId) || typeof c.name !== 'string' || !c.name) return null
  return {
    inmId: c.inmId,
    name: c.name,
    returned: typeof c.returned === 'number' && Number.isInteger(c.returned) && c.returned >= 0 ? c.returned : 0,
    reopenUntilWords: typeof c.reopenUntilWords === 'string' ? c.reopenUntilWords : '',
  }
}

export default function CerradaDialog() {
  const location = useLocation()
  const uid = useAuthStore((s: { firebaseUser: { uid: string } | null }) => s.firebaseUser?.uid ?? null)
  const [closed, setClosed] = useState<Closed | null>(() => closedFrom(location.state))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef<string | null>(null)
  // A reopen whose answer was lost may have applied.
  const lost = useRef(false)

  useEffect(() => {
    // Forget the state at once, so a reload, Atrás or Adelante never opens it again.
    try { window.history.replaceState({ ...window.history.state, usr: null }, '') } catch { /* keep going */ }
  }, [])

  if (!closed) return null

  function dismiss() {
    if (saving) return
    if (lost.current) {
      window.location.assign('/app')
      return
    }
    setClosed(null)
  }

  async function reopen() {
    if (saving || !uid || !closed) return
    setSaving(true)
    setError(null)
    key.current ??= newIdempotencyKey()
    const out = await reopenInmobiliaria(uid, closed.inmId, key.current)
    if (out.ok) {
      // He is its administrador again: the whole site is read again.
      window.location.assign('/app')
      return
    }
    setSaving(false)
    if (!out.thrown) key.current = null
    lost.current = out.thrown
    setError(out.message)
  }

  return (
    <Modal isOpen onClose={dismiss} title={`Cerraste ${closed.name}`}>
      <div className="flex flex-col gap-4">
        <p className="text-base text-ink-secondary">{doneLine(closed.returned, closed.name, closed.reopenUntilWords)}</p>
        {error && (
          <p role="alert" className="flex items-start gap-1.5 text-[15px] leading-5 text-error-strong">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-[17px] w-[17px] shrink-0 text-error" />{error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2.5 sm:grid sm:grid-cols-2">
          <Button variant="outline" className="w-full" onClick={() => void reopen()} isLoading={saving}>
            Reabrir {closed.name}
          </Button>
          <Button variant="main" className="w-full" onClick={dismiss} disabled={saving}>Entendido</Button>
        </div>
      </div>
    </Modal>
  )
}
