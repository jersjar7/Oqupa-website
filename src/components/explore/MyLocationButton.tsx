// My Location on the explore map (ADR-046 #4), the app's rule (ADR-040):
// inside the Piura region the map goes to the person; outside it, or with
// location off or refused, to the default Piura view. Never an error.
import { useState } from 'react'
import { LocateFixed } from 'lucide-react'
import { currentPosition, myLocationTarget, type CameraTarget, type LatLng } from '@/lib/map/myLocation'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { publishBorder } from '@/lib/map/departamentoBorder'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'

/** PE-01 (L10): with the fence down, anywhere inside Peru's border. */
async function peruArea(): Promise<((p: LatLng) => boolean) | undefined> {
  try {
    const border = await publishBorder(true)
    return (p) => border.contains(p.lat, p.lng)
  } catch {
    return undefined // the border could not be read: the Piura region, as before
  }
}

export default function MyLocationButton({
  onTarget,
  locate = () => currentPosition(),
  className,
}: {
  onTarget: (target: CameraTarget) => void
  locate?: () => Promise<LatLng | null>
  /** DISC-02: the redesigned page places it in its own controls column. */
  className?: string
}) {
  const [busy, setBusy] = useState(false)
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  return (
    <button
      type="button"
      aria-label="Mi ubicación"
      aria-busy={busy}
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          const [position, area] = await Promise.all([locate(), peruWide ? peruArea() : Promise.resolve(undefined)])
          onTarget(myLocationTarget(position, area))
        } finally {
          setBusy(false)
        }
      }}
      className={className ?? 'absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white text-text-primary shadow-medium hover:bg-background-secondary disabled:opacity-60 md:right-[10px] md:top-[84px] md:h-[29px] md:w-[29px] md:rounded-md'}
    >
      <LocateFixed className={`h-5 w-5 ${className ? 'text-secondary' : 'md:h-4 md:w-4'} ${busy ? 'animate-pulse' : ''}`} aria-hidden="true" />
    </button>
  )
}
