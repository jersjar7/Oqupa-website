// ACC-05 — "Pedir entrar" on the "RUC ya registrado" card (concept
// w-rucclaimed, A-H22; the waiting state A-H5). The person asks to join by the
// RUC she typed; one admin's SÍ makes her a member. While it waits she sees
// until when, and RETIRAR. Every refusal is the server's Spanish message.
// With membershipJoin off the card keeps ACC-03's one line.
//
// PRO-13 (behind `webAsesorStates`): an approved asesor whose ask lands on a
// Gratis inmobiliaria with no free place (PRO-00's request.noPlace) goes to
// Soy asesor, which shows «… aún no tiene un lugar libre» (concept C75).
//
// COV-02 (behind `webConceptAlign`, concept w-rucclaimed-waiting F33): the
// waiting box as drawn — a clock, «Falta que … confirme», until when, and
// Retirar at its side.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock } from 'lucide-react'
import { useConceptAlign } from '@/lib/conceptAlign'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useAuthStore } from '@/stores/authStore'
import Button from '@/app/components/ui/Button'
import { useMembershipJoinOn } from '../inmobiliariaSwitches'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { SUPPORT_EMAIL } from '@/app/features/help/helpModel'
import { dayMonth, newIdempotencyKey, readMine, requestToJoin, withdrawRequest } from '../services/membershipService'

const ASK_HINT = 'Si trabajas ahí, pide a quien la administra que te invite.'

interface Props {
  ruc: string
  name: string
  /** FIX-Q-w-ruc: the phone drawing (m-w-rucclaimed) also offers «Soy representante legal». */
  phone?: boolean
}

export default function JoinRequest({ ruc, name, phone = false }: Props) {
  const on = useMembershipJoinOn()
  const uid = useAuthStore((s: { firebaseUser: { uid: string } | null }) => s.firebaseUser?.uid ?? null)
  const approved = useAuthStore((s: { user: { isVerifiedRealtor?: boolean } | null }) => s.user?.isVerifiedRealtor === true)
  const asesorStates = useCapabilitySwitch('webAsesorStates')
  const drawn = useConceptAlign()
  const navigate = useNavigate()
  const [pending, setPending] = useState<{ inmName: string; expiresAt: number | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // One key per attempt: a retry after a lost answer is the same command.
  const askKey = useRef<string | null>(null)
  const withdrawKey = useRef<string | null>(null)

  useEffect(() => {
    if (!on || !uid) return
    let live = true
    void readMine(uid).then((out) => {
      if (!live || !out.ok || !out.mine.request) return
      // PRO-13: no free place is told on Soy asesor, not by this card.
      if (asesorStates && approved && out.mine.request.noPlace) navigate('/app/realtor-registration')
      else setPending(out.mine.request)
    })
    return () => { live = false }
  }, [on, uid, asesorStates, approved, navigate])

  if (!on || !uid) return <p className="mt-3 text-[15px] leading-[21px] text-ink">{ASK_HINT}</p>

  async function ask() {
    if (!uid || busy) return
    setBusy(true)
    setError(null)
    askKey.current ??= newIdempotencyKey()
    const out = await requestToJoin(uid, ruc, askKey.current)
    if (out.ok) {
      askKey.current = null
      // Still busy while this re-read runs: no second ask with a fresh key.
      if (asesorStates && approved) {
        const mine = await readMine(uid)
        if (mine.ok && mine.mine.request?.noPlace) {
          navigate('/app/realtor-registration')
          return
        }
      }
      setBusy(false)
      setPending({ inmName: out.inmName || name, expiresAt: out.expiresAt })
    } else {
      setBusy(false)
      if (!out.thrown) askKey.current = null
      setError(out.message)
    }
  }

  async function withdraw() {
    if (!uid || busy) return
    setBusy(true)
    setError(null)
    withdrawKey.current ??= newIdempotencyKey()
    const out = await withdrawRequest(uid, withdrawKey.current)
    setBusy(false)
    if (out.ok || (!out.thrown && out.reason === 'not_requested')) {
      withdrawKey.current = null
      setPending(null)
    } else {
      if (!out.thrown) withdrawKey.current = null
      setError(out.message)
    }
  }

  if (pending && drawn) {
    return (
      <div data-testid="join-waiting" className="mt-4 rounded-[16px] bg-green-soft px-4 py-4 sm:px-5">
        {/* Retirar beside the text on a computer; under it on a phone, so the text keeps its width. */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
          <Clock data-testid="join-waiting-clock" aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-secondary" strokeWidth={1.9} />
          <div className="min-w-0 flex-1">
            <p className="font-sans text-[17px] font-medium leading-6 text-secondary">Falta que {pending.inmName} confirme</p>
            <p className="mt-0.5 text-[15px] leading-[21px] text-ink">
              {`Un administrador tiene que aceptarte.${pending.expiresAt !== null ? ` Tu pedido vence el ${dayMonth(pending.expiresAt)}.` : ''}`}
            </p>
            {error && <p role="alert" className="mt-2 text-[15px] text-error-strong">{error}</p>}
          </div>
          {/* A quiet link, as drawn: the ask is not undone by a big button. */}
          <button
            type="button"
            disabled={busy}
            aria-busy={busy || undefined}
            onClick={() => void withdraw()}
            className={`col-start-2 -ml-3 mt-1 justify-self-start sm:col-start-3 sm:-my-2 sm:ml-0 sm:mt-0 min-h-11 shrink-0 cursor-pointer rounded-full px-3 font-sans text-[16px] font-medium text-secondary hover:bg-green-soft2 disabled:cursor-default disabled:opacity-60 ${FOCUS_RING}`}
          >
            Retirar
          </button>
        </div>
      </div>
    )
  }

  if (pending) {
    return (
      <div className="mt-4 rounded-[14px] bg-green-soft px-4 py-3">
        <p className="font-sans font-medium text-green-d">Falta que {pending.inmName} confirme</p>
        <p className="mt-1 text-[15px] leading-[21px] text-ink">
          Un administrador tiene que aceptarte.
          {pending.expiresAt !== null ? ` Tu pedido vence el ${dayMonth(pending.expiresAt)}.` : ''}
        </p>
        {error && <p role="alert" className="mt-2 text-[15px] text-error-strong">{error}</p>}
        <Button variant="ghost" size="sm" className="mt-2 -ml-3" onClick={() => void withdraw()} isLoading={busy}>
          Retirar
        </Button>
      </div>
    )
  }

  const legalMail = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Soy representante legal de ${name}`)}`
  return (
    <div className="mt-3">
      <p className="text-[15px] leading-[21px] text-ink">
        {phone && drawn
          ? 'Si trabajas ahí, pide entrar. Si eres representante legal, confirma tu identidad para administrarla.'
          : 'Si trabajas ahí, pide entrar. Un administrador te acepta.'}
      </p>
      {error && <p role="alert" className="mt-2 text-[15px] text-error-strong">{error}</p>}
      <Button variant="main" className="mt-3 w-full sm:w-auto" onClick={() => void ask()} isLoading={busy}>
        Pedir entrar
      </Button>
      {phone && drawn && (
        <a
          href={legalMail}
          className={`mt-3 flex min-h-[52px] w-full items-center justify-center rounded-full bg-white px-3 font-sans text-[15px] font-bold uppercase tracking-[0.5px] whitespace-nowrap text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft ${FOCUS_RING}`}
        >
          Soy representante legal
        </a>
      )}
    </div>
  )
}
