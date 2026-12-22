// PLN-01 — «¿Cancelar Oqupa Negocio?» (concept F67 w-plan-cancel; Web PDF p. 381). Cancelling is never one click: it says
// the date, what pauses (la asistente stops the same day, ADR-099 #7) and what stays. CANCELAR EL PLAN goes on to Stripe's
// own confirmation page (createNegocioPortalSession, flow 'cancel'): the cancellation itself is made there, at the end of the
// period already paid. Undoing it (SEGUIR CON NEGOCIO, F68/F69) needs a server call that does not exist yet.
import { useRef, useState } from 'react'
import { BarChart3, Folder, Home, Inbox, QrCode, Sparkles, Users, type LucideIcon } from 'lucide-react'
import { Button } from '@/app/components/ui'
import DialogActions from '@/app/components/ui/DialogActions'
import ErrorLine from '@/app/components/ui/ErrorLine'
import Modal from '@/app/components/ui/Modal'
import { openCheckoutPage } from '@/app/features/negocioActivar/negocioCheckoutService'
import { openStripePage } from './negocioSeatsService'
import { markPortalTrip } from './planCache'
import { firstNames, longDate, planRefusal } from './planWords'

function Item({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <li className="flex items-start gap-3 py-[5px]">
      <Icon aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ink-secondary" strokeWidth={1.6} />
      <span className="text-[15px] leading-[22px] text-ink">{children}</span>
    </li>
  )
}

const HEAD = 'font-sans text-[13px] font-medium uppercase tracking-[0.5px] text-ink-secondary'

export default function CancelPlanDialog({ inmId, inmName, endsAt, attending, holderNames, listings, onClose }: {
  inmId: string
  inmName: string
  /** The plan's last day: the next charge the server reported. */
  endsAt: number
  /** The people who attend today. */
  attending: number
  holderNames: string[]
  /** How many properties she has; null when it could not be read. */
  listings: number | null
  onClose: () => void
}) {
  const [going, setGoing] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const busy = useRef(false)
  const date = longDate(endsAt)

  const go = async () => {
    if (busy.current) return
    busy.current = true
    setGoing(true)
    setFailure(null)
    const out = await openStripePage({ inmId, flow: 'cancel' })
    if (out.ok) { markPortalTrip(); openCheckoutPage(out.url); return } // the sheet stays busy while Stripe's page opens
    busy.current = false
    setGoing(false)
    setFailure(planRefusal(out.reason))
  }

  return (
    <Modal isOpen onClose={() => { if (!going) onClose() }} title="¿Cancelar Oqupa Negocio?" size="lg">
      <div className="font-sans text-sm text-ink">
        <p className="-mt-1 text-[13px] text-ink-secondary">{inmName} · {holderNames.length > 0 ? 'Negocio y Asistente' : 'Negocio'}</p>
        <p className="mt-4 text-[15px] leading-[22px]">
          Todo sigue igual hasta el <strong className="font-bold">{date}</strong> y no te cobramos más. Puedes deshacerlo hasta ese día.
        </p>

        <p className={`${HEAD} mt-5`}>Desde el {date} se pausan</p>
        <ul className="mt-1.5">
          <Item icon={Users}>{attending > 0 ? `Sumar asesores. ${attending === 1 ? 'El que atiende sigue' : `Los ${attending} que atienden siguen`} en el equipo.` : 'Sumar asesores.'}</Item>
          <Item icon={Folder}>Grupos, acciones en bloque, la portada y Modo vitrina.</Item>
          <Item icon={BarChart3}>La Analítica de toda la cuenta. La guardamos 12 meses.</Item>
          <Item icon={Inbox}>Las 5 Oportunidades del equipo: cada asesor vuelve a 1 al mes.</Item>
          {holderNames.length > 0 && <Item icon={Sparkles}>{`La asistente de ${firstNames(holderNames)}. Se detiene ese día, junto con el plan.`}</Item>}
        </ul>

        <p className={`${HEAD} mt-5`}>Sigue igual</p>
        <ul className="mt-1.5">
          <Item icon={Home}>{listings === null ? 'Tus propiedades, cada una con sus números.' : `Tus ${listings} ${listings === 1 ? 'propiedad' : 'propiedades'}, cada una con sus números.`}</Item>
          <Item icon={QrCode}>Tu página, tu enlace y tu QR.</Item>
        </ul>

        {failure && <ErrorLine className="mt-3">{failure}</ErrorLine>}
        <DialogActions>
          <Button variant="ghost" className="w-full" onClick={onClose} disabled={going}>Volver</Button>
          <Button variant="destructive" className="w-full" isLoading={going} onClick={() => { void go() }}>Cancelar el plan</Button>
        </DialogActions>
      </div>
    </Modal>
  )
}
