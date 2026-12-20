import { useCallback } from 'react'
import GuardadosLink from './GuardadosLink'
import NotificationBell from '@/app/features/notifications/components/NotificationBell'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { usePhoneListing, LISTING_HEADER_SLOT } from '@/app/features/phoneListing/phoneListing'
import { Building2, CreditCard, Heart, Home, IdCard, LifeBuoy, LogOut, Settings } from 'lucide-react'
import AccountMenu from '@/app/components/ui/AccountMenu'
import Avatar from '@/app/components/ui/Avatar'
import { hasNegocio, personSubtitle, useAccountContext, type AccountContext } from '@/app/features/account/accountContext'
import { profilePhoto } from '@/lib/imageUrl'
import { useSignOutConfirm } from '@/app/components/SignOutConfirm'
import { useMobileMenu } from '@/hooks/useMobileMenu'
import { useAuthStore } from '@/stores/authStore'
import { useOwnPhotoRef } from '@/app/features/profilePhoto/profilePhotoSwitch'
import { authService } from '@/services/authService'
import UserMenu from '@/components/layout/UserMenu'
import { setReturnUrl } from '@/lib/utils'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import { useWebAccount, workDoors } from '@/app/features/entrar/webAccount'
import { usePublishDoor } from '@/app/features/publicar/publishDoor'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import { useSignOutToMap } from '@/app/features/ajustes/useSignOutToMap'

interface HeaderProps {
  variant?: 'full' | 'minimal'
  isScrolled?: boolean
  heroRef?: React.RefObject<HTMLElement | null>
  /** LAND-STYLE: the landing page's top bar (concept A32–A55): white, 72 px, its own section links. */
  bar?: boolean
  links?: NavLink[]
}

interface NavLink {
  label: string
  href: string
  isRoute?: boolean
  action?: string
  beforeNavigate?: () => void
}

const NAV_LINKS: NavLink[] = [
  { label: 'Explorar', href: '/explorar', isRoute: true },
  { label: 'Contacto', href: '#contacto' },
]

/**
 * The door. "PUBLICAR" as the primary, filled CTA on every page
 * variant — sellers over 40 publish from a laptop, so this is the website's
 * most important button (docs/new-user-navigation-path.md, step 4).
 * One verb for the action everywhere, as in the app: "Publicar" (founder,
 * 2026-10-31; replaced "Anuncia tu propiedad", 2026-08-25 rule).
 * A visitor goes to create an account with the
 * wizard stashed as the return address; a signed-in person goes straight to the wizard.
 */
export function PublishCta({ className = '', onNavigate, unstyled = false, children = 'Publicar' }: { className?: string; onNavigate?: () => void; unstyled?: boolean; children?: React.ReactNode }) {
  // Rendered immediately: a visitor's destination does not depend on the
  // auth store, and the site's most important button must not pop in after
  // Firebase resolves and shift the header (hostile review, 2026-08-26).
  const { firebaseUser } = useAuthStore()
  // Visitors go to the ONE entry screen (Google first); the wizard is the
  // stashed return address.
  const to = firebaseUser ? '/app/listings/new' : '/app/login'
  // GAP-03: the publishing gate for a visitor, «Tienes un borrador» for a draft.
  const door = usePublishDoor()
  return (
    <Link
      to={to}
      onClick={(e) => {
        if (door(e, Boolean(firebaseUser))) {
          onNavigate?.()
          return
        }
        // Always stash the wizard as the return address: a signed-in person
        // with an unverified phone is bounced to /app/verify by VerifiedGuard
        // and must land in the wizard afterwards, never on the dashboard.
        setReturnUrl('/app/listings/new')
        onNavigate?.()
      }}
      className={unstyled ? className : `inline-flex h-10 items-center justify-center rounded-full bg-primary px-3 font-sans text-xs font-bold uppercase tracking-[0.5px] text-white transition-colors hover:bg-primary-hover sm:h-12 sm:px-6 sm:text-base sm:tracking-[1px] ${className}`}
    >
      {children}
    </Link>
  )
}

