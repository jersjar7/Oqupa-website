import { lazy, Suspense, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useScrollHeader } from '@/hooks/useScrollHeader'
import Header from '@/components/layout/Header'
import Footer from '@/components/layout/Footer'
import PageTransition from '@/app/components/ui/PageTransition'
import PublicTabBar from '@/app/components/shell/PublicTabBar'
import PhoneFooter from '@/app/components/shell/PhoneFooter'
import OfflineScreen, { useLostConnection } from '@/app/components/shell/OfflineScreen'
import GetAppStrip from '@/app/components/shell/GetAppStrip'
import { useSmartAppBanner } from '@/app/components/shell/getApp'
import { hidesTabBar, usePhoneShellRoot, usePhoneShellSwitch } from '@/app/components/shell/phoneShell'
import { usePhonePro } from '@/app/components/shell/phonePro'

import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import { usePublishResumeStore } from '@/app/features/publicar/publishDoor'
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { FIRST_VISIT_SWITCH } from '@/app/features/firstVisit/firstVisit'
import OfflineBar from '@/app/features/firstVisit/OfflineBar'
import { MAP_FIRST_SWITCH } from '@/app/features/mapFirst/mapFirst'
import { useNewLandingActive, LANDING_LINKS } from '@/app/features/landing/landingLogic'
import { LANDING56_SWITCH, showLanding56 } from '@/app/features/landing56/landing56Logic'
import { useIsDesktop } from '@/hooks/useMediaQuery'

// DISC-11: loaded the first time someone presses "Entrar".
const EntrarModal = lazy(() => import('@/app/features/entrar/EntrarModal'))
// GAP-03: «Tienes un borrador», loaded the first time PUBLICAR asks it.
const PublishResumeHost = lazy(() => import('@/app/features/publicar/DraftResumeDialog').then((m) => ({ default: m.PublishResumeHost })))

export default function Layout() {
  const location = useLocation()
  const { isScrolled, heroRef } = useScrollHeader()
  const entrarOpen = useEntrarStore((s) => s.isOpen)
  const resumeOpen = usePublishResumeStore((s) => s.open)

  // VAR-02 (ADR-099 #1): with `mapFirstHome` on, `/` is the map, not the landing page.
  const mapFirst = useCapabilitySwitch(MAP_FIRST_SWITCH)
  // LAND-W: the new oqupa.com landing (computer, `newLanding` on) draws its own top bar and footer.
  const landing56 = showLanding56(useCapabilitySwitchState(LANDING56_SWITCH), location.pathname)
  // WEB-LANDING56: the 3D landing draws its own top bar and footer, and keeps no tab bar or app strip.
  const newLanding = (useNewLandingActive() && location.pathname === '/') || landing56
  // LAND-STYLE: on a computer the landing keeps the site's real top bar (white, 72 px, its own section links); a phone has its own bar.
  const desktop = useIsDesktop()
  const landingBar = newLanding && !landing56 && desktop
  const isLanding = location.pathname === '/' && !mapFirst
  const headerVariant = isLanding ? 'full' : 'minimal'
  // Non-landing pages have no hero element, so force compact header
  const effectiveIsScrolled = isLanding ? isScrolled : true
  const isExplore = location.pathname === '/explorar' || (mapFirst && !newLanding && location.pathname === '/')

  // VAR-01: the phone website's shell, behind the phoneShell switch. Every
  // piece below is drawn under 768 px only; the computer is unchanged.
  const shell = usePhoneShellSwitch()
  // LAND-M: the phone landing is its own page: no tab bar and no app strip (it has its own app invite).
  const withTabs = shell && !hidesTabBar(location.pathname) && !newLanding
  // VAR-60: Ajustes is under Tú, as drawn (m-w-settings).
  const tuActive = usePhonePro() && location.pathname.startsWith('/ajustes')
  usePhoneShellRoot(shell, withTabs)
  useSmartAppBanner(shell, location.pathname)
  const { lost, retry } = useLostConnection()
  const [attempt, setAttempt] = useState(0)
  const offline = shell && lost
  // GAP-01 (w-offline): on a computer the page stays, with the dark bar on top.
  const firstVisitOn = useCapabilitySwitch(FIRST_VISIT_SWITCH)
  const retryPage = () => { if (retry()) setAttempt((n) => n + 1) }

  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="flex min-h-screen flex-col pb-[var(--phone-tabbar,0px)]">
      {!newLanding && (
        <Header
          variant={headerVariant}
          isScrolled={effectiveIsScrolled}
        />
      )}
      {landingBar && <Header variant="full" bar links={LANDING_LINKS} />}

      <GetAppStrip enabled={shell && !isExplore && !newLanding} />

      {/* GAP-01: while the offline bar shows on a computer, the page moves down to make room for it. */}
      <main className={`flex-1 max-md:pt-[var(--getapp-strip,0px)] ${landingBar ? 'pt-[72px]' : ''} ${firstVisitOn && lost ? 'md:pt-[94px]' : ''}`}>
        {offline && (
          <div className="md:hidden">
            <OfflineScreen onRetry={retryPage} />
          </div>
        )}
        {/* Offline on a phone: the page gives way to "Sin conexión"; REINTENTAR draws it again. */}
        <div className={offline ? 'contents max-md:hidden' : 'contents'}>
          {/* The 3D landing pins its stage with position: fixed, which a moving (transformed) parent would break. */}
          {landing56 ? <Outlet context={{ heroRef }} /> : (
            <PageTransition key={`${location.pathname}#${attempt}`}>
              <Outlet context={{ heroRef }} />
            </PageTransition>
          )}
        </div>
      </main>

      {/* The explore page is a full-screen map: a footer behind it only ever
          showed through as a strip under the header (2026-10-25). */}
      {!isExplore && !newLanding && (shell ? (
        <>
          {/* Offline: the message alone above the tab bar, as in the concept. */}
          {/* VAR-04: the Tú page is a menu; it ends with the store badges, not the footer (L41). */}
          {!offline && location.pathname !== '/tu' && <PhoneFooter />}
          <div className="hidden md:block"><Footer /></div>
        </>
      ) : <Footer />)}

      {withTabs && <PublicTabBar tuActive={tuActive} />}

      {firstVisitOn && lost && (
        <div className="pointer-events-none fixed inset-x-0 top-[84px] z-[60] mx-auto hidden max-w-6xl px-6 md:block">
          <OfflineBar className="pointer-events-auto shadow-float" onRetry={retryPage} />
        </div>
      )}

      {/* DISC-11: "Entrar" opens over whatever page this is (webAccount switch). */}
      {entrarOpen && <Suspense fallback={null}><EntrarModal /></Suspense>}
      {/* GAP-03 (D17): PUBLICAR with a draft asks first, over this page (publishWizard switch). */}
      {resumeOpen && <Suspense fallback={null}><PublishResumeHost /></Suspense>}
    </div>
  )
}
