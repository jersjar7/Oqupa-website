import { Link } from 'react-router-dom'
import { useAnimateOnScroll } from '@/hooks/useAnimateOnScroll'
import { setReturnUrl } from '@/lib/utils'
import heroCover from '@/assets/images/hero-cover.webp'
import heroCoverMobile from '@/assets/images/hero-cover-mobile.webp'
import { usePublishDoor } from '@/app/features/publicar/publishDoor'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { heroTitleLines } from '@/lib/peruWords'

interface HeroSectionProps {
  heroRef: React.RefObject<HTMLElement | null>
}

export default function HeroSection({ heroRef }: HeroSectionProps) {
  const { ref, isVisible } = useAnimateOnScroll()
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)

  // Anonymous visitors hitting "Publicar" land at /app/login (AuthGuard
  // redirect). We stash the intended destination so they bounce to the
  // listing wizard right after registering / signing in.
  // GAP-03: the publishing gate for a visitor, «Tienes un borrador» for a draft.
  const door = usePublishDoor()
  const stashPublishReturn = (e: { preventDefault: () => void }) => { if (!door(e)) setReturnUrl('/app/listings/new') }

  return (
    <section ref={heroRef} className="relative overflow-hidden">
      {/* Full-bleed hero image with text overlay */}
      <div className="relative pt-20">
        <img
          src={heroCoverMobile}
          alt="Una familia frente a su casa"
          className="w-full lg:hidden"
          loading="eager"
        />
        <img
          src={heroCover}
          alt="Una familia frente a su casa"
          className="hidden w-full lg:block"
          loading="eager"
        />

        {/* Dark gradient overlay */}
        <div className="absolute inset-0 top-20 bg-gradient-to-r from-black/60 via-black/40 to-transparent" />

        {/* Content overlay — headline only on mobile, headline + CTAs on desktop */}
        <div
          ref={ref}
          className={`absolute inset-0 top-20 flex items-center transition-all duration-700 ease-out ${
            isVisible
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-8'
          }`}
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <h1 className="font-serif font-normal leading-tight text-white drop-shadow-lg text-[28px] sm:text-[36px] md:text-[44px] lg:text-[clamp(36px,3.5vw,64px)]">
              {heroTitleLines(peruWide).map((line, i) => (
                <span key={line}>{i > 0 && <br />}{line}</span>
              ))}
            </h1>

            {/* CTAs — hidden on mobile/tablet, shown on lg+ */}
            <div className="mt-8 hidden gap-6 lg:flex">
              <Link
                to="/app/listings/new"
                onClick={stashPublishReturn}
                className="inline-flex items-center justify-center rounded-xl bg-primary px-[clamp(32px,2.5vw,48px)] py-[clamp(12px,1vw,16px)] text-[clamp(14px,1.2vw,20px)] font-bold uppercase tracking-wider text-white shadow-medium transition-all duration-200 hover:bg-primary-hover hover:shadow-large hover:-translate-y-0.5"
              >
                Publicar
              </Link>
              <Link
                to="/explorar"
                className="inline-flex items-center justify-center rounded-xl border-2 border-white px-[clamp(32px,2.5vw,48px)] py-[clamp(12px,1vw,16px)] text-[clamp(14px,1.2vw,20px)] font-bold uppercase tracking-wider text-white shadow-medium transition-all duration-200 hover:bg-white hover:text-secondary hover:shadow-large hover:-translate-y-0.5"
              >
                Explorar
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* CTAs — mobile + tablet, below the image */}
      <div className="flex flex-col items-center gap-3 bg-cream px-4 py-10 sm:flex-row sm:justify-center sm:gap-4 lg:hidden">
        <Link
          to="/app/listings/new"
          onClick={stashPublishReturn}
          className="inline-flex w-full items-center justify-center rounded-xl bg-primary px-8 py-3.5 text-base font-bold uppercase tracking-wider text-white shadow-medium transition-all duration-200 hover:bg-primary-hover sm:w-auto"
        >
          Publicar
        </Link>
        <Link
          to="/explorar"
          className="inline-flex w-full items-center justify-center rounded-xl border-2 border-secondary px-8 py-3.5 text-base font-bold uppercase tracking-wider text-secondary shadow-medium transition-all duration-200 hover:bg-secondary hover:text-white sm:w-auto"
        >
          Explorar
        </Link>
      </div>
    </section>
  )
}