/**
 * NEG-13 (ADR-086): "Negocio" in the top bar, for asesores and members of an
 * inmobiliaria only — a buyer never sees it. Behind the `inmobiliarias`
 * switch; shown once membership has been read.
 */
function NegocioLink({ className, onNavigate }: { className: string; onNavigate?: () => void }) {
  const { ctx } = useAccountContext()
  if (!ctx || !hasNegocio(ctx)) return null
  return <Link to="/app" onClick={onNavigate} className={className}>Negocio</Link>
}

/**
 * NEG-13 (ADR-086): the person's own things, the same for everyone — one
 * person, one account, so nothing here changes account. A person with no
 * Negocio keeps Mi panel (her own listings) first.
 */
function accountPages(ctx: AccountContext | null, webAccount = false) {
  const own = [
    { id: 'guardados', label: 'Guardados', to: '/app/lists', icon: <Heart className="h-[19px] w-[19px]" /> },
    { id: 'pagos', label: 'Pagos', to: '/app/payments', icon: <CreditCard className="h-[19px] w-[19px]" /> },
    // DISC-11: Ajustes with its left menu (W-C3) when `webAccount` is on.
    { id: 'ajustes', label: 'Ajustes', to: webAccount ? '/ajustes' : '/app/profile', icon: <Settings className="h-[19px] w-[19px]" /> },
    // Help, as the app's SOPORTE (ADR-046 #16).
    { id: 'ayuda', label: 'Ayuda', to: '/app/ayuda', icon: <LifeBuoy className="h-[19px] w-[19px]" /> },
  ]
  const panel = { id: 'panel', label: 'Mi panel', to: '/app', icon: <Home className="h-[19px] w-[19px]" /> }
  return ctx && hasNegocio(ctx) ? own : [panel, ...own]
}

/**
 * The line under her name in the avatar menu: her role when she has one;
 * with `webAccount` on, otherwise "Celular confirmado" (concept C2).
 */
function menuSubtitle(ctx: AccountContext | null, web: boolean, phoneConfirmed: boolean): string | undefined {
  const role = ctx ? personSubtitle(ctx) : undefined
  if (role) return role
  return web && phoneConfirmed ? 'Celular confirmado' : undefined
}

const DOOR_ICONS = { asesor: IdCard, negocio: Building2 } as const

/**
 * DISC-11 (W-C2): "¿Trabajas en bienes raíces?" — Soy asesor, Oqupa Negocio.
 * With inmobiliarias on, none until her membership is known: a member must
 * never be offered to create one (review round 1, L6).
 */
function doorLinks(inmOn: boolean, ctx: AccountContext | null, isVerifiedRealtor: boolean) {
  if (inmOn && !ctx) return []
  return workDoors(ctx, isVerifiedRealtor).map((d) => {
    const Icon = DOOR_ICONS[d.id]
    return { ...d, icon: <Icon className="h-[19px] w-[19px]" /> }
  })
}

/**
 * DISC-11 (W-C1): "Entrar" opens the sign-in window over this page. Same
 * outline pill as "Iniciar sesión", which it replaces when `webAccount` is on.
 */
function EntrarButton({ className, onOpen }: { className: string; onOpen?: () => void }) {
  const openEntrar = useEntrarStore((s) => s.openEntrar)
  return (
    <button type="button" onClick={() => { onOpen?.(); openEntrar() }} className={className}>
      Entrar
    </button>
  )
}

