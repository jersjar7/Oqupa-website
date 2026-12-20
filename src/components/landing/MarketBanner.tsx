import { MapPin } from 'lucide-react'
import { useAnimateOnScroll } from '@/hooks/useAnimateOnScroll'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { marketBannerWords } from '@/lib/peruWords'

/** PE-10: where Oqupa began and, once the fence is down, where it works. */
export default function MarketBanner() {
  const { ref, isVisible } = useAnimateOnScroll()
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)

  return (
    <section className="bg-secondary/5 py-6 lg:py-10">
      <div
        ref={ref}
        className={`mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8 transition-all duration-700 ease-out ${
          isVisible
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-8'
        }`}
      >
        <MapPin className="mx-auto h-8 w-8 text-secondary" />

        <p className="mt-4 text-lg leading-relaxed text-text-secondary">
          {marketBannerWords(peruWide)}
        </p>
      </div>
    </section>
  )
}
