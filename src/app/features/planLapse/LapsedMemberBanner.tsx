// NEG-32 (H6 w-lapse-member) — what an asesor sees when her inmobiliaria's Negocio plan ends: a yellow card, la asistente first
// (it stopped with the plan; the messages keep reaching her WhatsApp), then what stays the same and who administers the plan.
// Shown only to an asesor member, while the website sells Negocio (`negocioBilling`), and only when the server says «paused».
// She buys nothing here: the administradora renews.
import { useEffect, useState } from 'react'
import { CirclePause } from 'lucide-react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import { readTeamList } from '@/app/features/inmobiliaria/services/membershipService'
import { L } from './lapseWords'

export default function LapsedMemberBanner() {
  const billing = useCapabilitySwitchState('negocioBilling')
  const { ctx } = useAccountContext()
  const inmId = billing === true && ctx?.kind === 'member' && ctx.role === 'asesor' ? ctx.inmId : null
  const inmName = ctx?.kind === 'member' ? ctx.inmName : ''
  const [state, setState] = useState<{ inmId: string; admin: string | null } | null>(null)
  useEffect(() => {
    if (!inmId) return
    let live = true
    void readTeamList(inmId)
      .then((out) => {
        if (!live || !out.ok || out.plan !== 'paused') return
        const titular = out.members.find((m) => m.titular && m.role === 'admin') ?? out.members.find((m) => m.role === 'admin')
        setState({ inmId, admin: titular ? titular.name : null })
      })
      .catch(() => {})
    return () => { live = false }
  }, [inmId])
  if (!inmId || state?.inmId !== inmId) return null
  return (
    <section aria-labelledby="lapse-member-title" className="mb-5 flex items-start gap-3.5 rounded-[20px] bg-yellow-soft px-4 py-4 sm:px-5" data-testid="lapse-member">
      <CirclePause aria-hidden="true" className="mt-0.5 h-[26px] w-[26px] shrink-0 text-ink" strokeWidth={1.75} />
      <div className="min-w-0">
        <h2 id="lapse-member-title" className="font-sans text-base font-medium text-ink">{L.memberTitle(inmName)}</h2>
        <p className="mt-0.5 text-[15px] leading-[21px] text-ink">{L.memberLine(state.admin)}</p>
      </div>
    </section>
  )
}
