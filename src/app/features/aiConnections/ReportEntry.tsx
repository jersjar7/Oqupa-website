import { useState } from 'react'
import { useAccountContext } from '@/app/features/account/accountContext'
import ReportProblemSheet from './ReportProblemSheet'
import { factsOf } from './aiConnectionsModel'
import { REPORT } from './aiConnectionsWords'
import { BTN_OUTLINE } from './ConnectionsParts'
import { useConnections } from './useConnections'

/** REPORTAR UN PROBLEMA at the foot of Privacidad y ayuda (w-ia-report opens from there). */
export default function ReportEntry({ uid }: { uid: string }) {
  const [open, setOpen] = useState(false)
  const { ctx } = useAccountContext()
  const { state } = useConnections(uid)
  return (
    <div className="pb-3 pt-1">
      <button type="button" className={`${BTN_OUTLINE} !min-h-11 !px-5`} onClick={() => setOpen(true)}>{REPORT.open}</button>
      <ReportProblemSheet open={open} onClose={() => setOpen(false)} rows={state.kind === 'ready' ? state.rows : []} facts={factsOf(ctx)} />
    </div>
  )
}
