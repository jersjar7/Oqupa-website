// NEG-44b — the strip that offers «Verificar la inmobiliaria» to the titular (concept Z53 on Resumen, Z54 on
// «Tu página y QR»). Shown only while the server switch `identityCheck` is on, she is the titular, and the page
// is not «Verificada» yet. Decides only what is SHOWN: the server checks everything again on the check itself.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ScanFace } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { readTeam } from '@/app/features/inmobiliaria/services/membershipService'
import { OFFER_WORDS, VERIFY_PATH } from './identityWords'

export default function VerifyBanner({ inmId }: { inmId: string }) {
  const on = useCapabilitySwitch('identityCheck')
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!on) { setShow(false); return }
    let live = true
    ;(async () => {
      try {
        const team = await readTeam(inmId)
        if (!team.ok || !team.team.me.titular) { if (live) setShow(false); return }
        // Loaded only now, while the switch is on: pages that never show the strip do not pull Firebase in.
        const { publicPagesService } = await import('@/app/features/companyPages/services/publicPagesService')
        const company = await publicPagesService.getCompany(inmId).catch(() => null)
        if (live) setShow(company?.rucVerified !== true)
      } catch {
        if (live) setShow(false)
      }
    })()
    return () => { live = false }
  }, [on, inmId])
  if (!show) return null
  return (
    <section data-testid="verify-banner" aria-label={OFFER_WORDS.bannerTitle} className="flex flex-col gap-3 rounded-[20px] bg-green-soft px-5 py-4 sm:flex-row sm:items-center sm:gap-4">
      <ScanFace aria-hidden="true" className="h-[26px] w-[26px] shrink-0 text-green-d" strokeWidth={1.9} />
      <div className="min-w-0 grow">
        <p className="font-sans text-[16.5px] font-medium text-ink">{OFFER_WORDS.bannerTitle}</p>
        <p className="mt-0.5 font-sans text-sm text-ink">{OFFER_WORDS.bannerNote}</p>
      </div>
      <Link to={VERIFY_PATH} className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-secondary px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d ${FOCUS_RING}`}>
        {OFFER_WORDS.go}
      </Link>
    </section>
  )
}
