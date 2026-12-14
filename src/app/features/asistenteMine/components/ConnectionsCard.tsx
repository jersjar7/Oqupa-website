// ASI-12 — Conexiones: his WhatsApp Business and Google Calendar, as the
// server says (WA-01, LEAD-05). A revoked calendar reads «Sin acceso» in red
// (board w-ai-cal-off); the page's card above carries its one action.
import { Link } from 'react-router-dom'
import { CalendarDays, CircleAlert, CircleCheck, MessageCircle } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'
import { maskPhone } from '@/app/features/asistenteSetup/setupWords'
import type { CalendarLink, WhatsappLink } from '@/app/features/asistenteSetup/setupProgress'
import { COPY } from '../mineWords'

function Ok() {
  return (
    <span className="flex shrink-0 items-center gap-1.5 font-sans text-[15px] text-ink">
      <CircleCheck className="h-[18px] w-[18px] text-secondary" strokeWidth={2} aria-hidden="true" />{COPY.connected}
    </span>
  )
}

function Bad({ text }: { text: string }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 font-sans text-[15px] font-medium text-error-strong">
      <CircleAlert className="h-[18px] w-[18px] text-error" strokeWidth={2} aria-hidden="true" />{text}
    </span>
  )
}

const LINK = `inline-flex min-h-11 shrink-0 items-center rounded-full px-1 font-sans text-[15px] font-medium text-secondary underline underline-offset-[3px] ${FOCUS_RING}`

export default function ConnectionsCard({ whatsapp, calendar, onConnectCalendar }: {
  whatsapp: WhatsappLink
  calendar: CalendarLink
  onConnectCalendar: () => void
}) {
  const showWhatsapp = whatsapp.available || whatsapp.connected
  const showCalendar = calendar.state !== 'unavailable'
  if (!showWhatsapp && !showCalendar) return null
  return (
    <section data-testid="asistente-connections" aria-labelledby="asistente-conn-title" className="rounded-card bg-white px-5 pb-2 pt-4 shadow-card">
      <h2 id="asistente-conn-title" className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">{COPY.connections}</h2>
      <ul>
        {showWhatsapp && (
          <li className="flex items-center gap-3 py-3">
            <MessageCircle className={`h-[22px] w-[22px] shrink-0 ${whatsapp.connected ? 'text-secondary' : 'text-ink-tertiary'}`} strokeWidth={1.8} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-sans text-base font-medium text-ink">{COPY.whatsapp}</span>
              {whatsapp.connected && whatsapp.phoneDisplay && <span className="block font-sans text-[15px] text-ink-secondary">{maskPhone(whatsapp.phoneDisplay)}</span>}
            </span>
            {whatsapp.connected ? <Ok /> : <Link to="/app/whatsapp" className={LINK}>{COPY.connect}</Link>}
          </li>
        )}
        {showCalendar && (
          <li className="flex items-center gap-3 border-t border-border py-3 first:border-t-0">
            <CalendarDays
              className={`h-[22px] w-[22px] shrink-0 ${calendar.state === 'connected' ? 'text-secondary' : calendar.state === 'not_connected' ? 'text-ink-tertiary' : 'text-error'}`}
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              <span className="block font-sans text-base font-medium text-ink">{COPY.calendar}</span>
              {calendar.email && <span className="block truncate font-sans text-[15px] text-ink-secondary">{calendar.email}</span>}
            </span>
            {calendar.state === 'connected' && <Ok />}
            {calendar.state === 'needs_reconnect' && <Bad text={COPY.noAccess} />}
            {calendar.state === 'missing_permission' && (
              <button type="button" className={LINK} onClick={onConnectCalendar}>{COPY.missingPermission}</button>
            )}
            {calendar.state === 'not_connected' && <button type="button" className={LINK} onClick={onConnectCalendar}>{COPY.connect}</button>}
          </li>
        )}
      </ul>
    </section>
  )
}
