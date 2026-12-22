// `/`: the landing page while `mapFirstHome` is off; on, the live map with the
// welcome card (ADR-099 #1). Nothing is drawn until the switch has been read,
// so a visitor never sees the landing page flash before the map.
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import LandingPage from '@/pages/LandingPage'
import ExplorePage from '@/pages/ExplorePage'
import NewLanding from '@/app/features/landing/NewLanding'
import { NEW_LANDING_SWITCH, landingKind } from '@/app/features/landing/landingLogic'
import { LANDING56_SWITCH } from '@/app/features/landing56/landing56Logic'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import WelcomeCard from './WelcomeCard'
import { webglAvailable } from './webgl'
import { MAP_FIRST_SWITCH, hideWelcome, openWelcomeIfFirstVisit, useWelcomeShowing } from './mapFirst'

// WEB-LANDING56: the 3D landing is its own chunk (words, styles, pictures); the 3D engine and three.js are chunks of their own, loaded after it.
const Landing56 = lazy(() => import('@/app/features/landing56/Landing56'))

// LAND-M: the phone's landing is its own chunk; a computer never loads it.
const PhoneLanding = lazy(() => import('@/app/features/landing/PhoneLanding'))

function MapFirstHome() {
  const showing = useWelcomeShowing()
  useEffect(() => {
    openWelcomeIfFirstVisit()
    return hideWelcome
  }, [])
  return (
    <>
      <ExplorePage />
      {showing && <WelcomeCard />}
    </>
  )
}

// If the map fails to start (no WebGL, a blocked GPU), `/` shows the landing
// page, the same one as with the switch off, instead of an error screen.
class MapFallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <LandingPage /> : this.props.children }
}

export default function HomeRoute() {
  const on = useCapabilitySwitchState(MAP_FIRST_SWITCH)
  // LAND-W / LAND-M: `newLanding` makes `/` the new landing page, computer or phone (before mapFirstHome is asked).
  const landing = useCapabilitySwitchState(NEW_LANDING_SWITCH)
  // WEB-LANDING56: `landing3d` makes `/` the 3D landing, phone or computer, before everything else is asked.
  const landing56 = useCapabilitySwitchState(LANDING56_SWITCH)
  const isDesktop = useIsDesktop()
  const [canMap] = useState(webglAvailable)
  if (on === 'loading' || landing === 'loading' || landing56 === 'loading') return <div className="fixed inset-0 bg-cream" />
  if (landing56 === true) return <Suspense fallback={<div className="fixed inset-0 bg-cream" />}><Landing56 /></Suspense>
  const kind = landingKind(landing, isDesktop)
  if (kind === 'computer') return <NewLanding />
  if (kind === 'phone') return <Suspense fallback={<div className="fixed inset-0 bg-cream" />}><PhoneLanding /></Suspense>
  return on && canMap ? <MapFallback><MapFirstHome /></MapFallback> : <LandingPage />
}
