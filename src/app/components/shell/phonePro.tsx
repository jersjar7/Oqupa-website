// VAR-60 — the website at phone width for professionals and the account
// (concept L, m-w-resumen … m-w-agentapply). One server switch, `phonePro`, off
// until it is turned on; off, every page is exactly as before. The phone /
// computer split is the screen's width (usePhoneWidth), so a computer never
// changes.
//
// What it draws, on the dashboard's pages this item names: a header with
// «← Sol del Norte» (or the logo) and her photo, the page's title large under
// it with the page's main action on the right, and the app's five tabs with Tú
// lit. The pages themselves change in their own files, with `usePhonePro()`.
import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import Avatar from '@/app/components/ui/Avatar'
import { FOCUS_RING } from '@/app/components/ui/states'
import type { AccountContext } from '@/app/features/account/accountContext'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import { usePhoneWidth } from './phoneShell'

export const PHONE_PRO_SWITCH = 'phonePro'

/** The switch is on and the screen is a phone's. */
export function usePhonePro(): boolean {
  const on = useCapabilitySwitch(PHONE_PRO_SWITCH)
  const phone = usePhoneWidth()
  return on && phone
}

export interface PhoneProFrame {
  /** The page draws its whole frame (no header, no title, no tabs). */
  own?: boolean
  /** «← label», or null for the logo. */
  back: { label: string; to: string } | null
  /** The shell draws the page's title (the page's own meta). */
  title: boolean
  tabs: boolean
  /** Whether the Tú tab is lit. */
  tuActive?: boolean
}

const BUSINESS = [/^\/app$/, /^\/app\/listings$/, /^\/app\/grupos(\/|$)/, /^\/app\/analitica$/, /^\/app\/inmobiliaria\/equipo$/, /^\/app\/pagina(\/|$)/]

/** How the phone shell frames this page; null: the page keeps the dashboard's frame. */
export function phoneProFrame(pathname: string, ctx: AccountContext | null): PhoneProFrame | null {
  if (pathname === '/app/realtor-registration') return { own: true, back: null, title: false, tabs: false }
  if (pathname === '/app/negocio') return { back: null, title: false, tabs: true, tuActive: true }
  if (pathname === '/app/notificaciones') return { back: null, title: true, tabs: true, tuActive: false }
  if (!BUSINESS.some((re) => re.test(pathname))) return null
  // Her Resumen is a member's page; for everyone else /app is Mi panel, under the logo.
  const member = ctx?.kind === 'member'
  if (pathname === '/app' && !member) return { back: null, title: true, tabs: true, tuActive: true }
  const back = member ? { label: ctx.inmName, to: '/app/negocio' } : { label: 'Tú', to: '/app/profile' }
  return { back, title: true, tabs: true, tuActive: true }
}

// The title row's right-hand slot: a page puts its main action there
// (PUBLICAR, INVITAR, NUEVO GRUPO, the period) with <PhoneProActions>.
const SlotContext = createContext<HTMLElement | null>(null)
export const PhoneProSlotProvider = SlotContext.Provider

/** Puts `children` at the right of the title, on a phone with the shell. Elsewhere it is nothing. */
export function PhoneProActions({ children }: { children: ReactNode }) {
  const slot = useContext(SlotContext)
  return slot ? createPortal(children, slot) : null
}

/** The header: «← Sol del Norte» (or the logo) and her photo, which opens Mi perfil. */
export function PhoneProHeader({ back, name, photoUrl }: { back: PhoneProFrame['back']; name: string; photoUrl?: string }) {
  return (
    <header data-topbar data-phone-pro-header className="sticky top-0 z-30 flex min-h-[64px] items-center justify-between gap-3 border-b border-border bg-white px-4 py-2 print:hidden">
      {back ? (
        <Link to={back.to} className={`inline-flex min-h-11 min-w-0 items-center gap-2 rounded font-sans text-[17px] font-medium text-secondary ${FOCUS_RING}`}>
          <ArrowLeft aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span className="truncate">{back.label}</span>
        </Link>
      ) : (
        <Link to="/" aria-label="Oqupa" className={`inline-flex rounded ${FOCUS_RING}`}>
          <img src={logo} alt="Oqupa" className="h-10 w-auto" />
        </Link>
      )}
      <Link to="/app/profile" aria-label="Mi perfil" className={`shrink-0 rounded-full ${FOCUS_RING}`}>
        <Avatar name={name} photoUrl={photoUrl} size={44} />
      </Link>
    </header>
  )
}

/** The page's title, large, with its main action at the right. */
export function PhoneProTitle({ title, subtitle, onSlot }: { title: string; subtitle?: string; onSlot: (el: HTMLElement | null) => void }) {
  return (
    <div data-phone-pro-title className="px-4 pb-1 pt-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 break-words font-serif text-[34px] font-normal leading-[1.1] text-ink">{title}</h1>
        <div ref={onSlot} className="flex shrink-0 items-center gap-2 empty:hidden" />
      </div>
      {subtitle && <p className="mt-1.5 text-[17px] leading-6 text-ink-secondary">{subtitle}</p>}
    </div>
  )
}