export function AuthBlock() {
  const { firebaseUser, user, isInitialized } = useAuthStore()
  // PRO-12: with profilePhoto on, the photo saved by the app or Nombre y foto (photoKey) first.
  const ownPhoto = useOwnPhotoRef(user)
  const location = useLocation()
  const navigate = useNavigate()
  const { on, ctx } = useAccountContext()
  const web = useWebAccount()
  const signOut = useSignOutConfirm(() => authService.logout())
  const signOutToMap = useSignOutToMap()

  if (!isInitialized) return null

  if (!firebaseUser && web) {
    return (
      <EntrarButton className="inline-flex h-10 items-center whitespace-nowrap rounded-full border-[1.5px] border-secondary px-4 font-sans text-sm font-medium uppercase text-secondary transition-colors hover:border-secondary-hover hover:text-secondary-hover sm:h-12 sm:px-6 sm:text-base" />
    )
  }

  if (!firebaseUser) {
    return (
      <Link
        to="/app/login"
        onClick={() => setReturnUrl(location.pathname)}
        className="inline-flex h-10 items-center whitespace-nowrap rounded-full border-[1.5px] border-secondary px-4 font-sans text-sm font-medium uppercase text-secondary transition-colors hover:border-secondary-hover hover:text-secondary-hover sm:h-12 sm:px-6 sm:text-base"
      >
        Iniciar sesión
      </Link>
    )
  }

  const userName = user?.name?.trim() || user?.email || '...'

  if (on || web) {
    const out = web ? signOutToMap : signOut
    return (
      <>
        <AccountMenu
          person={{
            name: userName,
            subtitle: menuSubtitle(ctx, web, Boolean(user?.isPhoneVerified)),
            photoUrl: ownPhoto ? profilePhoto(ownPhoto) : undefined,
          }}
          pages={accountPages(ctx, web).map((p) => ({ id: p.id, label: p.label, icon: p.icon, onSelect: () => navigate(p.to) }))}
          workLinks={web ? doorLinks(on, ctx, Boolean(user?.isVerifiedRealtor)).map((d) => ({ id: d.id, label: d.label, icon: d.icon, onSelect: () => navigate(d.to) })) : []}
          onSignOut={out.ask}
        />
        {out.dialog}
      </>
    )
  }

  return (
    <>
      <UserMenu
        userName={userName}
        items={[
          {
            label: 'Mi panel',
            icon: <Home className="h-4 w-4" />,
            to: '/app',
          },
          // Help in the signed-in menu, as the app's SOPORTE (ADR-046 #16).
          {
            label: 'Ayuda',
            icon: <LifeBuoy className="h-4 w-4" />,
            to: '/app/ayuda',
          },
          {
            label: 'Cerrar sesión',
            icon: <LogOut className="h-4 w-4" />,
            onClick: signOut.ask,
            className: 'text-error',
          },
        ]}
      />
      {signOut.dialog}
    </>
  )
}

