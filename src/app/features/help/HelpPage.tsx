// Ayuda in the signed-in website (ADR-046 #16). DISC-12: once the helpCentre
// switch is on, the one help centre is the public /ayuda — this route sends
// there; off (production), today's list of channels stays.
import { Navigate } from 'react-router-dom'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { Card } from '@/app/components/ui'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import HelpOptions from './HelpOptions'
import { HELP_CENTRE_SWITCH, HELP_PATH } from './helpModel'

export default function HelpPage() {
  useSetPageMeta({ title: 'Ayuda' })
  const helpCentreOn = useCapabilitySwitch(HELP_CENTRE_SWITCH)
  if (helpCentreOn) return <Navigate to={HELP_PATH} replace />
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <p className="mb-4 text-base text-text-secondary">¿Necesitas ayuda? Escríbenos o cuéntanos qué pasó.</p>
      <Card>
        <HelpOptions />
      </Card>
    </div>
  )
}
