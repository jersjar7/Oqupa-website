import { initials } from '../lib/asesorChoice'

/**
 * The asesor's round picture: his initials, Roboto Serif on brand green — the
 * app's OqupaMonogram (PUB-15 decided initials instead of photos).
 */
export default function AsesorMonogram({ name, size = 52, ring = false }: { name: string; size?: number; ring?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-secondary font-serif font-normal text-white ${ring ? 'ring-2 ring-green-soft' : ''}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
    >
      {initials(name)}
    </span>
  )
}
