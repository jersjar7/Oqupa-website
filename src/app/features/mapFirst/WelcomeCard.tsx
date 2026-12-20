// w-welcome (computer) and m-w-welcome (phone): the one card over the live
// map on a first visit. Closing it, by the X or EMPEZAR A EXPLORAR, leaves the
// visitor on the map where it was.
import { Link } from 'react-router-dom'
import { Briefcase, ChevronRight, X } from 'lucide-react'
import Button from '@/app/components/ui/Button'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import { WELCOME_WORDS, closeWelcome, welcomeTitle } from './mapFirst'
import { useWelcomePlace } from './useWelcomePlace'

export default function WelcomeCard() {
  const desktop = useIsDesktop()
  const { ready, place } = useWelcomePlace()
  // Drawn once its place is known, so the title never changes under the reader.
  if (!ready) return null
  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="welcome-title"
      data-testid="welcome-card"
      data-consent-avoid
      // Phone: above the tab bar. Computer: over the map side, beside the list.
      className={`fixed z-[43] bg-white shadow-float ${desktop
        ? 'left-[calc(min(46%,660px)+32px)] top-[104px] w-[400px] rounded-3xl p-7'
        : 'inset-x-[10px] rounded-3xl px-5 pb-4 pt-5'}`}
      style={desktop ? undefined : { bottom: 'calc(var(--phone-tabbar, 0px) + env(safe-area-inset-bottom, 0px) + 10px)' }}
    >
      {desktop && <img src={logo} alt="Oqupa" className="mb-3 h-9 w-auto" />}
      <div className="flex items-start justify-between gap-3">
        <h2 id="welcome-title" className={`font-serif font-normal text-ink ${desktop ? 'text-[34px] leading-[40px]' : 'text-2xl leading-[30px]'}`}>
          {welcomeTitle(place)}
        </h2>
        <button type="button" onClick={closeWelcome} aria-label="Cerrar" className={`-mr-1 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted ${FOCUS_RING}`}>
          <X aria-hidden="true" className="h-[22px] w-[22px]" />
        </button>
      </div>
      <p className={`mt-1.5 text-ink-secondary ${desktop ? 'text-[17px] leading-[26px]' : 'text-[15px] leading-[21px]'}`}>
        {desktop ? WELCOME_WORDS.bodyComputer : WELCOME_WORDS.bodyPhone}
      </p>
      <Button variant="main" className="mt-4 w-full" onClick={closeWelcome}>{WELCOME_WORDS.start}</Button>
      <div className="mt-4 flex items-center gap-3 border-t border-border pt-3.5">
        <Briefcase aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-secondary" />
        <span className="grow text-[14.5px] leading-[19px] text-ink">{WELCOME_WORDS.pro}</span>
        <Link to={WELCOME_WORDS.proPath} onClick={closeWelcome} className={`flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded font-sans text-[14.5px] font-medium text-secondary ${FOCUS_RING}`}>
          {WELCOME_WORDS.proLink}
          <ChevronRight aria-hidden="true" className="h-[18px] w-[18px]" />
        </Link>
      </div>
    </div>
  )
}
