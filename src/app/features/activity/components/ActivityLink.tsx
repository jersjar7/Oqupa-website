// F-03b — the way to Actividad on a phone: the bottom tabs have no room for
// it, so Mis propiedades carries this link. Only while the `activityList`
// switch is on (missing = off; production never shows it). Drawn like its
// neighbour "Ver analítica" (the text button), as a real link.
import { Link } from 'react-router-dom'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { ACTIVITY_SWITCH } from '../activitySwitch'

export default function ActivityLink() {
  const on = useCapabilitySwitch(ACTIVITY_SWITCH)
  if (!on) return null
  return (
    <Link
      to="/app/actividad"
      className="inline-flex h-12 items-center whitespace-nowrap rounded-full px-3 text-base text-secondary transition-colors hover:text-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
    >
      Ver actividad
    </Link>
  )
}
