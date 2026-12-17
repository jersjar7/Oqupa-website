// PUB-21b — «Cómo funciona una casa compartida» (concept C39 w-sharedhelp) at
// /ayuda/casas-compartidas: one sentence, an example house with three offers
// and their prices, five plain rules, and Escríbenos. Every shared-house
// screen links here. Behind the help centre's switch and `sharedHouses`: with
// either off the page does not exist (Página no encontrada), as /ayuda.
import { useState } from 'react'
import { BadgeCheck, CalendarCheck, Hourglass, House, Images, Users, type LucideIcon } from 'lucide-react'
import { Avatar, BackLink, PhotoOverlayBadge } from '@/app/components/ui'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAuthStore } from '@/stores/authStore'
import NotFoundPage from '@/pages/NotFoundPage'
import exampleHouse from '@/assets/images/hero-Piura-family-home.webp'
import { ContactCard, Shell } from '@/app/features/help/HelpCentrePage'
import ContactWindow from '@/app/features/help/ContactWindow'
import { HELP_CENTRE_SWITCH, HELP_PATH, SUPPORT_SWITCH } from '@/app/features/help/helpModel'
import { SHARED_HELP_EXAMPLE, SHARED_HELP_LEAD, SHARED_HELP_RULES, SHARED_HELP_TITLE, type RuleIcon } from './sharedHelp'

const ICON: Record<RuleIcon, LucideIcon> = { users: Users, images: Images, calendar: CalendarCheck, hourglass: Hourglass, badge: BadgeCheck }

/** The example house: an illustration of «Lo ofrecen 3», never a real listing. */
function ExampleHouse() {
  const ex = SHARED_HELP_EXAMPLE
  return (
    <figure aria-label="Ejemplo de una casa compartida" className="w-full overflow-hidden rounded-card bg-white shadow-card md:w-[400px] md:flex-none">
      <div className="relative h-[180px] bg-surface-muted sm:h-[200px]">
        <img src={exampleHouse} alt="" className="h-full w-full object-cover object-[50%_30%]" />
        <span className="absolute bottom-3 left-3">
          <PhotoOverlayBadge>
            <Users aria-hidden="true" className="h-[13px] w-[13px]" strokeWidth={2} />
            Lo ofrecen {ex.count}
          </PhotoOverlayBadge>
        </span>
      </div>
      <div className="px-[18px] pb-2 pt-1.5">
        <div className="flex items-baseline justify-between py-2.5">
          <span className="font-sans text-[18px] font-bold text-ink">{ex.price}</span>
          <span className="font-sans text-xs font-medium uppercase tracking-[0.6px] text-ink-secondary">{ex.side}</span>
        </div>
        <ul>
          {ex.offers.map((o) => (
            <li key={o.name} className="flex items-center gap-3 border-t border-border py-2.5">
              {o.owner ? (
                <span aria-hidden="true" className="flex size-9 flex-none items-center justify-center rounded-full bg-green-soft text-secondary">
                  <House className="h-[18px] w-[18px]" strokeWidth={1.9} />
                </span>
              ) : (
                <Avatar name={o.name} size={36} />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-sans text-[15px] font-medium text-ink">{o.name}</span>
                <span className="block truncate font-sans text-[13px] text-ink-secondary">{o.line}</span>
              </span>
              <span className="flex-none whitespace-nowrap font-sans text-[15px] font-medium text-ink">{o.price}</span>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  )
}

function SharedHelp() {
  const [contactOpen, setContactOpen] = useState(false)
  const supportOn = useCapabilitySwitch(SUPPORT_SWITCH)
  const accountEmail = useAuthStore((s) => s.firebaseUser?.email ?? null)
  useDocumentMeta({
    title: `${SHARED_HELP_TITLE} - Ayuda - Oqupa`,
    description: SHARED_HELP_LEAD,
  })
  return (
    <Shell>
      <article aria-labelledby="shared-help-title" className="mx-auto max-w-[1040px]">
        <BackLink to={HELP_PATH}>Ayuda</BackLink>
        <h1 id="shared-help-title" className="mt-3 font-serif text-[28px] font-normal leading-tight text-ink sm:text-[36px] sm:leading-[42px]">
          {SHARED_HELP_TITLE}
        </h1>
        <p className="mt-1.5 max-w-[720px] font-sans text-base leading-6 text-ink-secondary">{SHARED_HELP_LEAD}</p>
        <div className="mt-6 flex flex-col gap-8 md:flex-row md:items-start md:gap-10">
          <ExampleHouse />
          <ul className="flex min-w-0 flex-1 flex-col gap-[18px]">
            {SHARED_HELP_RULES.map((r) => {
              const Icon = ICON[r.icon]
              return (
                <li key={r.title} className="flex items-start gap-3.5">
                  <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-green-soft text-secondary">
                    <Icon className="h-5 w-5" strokeWidth={2} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-sans text-base font-medium leading-[22px] text-ink">{r.title}</span>
                    <span className="mt-0.5 block text-pretty font-sans text-[15px] leading-[21px] text-ink">{r.body}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="mt-7">
          <ContactCard title="¿Tienes otra pregunta?" onOpen={() => setContactOpen(true)} supportOn={supportOn} />
        </div>
      </article>
      <ContactWindow isOpen={contactOpen} onClose={() => setContactOpen(false)} accountEmail={accountEmail} initialTopic="publicar" />
    </Shell>
  )
}

export default function SharedHelpPage() {
  const help = useCapabilitySwitchState(HELP_CENTRE_SWITCH)
  const shared = useCapabilitySwitchState('sharedHouses')
  if (help === 'loading' || shared === 'loading') return <Shell><div className="min-h-[60vh]" aria-busy="true" /></Shell>
  if (!help || !shared) return <NotFoundPage />
  return <SharedHelp />
}