function MobileAuthBlock({ onNavigate }: { onNavigate: () => void }) {
  const { firebaseUser, user, isInitialized } = useAuthStore()
  // PRO-12: with profilePhoto on, the photo saved by the app or Nombre y foto (photoKey) first.
  const ownPhoto = useOwnPhotoRef(user)
  const location = useLocation()
  const { on, ctx } = useAccountContext()
  const web = useWebAccount()
  const signOut = useSignOutConfirm(async () => {
    onNavigate()
    await authService.logout()
  })
  const signOutToMap = useSignOutToMap(onNavigate)

  if (!isInitialized) return null

  if (!firebaseUser && web) {
    return (
      <EntrarButton
        onOpen={onNavigate}
        className="mt-4 flex h-12 w-full items-center justify-center rounded-full border-[1.5px] border-secondary font-sans text-base font-medium uppercase text-secondary transition-colors hover:border-secondary-hover hover:text-secondary-hover"
      />
    )
  }

  if (!firebaseUser) {
    return (
      <Link
        to="/app/login"
        onClick={() => { setReturnUrl(location.pathname); onNavigate() }}
        className="mt-4 flex h-12 w-full items-center justify-center rounded-full border-[1.5px] border-secondary font-sans text-base font-medium uppercase text-secondary transition-colors hover:border-secondary-hover hover:text-secondary-hover"
      >
        Iniciar sesión
      </Link>
    )
  }

  const userName = user?.name?.trim() || user?.email || '...'

  if (on || web) {
    const out = web ? signOutToMap : signOut
    const doors = web ? doorLinks(on, ctx, Boolean(user?.isVerifiedRealtor)) : []
    const subtitle = menuSubtitle(ctx, web, Boolean(user?.isPhoneVerified))
    return (
      <div className="mt-4 border-t border-border pt-4">
        {/* The same layout as the avatar menu on a computer (design review r1). */}
        <div className="mb-2 flex items-center gap-3 px-1">
          <Avatar name={userName} photoUrl={ownPhoto ? profilePhoto(ownPhoto) : undefined} size={38} />
          <div className="min-w-0">
            <div className="truncate font-sans text-base font-medium text-ink">{userName}</div>
            {subtitle && <div className="line-clamp-2 text-[15px] leading-5 text-ink">{subtitle}</div>}
          </div>
        </div>
        <div role="separator" className="mx-1 mb-1 h-px bg-border" />
        {accountPages(ctx, web).map((p) => (
          <Link
            key={p.id}
            to={p.to}
            onClick={onNavigate}
            className="flex min-h-11 items-center gap-3 rounded-lg px-1 py-2 font-sans text-base text-ink transition-colors hover:text-secondary"
          >
            {p.icon}
            {p.label}
          </Link>
        ))}
        {doors.length > 0 && (
          <>
            <div role="separator" className="mx-1 my-1 h-px bg-border" />
            <div className="px-1 pb-1 pt-2 font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary">¿Trabajas en bienes raíces?</div>
            {doors.map((d) => (
              <Link
                key={d.id}
                to={d.to}
                onClick={onNavigate}
                className="flex min-h-11 items-center gap-3 rounded-lg px-1 py-2 font-sans text-base font-medium text-secondary transition-colors hover:text-secondary-hover"
              >
                {d.icon}
                {d.label}
              </Link>
            ))}
            <div role="separator" className="mx-1 my-1 h-px bg-border" />
          </>
        )}
        <button
          onClick={out.ask}
          className="flex min-h-11 w-full items-center gap-3 rounded-lg px-1 py-2 font-sans text-base text-ink transition-colors hover:text-secondary"
        >
          <LogOut className="h-[19px] w-[19px]" />
          Cerrar sesión
        </button>
        {out.dialog}
      </div>
    )
  }

  return (
    <div className="mt-4 border-t border-border pt-4">
      <div className="mb-2 px-1 text-xs font-medium uppercase tracking-wider text-text-tertiary">
        {userName}
      </div>
      <Link
        to="/app"
        onClick={onNavigate}
        className="flex items-center gap-2 rounded-lg px-1 py-2 text-base font-medium text-text-primary transition-colors hover:text-primary"
      >
        <Home className="h-4 w-4" />
        Mi panel
      </Link>
      <Link
        to="/app/ayuda"
        onClick={onNavigate}
        className="flex min-h-11 items-center gap-2 rounded-lg px-1 py-2 text-base font-medium text-text-primary transition-colors hover:text-primary"
      >
        <LifeBuoy className="h-4 w-4" />
        Ayuda
      </Link>
      <button
        onClick={signOut.ask}
        className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1 py-2 text-base font-medium text-error transition-colors hover:text-error/80"
      >
        <LogOut className="h-4 w-4" />
        Cerrar sesión
      </button>
      {signOut.dialog}
    </div>
  )
}

