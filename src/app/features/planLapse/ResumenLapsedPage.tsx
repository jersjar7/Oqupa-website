// NEG-32 (H2 w-lapsed) — /app for an administradora whose Negocio plan ended: the grey card with RENOVAR NEGOCIO, then four
// cards — her properties (still published, each with its own numbers), Oportunidades («1 al mes por asesor»), her link and QR,
// and Equipo (locked). Nothing is deleted when a plan ends; renewing brings everything back. A count whose read failed is left
// out, never shown as a zero.
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Inbox, Lock, QrCode, Users, House } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { FOCUS_RING } from '@/app/components/ui/states'
import { readTeam } from '@/app/features/inmobiliaria/services/membershipService'
import { listCompanyListings } from '@/app/features/negocio/services/negocioService'
import { useTuPaginaAccess } from '@/app/features/tuPagina/hooks/useTuPaginaAccess'
import { IconBubble } from '@/app/features/negocioFree/components/ResumenParts'
import LapsedBanner from './LapsedBanner'
import { L } from './lapseWords'

const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const CARD = 'flex min-h-[88px] min-w-0 items-center gap-3.5 rounded-[20px] border border-border px-5 py-4'

function Card({ to, icon, title, line, locked = false }: { to?: string; icon: ReactNode; title: string; line: string | null; locked?: boolean }) {
  const body = (
    <>
      <IconBubble>{icon}</IconBubble>
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-base font-medium text-ink">{title}</span>
        {line && <span className="block text-[15px] leading-[21px] text-ink-secondary">{line}</span>}
      </span>
      {locked && <Lock aria-label="Bloqueado" className="h-4 w-4 shrink-0 text-ink-secondary" strokeWidth={1.8} />}
    </>
  )
  if (!to) return <div className={`${CARD} bg-surface-muted`} data-locked={locked ? '' : undefined}>{body}</div>
  return <Link to={to} className={`${CARD} bg-white shadow-light transition-colors hover:bg-surface-muted ${FOCUS_RING}`}>{body}</Link>
}

export default function ResumenLapsedPage({ inmId }: { inmId: string }) {
  useSetPageMeta({ title: 'Resumen' })
  const access = useTuPaginaAccess()
  const [active, setActive] = useState<number | null>(null)
  const [people, setPeople] = useState<number | null>(null)
  useEffect(() => {
    let live = true
    void listCompanyListings(inmId)
      .then((out) => { if (live && out.ok && !out.truncated) setActive(out.listings.filter((l) => l.status === 'active').length) })
      .catch(() => {})
    void readTeam(inmId)
      .then((out) => { if (live && out.ok) setPeople(out.team.members.filter((m) => m.attends).length) })
      .catch(() => {})
    return () => { live = false }
  }, [inmId])

  return (
    <div className={PAGE} data-testid="resumen-lapsed">
      <LapsedBanner title={L.endedTitle} line={L.endedLine} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card to="/app/listings" icon={<House className="h-5 w-5" />} title={L.propsTitle} line={active === null ? null : L.propsLine(active)} />
        <Card to="/app/leads" icon={<Inbox className="h-5 w-5" />} title={L.leadsTitle} line={L.leadsLine} />
        {access.status === 'on' && <Card to="/app/pagina" icon={<QrCode className="h-5 w-5" />} title={L.pageTitle} line={L.pageLine} />}
        <Card icon={<Users className="h-5 w-5" />} title={L.teamTitle} line={people === null ? null : L.teamLine(people)} locked />
      </div>
    </div>
  )
}
