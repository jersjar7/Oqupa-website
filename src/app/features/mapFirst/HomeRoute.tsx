// `/`: the landing page while `mapFirstHome` is off; on, the live map with the
// welcome card (ADR-099 #1). Nothing is drawn until the switch has been read,
// so a visitor never sees the landing page flash before the map.
import { useEffect } from 'react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import LandingPage from '@/pages/LandingPage'
import ExplorePage from '@/pages/ExplorePage'
import WelcomeCard from './WelcomeCard'
import { MAP_FIRST_SWITCH, hideWelcome, openWelcomeIfFirstVisit, useWelcomeShowing } from './mapFirst'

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

export default function HomeRoute() {
  const on = useCapabilitySwitchState(MAP_FIRST_SWITCH)
  if (on === 'loading') return <div className="fixed inset-0 bg-cream" />
  return on ? <MapFirstHome /> : <LandingPage />
}
