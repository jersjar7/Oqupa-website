import { useState } from 'react'
import { Link } from 'react-router-dom'
import logo from '@/assets/images/Oqupa_FullLogo_white.webp'
import AppStoreBadges from '@/components/AppStoreBadges'
import { setReturnUrl } from '@/lib/utils'
import { openCookieSettings } from '@/lib/cookieSettings'
import { BookOpen } from 'lucide-react'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { LIBRO_PATH, LIBRO_SWITCH } from '@/app/features/libro/libroModel'
import { HELP_CENTRE_SWITCH, HELP_PATH } from '@/app/features/help/helpModel'
import Modal from '@/app/components/ui/Modal'
import HelpOptions from '@/app/features/help/HelpOptions'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useAuthStore } from '@/stores/authStore'
import { usePublishDoor } from '@/app/features/publicar/publishDoor'

const SLIM_LINK = `inline-flex min-h-11 items-center md:min-h-8 rounded-md text-ink-secondary hover:text-ink ${FOCUS_RING}`

/**
 * DISC-02 — the slim footer under Explorar's list (concept w-home): © 2026
 * Oqupa, Privacidad, Cookies, Términos, Ayuda and the Libro de Reclamaciones.
 * Ayuda opens the same channels as the account's Ayuda, without signing in.
 */
export function ExplorarFooter({ className = '' }: { className?: string }) {
  const libroOn = useCapabilitySwitch(LIBRO_SWITCH)
  // DISC-12: once the help centre is on, Ayuda goes to /ayuda like the main footer.
  const helpCentreOn = useCapabilitySwitch(HELP_CENTRE_SWITCH)
  const [helpOpen, setHelpOpen] = useState(false)
  return (
    <footer
      data-testid="explorar-footer"
      className={`flex flex-wrap items-center gap-x-4 gap-y-0.5 font-sans text-[13.5px] leading-5 text-ink-secondary ${className}`}
    >
      <span className="whitespace-nowrap">© 2026 Oqupa</span>
      <Link to="/privacy" className={SLIM_LINK}>Privacidad</Link>
      <button type="button" onClick={openCookieSettings} className={`${SLIM_LINK} cursor-pointer`}>Cookies</button>
      <Link to="/terms" className={SLIM_LINK}>Términos</Link>
      {helpCentreOn ? (
        <Link to={HELP_PATH} className={SLIM_LINK}>Ayuda</Link>
      ) : (
        <button type="button" onClick={() => setHelpOpen(true)} className={`${SLIM_LINK} cursor-pointer`}>Ayuda</button>
      )}
      {libroOn && (
        <Link to={LIBRO_PATH} className={`${SLIM_LINK} gap-1.5 whitespace-nowrap`}>
          <BookOpen aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2} />
          Libro de Reclamaciones
        </Link>
      )}
      <Modal isOpen={helpOpen} onClose={() => setHelpOpen(false)} title="Ayuda" placement="sheet">
        <HelpOptions />
      </Modal>
    </footer>
  )
}

export default function Footer() {
  // DISC-10: the Libro shows once its switch is on (PROD-6 turns it on in production).
  const libroOn = useCapabilitySwitch(LIBRO_SWITCH)
  // DISC-12: Ayuda, the help centre, behind its switch (off on production).
  const helpOn = useCapabilitySwitch(HELP_CENTRE_SWITCH)
  // GAP-03: the publishing gate for a visitor, «Tienes un borrador» for a draft.
  const signedIn = Boolean(useAuthStore((s) => s.firebaseUser))
  const door = usePublishDoor()
  // The bottom padding keeps the last line clear of the cookie banner.
  return (
    <footer id="contacto" className="bg-footer-bg pb-[var(--consent-banner-space,0px)] text-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-3">
          {/* Left: Logo */}
          <div className="flex flex-col items-start">
            <Link to="/">
              <img
                src={logo}
                alt="Oqupa"
                className="h-10"
              />
            </Link>
            <p className="mt-4 text-sm text-white/80">
              Tu próximo hogar ya está en el mapa.
            </p>

            {/* Download badges */}
            <h3 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wider text-white/60">
              Descarga la app
            </h3>
            <AppStoreBadges />
          </div>

          {/* Middle: Link sections */}
          <div className="grid grid-cols-2 gap-8">
            {/* Plataforma */}
            <div>
              <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-white/60">
                Plataforma
              </h3>
              <ul className="space-y-3">
                <li>
                  <Link
                    to="/app/listings/new"
                    onClick={(e) => { if (!door(e, signedIn)) setReturnUrl('/app/listings/new') }}
                    className="text-sm text-white/80 transition-colors duration-200 hover:text-white"
                  >
                    Publicar
                  </Link>
                </li>
                <li>
                  {/* The footer is on every page: the home page's section, from anywhere (the landing page scrolls to it). */}
                  <Link
                    to="/#caracteristicas"
                    className="text-sm text-white/80 transition-colors duration-200 hover:text-white"
                  >
                    Características
                  </Link>
                </li>
              </ul>
            </div>

            {/* Informacion */}
            <div>
              <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-white/60">
                Información
              </h3>
              <ul className="space-y-3">
                {helpOn && (
                  <li>
                    <Link
                      to={HELP_PATH}
                      className="text-sm text-white/80 transition-colors duration-200 hover:text-white"
                    >
                      Ayuda
                    </Link>
                  </li>
                )}
                <li>
                  <a
                    href="mailto:admin@oqupa.com"
                    className="text-sm text-white/80 transition-colors duration-200 hover:text-white"
                  >
                    Contacto
                  </a>
                </li>
                <li>
                  <Link
                    to="/privacy"
                    className="text-sm text-white/80 transition-colors duration-200 hover:text-white"
                  >
                    Política de privacidad
                  </Link>
                </li>
                <li>
                  <Link
                    to="/terms"
                    className="text-sm text-white/80 transition-colors duration-200 hover:text-white"
                  >
                    Términos de Servicio
                  </Link>
                </li>
                <li>
                  {/* Reopens the cookie banner to change the choice (2026-12-07). */}
                  <button
                    type="button"
                    onClick={openCookieSettings}
                    className="text-sm text-white/80 transition-colors duration-200 hover:text-white"
                  >
                    Cookies
                  </button>
                </li>
                <li>
                  <Link
                    to="/reportar"
                    className="text-sm text-white/80 transition-colors duration-200 hover:text-white"
                  >
                    Reportar un problema
                  </Link>
                </li>
                {libroOn && (
                  <li>
                    <Link
                      to={LIBRO_PATH}
                      className="inline-flex items-start gap-2 text-sm text-white/80 transition-colors duration-200 hover:text-white"
                    >
                      <BookOpen aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                      Libro de Reclamaciones
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          </div>

          {/* Right: Trust badges + Social */}
          <div className="flex flex-col items-start md:items-end">
            {/* Trust badges */}
            <div className="mb-6 flex flex-wrap gap-3">
              <span className="rounded-full border border-white/20 px-4 py-1.5 text-xs font-medium text-white/80">
                Hecho por piuranos.
              </span>
            </div>

            {/* Email contact */}
            <a
              href="mailto:admin@oqupa.com"
              className="flex items-center gap-2 text-sm text-white/80 transition-colors duration-200 hover:text-white"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                />
              </svg>
              admin@oqupa.com
            </a>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-12 border-t border-white/10 pt-8">
          <p className="text-center text-sm text-white/60">
            &copy; 2026 Oqupa LLC
          </p>
        </div>
      </div>
    </footer>
  )
}
