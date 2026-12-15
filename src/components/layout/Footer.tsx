import { Link } from 'react-router-dom'
import logo from '@/assets/images/Oqupa_FullLogo_white.webp'
import AppStoreBadges from '@/components/AppStoreBadges'
import { setReturnUrl } from '@/lib/utils'
import { openCookieSettings } from '@/lib/cookieSettings'
import { BookOpen } from 'lucide-react'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { LIBRO_PATH, LIBRO_SWITCH } from '@/app/features/libro/libroModel'
import { HELP_CENTRE_SWITCH, HELP_PATH } from '@/app/features/help/helpModel'

export default function Footer() {
  // DISC-10: the Libro shows once its switch is on (PROD-6 turns it on in production).
  const libroOn = useCapabilitySwitch(LIBRO_SWITCH)
  // DISC-12: Ayuda, the help centre, behind its switch (off on production).
  const helpOn = useCapabilitySwitch(HELP_CENTRE_SWITCH)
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
                    onClick={() => setReturnUrl('/app/listings/new')}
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
