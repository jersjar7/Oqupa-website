// ASI-18 (J42) — «Asistente sin activar»: what an admin sees in a team that has not added la asistente. A plain page and the
// price, on the website only: «US$ 5.99 al mes por asesor · aprox. S/. 22.50», the same for everyone, no word about taxes.
// AGREGAR LA ASISTENTE opens «¿Quién tendrá asistente?». Behind `negocioBilling` and `asistenteBilling`; `AsistenteEntry` decides.
import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Check } from 'lucide-react'
import { Button, PageSkeleton } from '@/app/components/ui'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { setPrivatePage } from '@/lib/analyticsSuppression'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { formatApproxSoles, useFxRate } from '@/lib/fxRate'
import { useAuthStore } from '@/stores/authStore'
import { useAccountContext } from '@/app/features/account/accountContext'
import { readTeam } from '@/app/features/inmobiliaria/services/membershipService'
import { readAsistenteHolders } from '@/app/features/negocioAsistente/holders'
import { readEndingHolders } from '@/app/features/negocioAsistente/allocations'
import { ASISTENTE_BILLING_SWITCH, LIST_UNIT_CENTS } from '@/app/features/negocioAsistente/switches'
import MiAsistentePage from '@/app/features/asistenteMine/MiAsistentePage'
import { usdText } from '@/app/features/negocioActivar/price'
import { ADD_ASISTENTE_PATH } from './AddAsistenteCard'
import AsistenteSample from './AsistenteSample'

const PAGE = 'w-full max-w-[1120px] px-4 py-6 sm:px-6'

/** /app/asistente: an asesor's own page as before; an admin who is not an asesor sees this page, or her team's once someone has her. */
export default function AsistenteEntry() {
  const asesor = useAuthStore((s) => !!s.user?.isVerifiedRealtor)
  if (asesor) return <MiAsistentePage />
  return <AdminEntry />
}

type Decision = 'loading' | 'sell' | 'team' | 'out'

function AdminEntry() {
  const negocioOn = useCapabilitySwitchState('negocioBilling')
  const sellOn = useCapabilitySwitchState(ASISTENTE_BILLING_SWITCH)
  const { ctx, settled } = useAccountContext()
  const [decision, setDecision] = useState<Decision>('loading')
  const admin = !!ctx && ctx.kind === 'member' && ctx.role === 'admin'
  const inmId = admin && ctx && ctx.kind === 'member' ? ctx.inmId : null
  const inmName = admin && ctx && ctx.kind === 'member' ? ctx.inmName : ''
  useEffect(() => { setPrivatePage(true); return () => setPrivatePage(false) }, [])
  useSetPageMeta({ title: 'Asistente', subtitle: inmName })

  useEffect(() => {
    if (!inmId || negocioOn !== true || sellOn !== true) return
    let live = true
    void (async () => {
      const [team, active, ending] = await Promise.all([readTeam(inmId).catch(() => null), readAsistenteHolders(inmId), readEndingHolders(inmId)])
      if (!live) return
      if (!team || !team.ok || team.team.places.plan !== 'negocio') return setDecision('out')
      setDecision(active.length + ending.length > 0 ? 'team' : 'sell')
    })()
    return () => { live = false }
  }, [inmId, negocioOn, sellOn])

  if (negocioOn === 'loading' || sellOn === 'loading' || !settled) return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (negocioOn !== true || sellOn !== true || !admin) return <Navigate to="/app" replace />
  if (decision === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (decision === 'out') return <Navigate to="/app" replace />
  if (decision === 'team') return <Navigate to="/app/asistente/equipo" replace />
  return <SinActivar />
}

const POINTS = ['Ningún comprador se queda sin respuesta', 'Visitas en el calendario de cada asesor', 'Un reporte cada mañana']

function SinActivar() {
  const navigate = useNavigate()
  const fx = useFxRate()
  const soles = formatApproxSoles(LIST_UNIT_CENTS, fx?.usdToPen)
  return (
    <div className={PAGE}>
      <section aria-label="Asistente sin activar" className="rounded-2xl bg-white p-6 shadow-[0_2px_16px_rgba(0,0,0,0.06)] sm:p-8">
        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,300px)] md:items-center">
          <div className="min-w-0">
            <p className="font-sans text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">Para cada asesor</p>
            <h1 className="mt-1 font-serif text-[28px] font-normal leading-[34px] text-ink">Una asistente para cada asesor</h1>
            <p className="mt-3 max-w-[460px] font-sans text-sm leading-5 text-ink-secondary">Responde a los compradores en el WhatsApp Business de cada asesor al instante, de día y de noche, y agenda visitas en sus horarios.</p>
            <ul className="mt-4 flex flex-col gap-2">
              {POINTS.map((t) => (
                <li key={t} className="flex items-center gap-2 font-sans text-sm text-ink"><Check aria-hidden="true" className="h-4 w-4 shrink-0 text-green-d" strokeWidth={2.2} />{t}</li>
              ))}
            </ul>
            <p data-testid="sin-activar-price" className="mt-5 font-sans text-sm font-medium text-ink">
              {usdText(LIST_UNIT_CENTS)} al mes por asesor{soles && <span className="font-normal text-ink-secondary"> · {soles}</span>}
            </p>
            <Button variant="main" className="mt-4 max-sm:w-full" onClick={() => navigate(ADD_ASISTENTE_PATH)}>Agregar la asistente</Button>
          </div>
          <AsistenteSample />
        </div>
      </section>
    </div>
  )
}
