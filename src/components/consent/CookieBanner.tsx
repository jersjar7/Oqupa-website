import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Button from '@/app/components/ui/Button'
import {
  getCookieConsent,
  getCookiePurposes,
  onCookieConsentChange,
  setCookieConsent,
  type CookieChoice,
  type CookieState,
} from '@/lib/analyticsSuppression'
import { onOpenCookieSettings } from '@/lib/cookieSettings'
import { COOKIE_CHOICES_SWITCH } from './cookieChoicesSwitch'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { isPrivatePath } from '@/lib/privatePaths'
import CookieChoices from './CookieChoices'
import { useWelcomeShowing } from '@/app/features/mapFirst/mapFirst'
import { NEW_LANDING_SWITCH } from '@/app/features/landing/landingLogic'
import { LANDING56_SWITCH } from '@/app/features/landing56/landing56Logic'
import { useIsDesktop } from '@/hooks/useMediaQuery'

/** Gap between the card and whatever it sits above. */
const GAP = 12
/** Space under the card when nothing at the bottom needs avoiding. */
const BASE = 16
/**
 * What the card must sit above: our own bottom bars, and the map's
 * bottom-left corner, where Mapbox's logo must stay visible.
 */
const AVOID = '[data-consent-avoid], .mapboxgl-ctrl-bottom-left'

/**
 * The cookie choice (Jerson, 2026-12-07). Shown until the visitor picks
 * ACEPTAR or RECHAZAR, and again from the footer's "Cookies" link. It never
 * blocks the page: no backdrop, and the site works underneath it.
 *
 * Both buttons look the same on purpose — equal prominence is the legal
 * point (Peru's regulator, RD 100-2024).
 *
 * It sits above bottom bars instead of over them: elements marked
 * `data-consent-avoid` (the phone's bottom tabs and the map's VER LISTA bar)
 * and the map's Mapbox logo push it up, and `--consent-banner-space` on the page root tells scrolling
 * areas (the dashboard, the footer) how much room to leave so the publish
 * wizard's buttons can always scroll clear of it.
 *
 * DISC-13 (switch `cookieChoices`, off on production): the card gains an
 * ELEGIR link that opens "Elegir cookies" — Medición and Anuncios chosen one
 * by one — and the footer's "Cookies" link and the privacy page's button open
 * that window directly. Switch off, the card is exactly the live one.
 */
