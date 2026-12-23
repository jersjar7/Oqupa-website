// NEG-34 (w-leads, w-leadsent, w-leads-none, w-leadsout-free): the list of owners
// asking for an asesor on the left, the offer for the chosen one on the right
// (a phone shows the list; a card opens its own page). Used while `claimsByPlan`
// is on; the allowance is in the page header, not here.
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarClock, Inbox } from 'lucide-react'
import type { ListingWithProperty } from '@/types/explore'
import { useClaimLead } from '@/hooks/useRealtorLeads'
import { useAuthStore } from '@/stores/authStore'
import { nextMonthDay, type Allowance } from '../lib/leadsAllowance'
import OfferLeadCard from './OfferLeadCard'
import OfferPanel, { OfferSent } from './OfferPanel'

const WIDE = '(min-width: 1024px)'
const isWide = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WIDE).matches

function Empty({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-border bg-white px-6 py-12 text-center">
      <span className="mx-auto flex h-[72px] w-[72px] items-center justify-center rounded-full bg-green-soft" aria-hidden="true">{icon}</span>
      <p className="mt-4 font-serif text-[22px] text-text-primary">{title}</p>
      <p className="mx-auto mt-2 max-w-lg text-sm text-text-secondary">{text}</p>
    </div>
  )
}

export default function OffersBoard({
  items, allowance, waitingFor,
}: {
  items: ListingWithProperty[]
  allowance: Allowance
  /** Her pending offer, for «Ya ofreciste ayuda este mes». */
  waitingFor?: string
}) {
  const user = useAuthStore((s) => s.user)
  const navigate = useNavigate()
  const claim = useClaimLead()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sent, setSent] = useState<ListingWithProperty | null>(null)

  // The list the person sees: the one just offered stays (as «Esperando») until she moves on.
  const rows = useMemo(
    () => (sent && !items.some((i) => i.listing.id === sent.listing.id) ? [sent, ...items] : items),
    [items, sent],
  )
  const current = sent ?? rows.find((r) => r.listing.id === selectedId) ?? rows[0]

  if (rows.length === 0) {
    // A free asesor who used her one: say when it comes back (w-leadsout-free).
    if (allowance.scope === 'asesor' && allowance.atLimit) {
      return (
        <Empty
          icon={<CalendarClock className="h-9 w-9 text-secondary" />}
          title="Ya ofreciste ayuda este mes"
          text={`Desde el ${nextMonthDay(allowance.month)} puedes ofrecer ayuda a otro dueño. Si el dueño no responde en 7 días, recuperas tu oportunidad.${waitingFor ? ` ${waitingFor}` : ''}`}
        />
      )
    }
    return (
      <Empty
        icon={<Inbox className="h-9 w-9 text-secondary" />}
        title="Aún no hay dueños pidiendo ayuda"
        text="Te avisamos cuando un dueño de tus distritos pida un asesor."
      />
    )
  }

  function offer(entry: ListingWithProperty) {
    if (!user) return
    claim.mutate({
      listingId: entry.listing.id, realtorId: user.id, listingOwnerId: entry.listing.ownerId,
      realtorName: user.name ?? '', realtorPhone: user.contactInfo?.whatsappPhoneNumber ?? '',
      realtorBusinessName: user.realtorBusinessName ?? '',
    }, { onSuccess: () => setSent(entry) })
  }

  function select(entry: ListingWithProperty) {
    if (isWide()) { setSent(null); setSelectedId(entry.listing.id) }
    else navigate(`/app/leads/${entry.listing.id}`)
  }

  function next() {
    const after = rows.find((r) => r.listing.id !== sent?.listing.id)
    setSent(null)
    setSelectedId(after ? after.listing.id : null)
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3" data-testid="offer-list">
        {rows.map((r) => (
          <OfferLeadCard
            key={r.listing.id}
            listing={r.listing}
            property={r.property}
            selected={isWide() && r.listing.id === current?.listing.id}
            sent={sent?.listing.id === r.listing.id}
            onSelect={() => select(r)}
          />
        ))}
      </div>
      <div className="hidden lg:sticky lg:top-4 lg:block">
        {current && (sent
          ? <OfferSent onNext={next} hasNext={rows.length > 1} />
          : <OfferPanel
              key={current.listing.id}
              listing={current.listing}
              property={current.property}
              allowance={allowance}
              pending={claim.isPending}
              onOffer={() => offer(current)}
            />)}
      </div>
    </div>
  )
}
