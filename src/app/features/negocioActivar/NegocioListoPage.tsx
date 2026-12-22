// NEG-28 — «Negocio activo» (concept F9 / L70; Web PDF pp. 323, 571): where Stripe sends the buyer back to after
// paying. It says «Oqupa Negocio está activo» only when the plan really is active — read from the server the way
// Stripe's events wrote it — never on the strength of the redirect alone. The events usually land within seconds,
// so it asks a few times; after a minute with no plan it quietly goes to the Resumen (the receipt is by email).
import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Check } from 'lucide-react'
import { Spinner } from '@/app/components/ui'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { setPrivatePage } from '@/lib/analyticsSuppression'
import { useAccountContext } from '@/app/features/account/accountContext'
import { readTeam } from '@/app/features/inmobiliaria/services/membershipService'
import NotFoundPage from '@/pages/NotFoundPage'
import NegocioFlowHeader from './NegocioFlowHeader'
import { NEGOCIO_BILLING_SWITCH } from './NegocioActivarPage'

export const POLL_MS = 3000
export const GIVE_UP_MS = 60_000

const BTN = 'flex min-h-[48px] items-center justify-center rounded-full px-6 font-sans text-sm font-bold uppercase tracking-[1px]'

export default function NegocioListoPage() {
  const on = useCapabilitySwitchState(NEGOCIO_BILLING_SWITCH)
  const { ctx, settled } = useAccountContext()
  useDocumentMeta({ title: 'Oqupa Negocio está activo - Oqupa', description: 'Tu plan Negocio está activo.', url: 'https://oqupa.com/negocio/listo' })
  useEffect(() => { setPrivatePage(true); return () => setPrivatePage(false) }, [])

  if (on === 'loading') return null
  if (!on) return <NotFoundPage />
  if (!settled) return <Waiting />
  if (!ctx || ctx.kind !== 'member' || ctx.role !== 'admin') return <Navigate to="/app" replace />
  return <Confirm inmId={ctx.inmId} />
}

const Waiting = () => <div className="flex min-h-[60vh] items-center justify-center"><Spinner size="lg" /></div>

function Confirm({ inmId }: { inmId: string }) {
  const [state, setState] = useState<'waiting' | 'active' | 'gaveUp'>('waiting')

  useEffect(() => {
    let live = true
    const started = Date.now()
    let timer: ReturnType<typeof setTimeout> | undefined
    const ask = async () => {
      const out = await readTeam(inmId).catch(() => null)
      if (!live) return
      if (out && out.ok && out.team.places.plan === 'negocio') return setState('active')
      if (Date.now() - started >= GIVE_UP_MS) return setState('gaveUp')
      timer = setTimeout(() => { void ask() }, POLL_MS)
    }
    void ask()
    return () => { live = false; if (timer) clearTimeout(timer) }
  }, [inmId])

  if (state === 'gaveUp') return <Navigate to="/app" replace />
  return (
    <>
      <NegocioFlowHeader step="Listo" done />
      {state === 'waiting' ? (
        <Waiting />
      ) : (
        <main className="flex min-h-[calc(100vh-57px)] flex-col items-center bg-cream px-4 pt-24 text-center sm:justify-center sm:pt-0">
          <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-secondary text-white">
            <Check className="h-7 w-7" strokeWidth={2.6} />
          </span>
          <h1 className="mt-5 font-serif text-[22px] font-normal leading-[28px] text-ink sm:text-[24px]">Oqupa Negocio está activo</h1>
          <p className="mt-1.5 max-w-[320px] font-sans text-[13px] leading-5 text-ink-secondary">Ya puedes invitar a tu equipo. Te enviamos el recibo por correo.</p>
          <div className="mt-6 flex w-full max-w-[320px] flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row">
            <Link to="/app/inmobiliaria/equipo" className={`${BTN} bg-secondary text-white hover:bg-secondary-hover`}>Invitar a mi equipo</Link>
            <Link to="/app" className={`${BTN} border-[1.5px] border-secondary bg-white text-secondary hover:bg-green-soft`}>Ir al Resumen</Link>
          </div>
        </main>
      )}
    </>
  )
}
