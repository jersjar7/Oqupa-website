import { useEffect } from 'react'
import { Link, Navigate, NavLink, useLocation } from 'react-router-dom'
import { ArrowLeft, Eye, Scale, Send, Sparkles, Unplug, type LucideIcon } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { Spinner } from '@/app/components/ui'
import NotFoundPage from '@/pages/NotFoundPage'
import { ACCOUNT_MENU } from '@/app/features/ajustes/accountMenu'
import ReportEntry from '@/app/features/aiConnections/ReportEntry'
import {
  AI_CONNECTIONS_PATH, AI_CONNECTIONS_SWITCH, AI_PRIVACY_CARDS, AI_PRIVACY_COPY as COPY, AI_PRIVACY_FAQ,
  PRIVACY_POLICY_PATH, type InfoCard,
} from './aiHelpWords'

const ICONS: Record<InfoCard['icon'], LucideIcon> = { eye: Eye, send: Send, unplug: Unplug, scale: Scale }

const MENU_ITEM = 'flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-2.5 font-sans md:gap-3 md:px-3.5 text-[15px] font-medium transition-colors'
const menuClass = ({ isActive }: { isActive: boolean }) =>
  `${MENU_ITEM} ${isActive ? 'bg-green-soft text-green-d' : 'text-ink-secondary hover:bg-cream-strong hover:text-ink'}`

/**
 * IA-26 (concept w-ia-privacy) — Ajustes → Conexiones de IA → Privacidad y
 * ayuda: what the AI sees, what it keeps under its own policy, what
 * disconnecting does and does not do, who answers for it. Static; the words
 * are the Condiciones para conectar una IA (LEG-B text 3), provisional until
 * F-11c. Behind `aiConnections`: off, this address is Página no encontrada.
 */
export default function AiPrivacyPage() {
  const on = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const location = useLocation()

  useEffect(() => {
    if (on === true) document.title = `${COPY.title} - Oqupa`
  }, [on])

  if (on === false) return <NotFoundPage />
  if (on === 'loading' || !isInitialized) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  }
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />

  // The drawn menu: the account pages, then Conexiones de IA, then Ayuda.
  const menu = [...ACCOUNT_MENU.slice(0, -1), { to: AI_CONNECTIONS_PATH, label: COPY.menuItem, icon: Sparkles }, ...ACCOUNT_MENU.slice(-1)]

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-28 sm:px-6 md:pt-32 lg:px-8">
      <h1 className="font-serif text-[28px] font-normal text-text-primary md:text-[32px]">{COPY.settings}</h1>
      <div className="mt-6 flex flex-col gap-6 md:flex-row md:items-start md:gap-8">
        <nav aria-label="Ajustes" className="-mx-1 flex flex-wrap gap-0.5 md:mx-0 md:gap-1 md:flex-nowrap md:w-[240px] md:flex-none md:flex-col">
          {menu.map(({ to, label, icon: Icon }) => (
            // Conexiones de IA stays chosen on its own pages (no `end`).
            <NavLink key={to} to={to} end={to !== AI_CONNECTIONS_PATH} className={menuClass}>
              <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>

        <section className="min-w-0 flex-1">
          <Link
            to={AI_CONNECTIONS_PATH}
            aria-label={`Volver a ${COPY.back}`}
            className="-ml-1 inline-flex min-h-11 items-center gap-2 rounded-full px-1 font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {COPY.back}
          </Link>
          <h2 className="mt-1 font-serif text-[22px] font-normal leading-[28px] text-ink">{COPY.title}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-block rounded-full bg-yellow-soft px-3 py-1 font-sans text-sm font-medium uppercase tracking-wide text-ink">
              {COPY.provisional}
            </span>
            <Link to={PRIVACY_POLICY_PATH} className="inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-secondary hover:text-secondary-hover">
              {COPY.policyLink}
            </Link>
          </div>

          <div className="mt-3 flex flex-col gap-4 xl:flex-row xl:items-start">
            <div className="flex flex-col gap-3 xl:w-[52%] xl:flex-none">
              {AI_PRIVACY_CARDS.map((c) => {
                const Icon = ICONS[c.icon]
                return (
                  <div key={c.title} className="flex items-start gap-3 rounded-2xl border border-border bg-white px-4 py-4 shadow-light sm:gap-3.5 sm:px-5">
                    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-green-soft text-secondary">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-sans text-base font-medium text-ink">{c.title}</h3>
                      <p className="mt-0.5 font-sans text-[15px] leading-[21px] text-ink">{c.text}</p>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="min-w-0 flex-1 rounded-2xl border border-border bg-white px-4 pb-2 sm:px-5 pt-1.5 shadow-light">
              <h3 className="pt-3 font-serif text-[18px] font-normal leading-[24px] text-ink">{COPY.faqTitle}</h3>
              <dl className="mt-1">
                {AI_PRIVACY_FAQ.map(({ q, a }) => (
                  <div key={q} className="border-t border-border py-3 first:border-t-0">
                    <dt className="font-sans text-[15px] font-medium text-ink">{q}</dt>
                    <dd className="mt-0.5 font-sans text-[15px] leading-[21px] text-ink">{a}</dd>
                  </div>
                ))}
              </dl>
              <ReportEntry uid={firebaseUser.uid} />
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
