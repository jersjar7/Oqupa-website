import { Link } from 'react-router-dom'
import { BookOpen, ChevronRight } from 'lucide-react'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import AppStoreBadges from '@/components/AppStoreBadges'
import { setReturnUrl } from '@/lib/utils'
import { openCookieSettings } from '@/lib/cookieSettings'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { HELP_CENTRE_SWITCH, HELP_PATH } from '@/app/features/help/helpModel'
import { useAuthStore } from '@/stores/authStore'
import { usePublishDoor } from '@/app/features/publicar/publishDoor'

/**
 * The Libro de Reclamaciones page (DISC-10 builds it; its spec names this
 * route). The row is required on every page, so it is its own row here.
 */
export const LIBRO_ROUTE = '/libro-de-reclamaciones'
/** DISC-10's switch for the Libro: the row shows with the page, never before it. */
export const LIBRO_SWITCH_NAME = 'libroReclamaciones'

const LINK = `inline-flex min-h-tap items-center font-sans text-sm leading-5 text-ink-secondary hover:text-ink ${FOCUS_RING} rounded-md`

/**
 * VAR-01 — the footer every long page ends with, at phone width (concept
 * m-w-footer): the multicolour logo, links in two columns, the Libro de
 * Reclamaciones as its own row, the store badges, and the company line with
 * reclamos@oqupa.com (required for a seller not domiciled in Peru). Shown
 * below 768 px only; the computer keeps its footer unchanged.
 */
export default function PhoneFooter() {
  const libroOn = useCapabilitySwitch(LIBRO_SWITCH_NAME)
  // DISC-12: Ayuda, the help centre, behind its switch (off on production).
  const helpOn = useCapabilitySwitch(HELP_CENTRE_SWITCH)
  // GAP-03: the publishing gate for a visitor, «Tienes un borrador» for a draft.
  const signedIn = Boolean(useAuthStore((s) => s.firebaseUser))
  const door = usePublishDoor()
  return (
    <footer
      data-testid="phone-footer"
      className="border-t border-border bg-white px-5 pt-[22px] pb-[calc(44px+var(--consent-banner-space,0px))] md:hidden print:hidden"
    >
      <Link to="/" aria-label="Oqupa, inicio" className={`inline-block rounded-md ${FOCUS_RING}`}>
        <img src={logo} alt="Oqupa" className="h-8 w-auto" />
      </Link>

      <ul className="mt-2 grid grid-cols-2 gap-x-4">
        {helpOn && (
          <li>
            <Link to={HELP_PATH} className={LINK}>Ayuda</Link>
          </li>
        )}
        <li>
          <Link to="/app/listings/new" onClick={(e) => { if (!door(e, signedIn)) setReturnUrl('/app/listings/new') }} className={LINK}>
            Publicar
          </Link>
        </li>
        <li>
          <a href="mailto:admin@oqupa.com" className={LINK}>Contacto</a>
        </li>
        <li>
          <Link to="/terms" className={LINK}>Términos</Link>
        </li>
        <li>
          <Link to="/privacy" className={LINK}>Privacidad</Link>
        </li>
        <li>
          <button type="button" onClick={openCookieSettings} className={`${LINK} cursor-pointer`}>Cookies</button>
        </li>
        <li>
          <Link to="/reportar" className={LINK}>Reportar un problema</Link>
        </li>
      </ul>

      {libroOn && (
        <Link
          to={LIBRO_ROUTE}
          className={`mt-3 flex min-h-tap items-center gap-2 rounded-[12px] bg-surface-muted px-3.5 py-3 text-ink hover:bg-surface-strong ${FOCUS_RING}`}
        >
          <BookOpen aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2} />
          <span className="flex-1 font-sans text-[15px] font-medium leading-5">Libro de Reclamaciones</span>
          <ChevronRight aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-ink-secondary" />
        </Link>
      )}

      <AppStoreBadges className="mt-4 flex-nowrap! [&>a]:flex-1 [&>a]:justify-center [&>a]:px-3 [&>a]:py-2" />

      <p className="mt-4 font-sans text-[13px] leading-[18px] text-ink-secondary">
        © 2026 Oqupa LLC ·{' '}
        <a href="mailto:reclamos@oqupa.com" className="underline underline-offset-2 hover:text-ink">reclamos@oqupa.com</a>
      </p>
    </footer>
  )
}