export default function CookieBanner() {
  const [choice, setChoice] = useState<CookieState | null>(() => getCookieConsent())
  const [open, setOpen] = useState(() => getCookieConsent() === null)
  const [choosing, setChoosing] = useState(false)
  const choicesOn = useCapabilitySwitch(COOKIE_CHOICES_SWITCH)
  const choicesOnRef = useRef(choicesOn)
  choicesOnRef.current = choicesOn
  const [bottom, setBottom] = useState(BASE)
  const cardRef = useRef<HTMLDivElement>(null)
  const location = useLocation()
  // VAR-02: on a first visit the welcome card goes first; the cookie card follows it.
  const welcomeShowing = useWelcomeShowing()
  // LAND-STYLE: on the phone landing the card is a compact strip, so the hero's title and VER EL MAPA stay in view
  // (the hero lifts itself by --consent-banner-space).
  const desktop = useIsDesktop()
  const newLanding = useCapabilitySwitch(NEW_LANDING_SWITCH)
  // WEB-LANDING56: the same short strip on the 3D landing, so its first words stay in view.
  const landing56 = useCapabilitySwitch(LANDING56_SWITCH)
  const compact = (newLanding || landing56) && !desktop && location.pathname === '/' && choice === null

  useEffect(() => onCookieConsentChange(setChoice), [])
  useEffect(
    () => onOpenCookieSettings(() => (choicesOnRef.current ? setChoosing(true) : setOpen(true))),
    [],
  )

  // Lift above bottom chrome. Polled while open: the map's bar slides when a
  // listing card opens, which no resize event reports.
  useEffect(() => {
    if (!open) return
    const measure = () => {
      let lift = BASE
      const vh = window.innerHeight
      document.querySelectorAll<HTMLElement>(AVOID).forEach((el) => {
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0 || r.top < vh / 2) return
        lift = Math.max(lift, vh - r.top + GAP)
      })
      setBottom((prev) => (prev === lift ? prev : lift))
    }
    measure()
    const id = window.setInterval(measure, 300)
    window.addEventListener('resize', measure)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('resize', measure)
    }
  }, [open, location.pathname])

  // Tell scrolling areas how much room the card takes.
  useLayoutEffect(() => {
    const root = document.documentElement
    if (!open || !cardRef.current) {
      root.style.setProperty('--consent-banner-space', '0px')
      return
    }
    const card = cardRef.current
    const update = () =>
      root.style.setProperty('--consent-banner-space', `${card.offsetHeight + BASE + GAP}px`)
    update()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    ro?.observe(card)
    return () => {
      ro?.disconnect()
      root.style.setProperty('--consent-banner-space', '0px')
    }
  }, [open])

  // A private page (the owner report) loads no tracker whatever the choice, so
  // there is nothing to ask; on a phone the card covered the report (VAR-07).
  if (isPrivatePath(location.pathname)) return null

  const choose = (next: CookieChoice) => {
    setCookieConsent(next)
    setOpen(false)
  }

  const chooser = choicesOn ? (
    <CookieChoices
      isOpen={choosing}
      onClose={() => setChoosing(false)}
      onSaved={() => {
        setChoosing(false)
        setOpen(false)
      }}
    />
  ) : null

  if (!open) return chooser
  if (welcomeShowing) return null

  if (compact) {
    return (
      <>
        <div
          ref={cardRef}
          role="region"
          aria-label="Cookies"
          className="fixed inset-x-3 z-[44] rounded-2xl border border-border bg-white p-3 shadow-large print:hidden"
          style={{ bottom: `calc(${bottom}px + env(safe-area-inset-bottom, 0px))` }}
        >
          <p className="text-sm leading-snug text-text-secondary">
            Usamos cookies para medir anuncios y cómo se usa Oqupa.{' '}
            <Link to="/privacy#cookies" className="text-secondary underline underline-offset-2">Más información</Link>
          </p>
          <div className="mt-2 flex gap-3">
            <Button type="button" onClick={() => choose('accepted')} className="h-10 min-w-0 flex-1 px-3">ACEPTAR</Button>
            <Button type="button" onClick={() => choose('rejected')} className="h-10 min-w-0 flex-1 px-3">RECHAZAR</Button>
          </div>
        </div>
        {chooser}
      </>
    )
  }

  return (
    <>
    <div
      ref={cardRef}
      role="region"
      aria-label="Cookies"
      className="fixed inset-x-4 z-[44] mx-auto max-w-md rounded-2xl border border-border bg-white p-4 shadow-large md:inset-x-auto md:left-6 md:mx-0 md:w-[420px] md:max-w-[calc(100vw-3rem)] print:hidden"
      style={{ bottom: `calc(${bottom}px + env(safe-area-inset-bottom, 0px))` }}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-serif text-lg font-normal text-text-primary">Cookies</h2>
        {choice !== null && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Cerrar"
            className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </div>
      <p className="mt-1 text-sm leading-relaxed text-text-secondary">
        Con tu permiso usamos cookies de Meta y Google Analytics para medir nuestros anuncios y
        cómo se usa Oqupa. Las necesarias para que el sitio funcione siempre están activas.
      </p>
      {choice !== null && (
        <p className="mt-2 text-sm text-text-primary">
          Tu elección actual:{' '}
          <span className="font-medium">{choiceWord(choice)}</span>
        </p>
      )}
      <Link
        to="/privacy#cookies"
        className="mt-2 inline-block text-sm text-secondary underline underline-offset-2 hover:text-secondary-hover"
      >
        Más información
      </Link>
      <div className="mt-3 flex gap-3">
        <Button
          type="button"
          onClick={() => choose('accepted')}
          aria-pressed={choice === 'accepted'}
          className="h-11 min-w-0 flex-1 px-3"
        >
          ACEPTAR
        </Button>
        <Button
          type="button"
          onClick={() => choose('rejected')}
          aria-pressed={choice === 'rejected'}
          className="h-11 min-w-0 flex-1 px-3"
        >
          RECHAZAR
        </Button>
      </div>
      {choicesOn && (
        <button
          type="button"
          onClick={() => setChoosing(true)}
          className="mx-auto mt-1 flex min-h-11 items-center px-3 text-sm font-medium text-secondary underline-offset-2 hover:text-secondary-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-lg"
        >
          Elegir
        </button>
      )}
    </div>
    {chooser}
    </>
  )
}

/** The current choice in words; a mix from Elegir names the one that is on. */
function choiceWord(choice: CookieState): string {
  if (choice === 'accepted') return 'Aceptar'
  if (choice === 'rejected') return 'Rechazar'
  return getCookiePurposes()?.measurement ? 'Solo medición' : 'Solo anuncios'
}