export default function Header({
  variant = 'full',
  isScrolled = false,
  bar = false,
  links = NAV_LINKS,
}: HeaderProps) {
  const { isOpen, toggle, close, menuRef, toggleRef } = useMobileMenu()
  // VAR-03 (m-w-listing): on a listing at phone width the right of the header is share and heart (the page fills the slot), not Guardados, the bell and PUBLICAR.
  const phoneListing = usePhoneListing()
  const headerPath = useLocation().pathname
  const listingHeader = phoneListing && headerPath.startsWith('/property/')

  const handleSmoothScroll = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
      e.preventDefault()
      close()
      const id = href.replace('#', '')
      const element = document.getElementById(id)
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' })
      }
    },
    [close]
  )

  const handleAction = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, action: string) => {
      e.preventDefault()
      close()
      window.dispatchEvent(new CustomEvent(action))
    },
    [close]
  )

  return (
    <header
      data-site-header=""
      className={`fixed top-0 left-0 right-0 z-50 print:hidden transition-all duration-300 ${
        bar
          ? 'flex h-[72px] items-center border-b border-border bg-white'
          : `bg-cream/95 backdrop-blur-xl ${isScrolled ? 'shadow-light py-3' : 'py-5'}`
      }`}
    >
      <div className={`mx-auto px-4 sm:px-6 lg:px-8 ${bar ? 'w-full max-w-none' : 'max-w-7xl'}`}>
        <div className="flex items-center justify-between">
          {/* Logo */}
          {variant === 'minimal' ? (
            <Link to="/" className="flex items-center">
              <img
                src={logo}
                alt="Oqupa"
                className={`transition-all duration-300 ${
                  isScrolled ? 'h-10 sm:h-12' : 'h-[60px]'
                }`}
              />
            </Link>
          ) : (
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault()
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              className="flex shrink-0 items-center"
            >
              <img
                src={logo}
                alt="Oqupa"
                className={`max-w-none transition-all duration-300 ${
                  bar ? 'h-[52px]' : isScrolled ? 'h-12' : 'h-[60px] md:h-12 lg:h-[60px]'
                }`}
              />
            </a>
          )}

          {/* Desktop Nav (full variant) */}
          {variant === 'full' && (
            <nav className={`hidden items-center gap-3 md:flex ${bar ? 'lg:gap-7' : 'lg:gap-8'}`}>
              {/* Between tablet and computer width the row is tight: smaller
                  gaps and pills keep every label on one line (they broke in
                  two at 820px, 2026-10-25). */}
              {links.map((link) =>
                link.isRoute ? (
                  <Link
                    key={link.label}
                    to={link.href}
                    onClick={link.beforeNavigate}
                    className={bar
                      ? 'hidden whitespace-nowrap font-sans text-base font-medium text-ink-secondary transition-colors duration-200 hover:text-secondary lg:inline'
                      : 'whitespace-nowrap font-sans text-xs font-medium uppercase text-secondary transition-colors duration-200 hover:text-primary lg:text-sm'}
                  >
                    {link.label}
                  </Link>
                ) : (
                  <a
                    key={link.label}
                    href={link.href}
                    onClick={(e) =>
                      link.action
                        ? handleAction(e, link.action)
                        : handleSmoothScroll(e, link.href)
                    }
                    className={bar
                      ? 'hidden whitespace-nowrap font-sans text-base font-medium text-ink-secondary transition-colors duration-200 hover:text-secondary lg:inline'
                      : 'whitespace-nowrap font-sans text-xs font-medium uppercase text-secondary transition-colors duration-200 hover:text-primary lg:text-sm'}
                  >
                    {link.label}
                  </a>
                )
              )}
              <NegocioLink className="whitespace-nowrap font-sans text-xs font-medium uppercase text-secondary transition-colors duration-200 hover:text-primary lg:text-sm" />
              <GuardadosLink always={bar} />
              <NotificationBell />
              <PublishCta className="whitespace-nowrap md:px-4 md:text-sm lg:px-6 lg:text-base">{bar ? '+ Publicar' : undefined}</PublishCta>
              <AuthBlock />
            </nav>
          )}

          {/* Minimal variant: auth block only */}
          {variant === 'minimal' && (
            <div className="flex items-center gap-2 sm:gap-3">
              {/* On a phone the header cannot hold the logo and two full-text
                  pills (measured: ~530px in a 328px row). The door wins; the
                  sign-in pill returns at sm. Sign-in stays one tap away — the
                  register page and the WhatsApp gate both say
                  "¿Ya tienes cuenta?". Hostile review 2026-08-26. */}
              {/* NEG-13: wherever the avatar menu shows (from sm); on a phone the door wins the row. */}
              <NegocioLink className="hidden whitespace-nowrap px-2 font-sans text-sm font-medium uppercase text-secondary transition-colors duration-200 hover:text-primary sm:inline" />
              {listingHeader && <div id={LISTING_HEADER_SLOT} className="flex items-center gap-1" />}
              <div className={listingHeader ? 'hidden' : 'contents'}>
              <GuardadosLink />
              <NotificationBell />
              {/* VAR-01: on a phone with the tab bar, its raised Publicar replaces this pill (phone-shell-hide, index.css). */}
              <PublishCta className="phone-shell-hide whitespace-nowrap" />
              </div>
              <div className="hidden sm:flex">
                <AuthBlock />
              </div>
            </div>
          )}

          {/* Phone, full variant: the Guardados heart beside the menu, so a
              visitor's saves are one tap away on every page (ADR-034 item 6;
              it was missing here, 2026-10-25). */}
          {variant === 'full' && (
            <div className="ml-auto mr-1 flex items-center md:hidden">
              <GuardadosLink />
              <NotificationBell />
            </div>
          )}

          {/* Mobile Hamburger (full variant only) */}
          {variant === 'full' && (
            <button
              ref={toggleRef}
              onClick={toggle}
              className="relative z-50 flex h-10 w-10 items-center justify-center md:hidden"
              aria-label={isOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={isOpen}
            >
              <div className="flex w-6 flex-col gap-1.5">
                <span
                  className={`block h-0.5 w-full transition-all duration-300 ${
                    isOpen
                      ? 'translate-y-2 rotate-45 bg-text-primary'
                      : 'bg-text-primary'
                  }`}
                />
                <span
                  className={`block h-0.5 w-full transition-all duration-300 ${
                    isOpen
                      ? 'scale-x-0 opacity-0'
                      : 'bg-text-primary'
                  }`}
                />
                <span
                  className={`block h-0.5 w-full transition-all duration-300 ${
                    isOpen
                      ? '-translate-y-2 -rotate-45 bg-text-primary'
                      : 'bg-text-primary'
                  }`}
                />
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Menu (full variant only) */}
      {variant === 'full' && (
        <>
          {/* Backdrop overlay */}
          <div
            className={`fixed inset-0 z-40 bg-black/50 transition-opacity duration-300 md:hidden ${
              isOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
            onClick={close}
            aria-hidden="true"
          />

          {/* Slide-down menu */}
          <div
            ref={menuRef}
            className={`fixed top-0 right-0 left-0 z-40 transform bg-cream pt-20 shadow-medium transition-transform duration-300 ease-in-out md:hidden ${
              isOpen ? 'translate-y-0' : '-translate-y-full'
            }`}
          >
            <nav className="mx-auto max-w-7xl px-4 pb-6 sm:px-6">
              {NAV_LINKS.map((link) =>
                link.isRoute ? (
                  <Link
                    key={link.label}
                    to={link.href}
                    onClick={() => { link.beforeNavigate?.(); close() }}
                    className="block border-b border-border py-4 font-sans text-base font-medium uppercase text-secondary transition-colors duration-200 hover:text-primary"
                  >
                    {link.label}
                  </Link>
                ) : (
                  <a
                    key={link.label}
                    href={link.href}
                    onClick={(e) =>
                      link.action
                        ? handleAction(e, link.action)
                        : handleSmoothScroll(e, link.href)
                    }
                    className="block border-b border-border py-4 font-sans text-base font-medium uppercase text-secondary transition-colors duration-200 hover:text-primary"
                  >
                    {link.label}
                  </a>
                )
              )}
              <NegocioLink
                onNavigate={close}
                className="block border-b border-border py-4 font-sans text-base font-medium uppercase text-secondary transition-colors duration-200 hover:text-primary"
              />
              <PublishCta className="mt-4 w-full" onNavigate={close} />
            <MobileAuthBlock onNavigate={close} />
            </nav>
          </div>
        </>
      )}
    </header>
  )
}
