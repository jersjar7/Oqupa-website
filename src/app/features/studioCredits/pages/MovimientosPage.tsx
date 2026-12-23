// STU-L2 — «Movimientos de créditos» (concept w-ea-movimientos V27 computer, m-w-ea-movimientos V33 phone, Web PDF
// pp. 831 and 809): filter chips with their counts, the rows (icon, title, bucket pill, detail, signed credits) and, on a
// computer, «Disponibles ahora» with «Comprar créditos». No refund request anywhere (an exceptional claim goes by
// support and the Libro de Reclamaciones).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, CalendarX2, CreditCard, Hourglass, Sparkles, Undo2, WalletCards, type LucideIcon } from 'lucide-react'
import BackLink from '@/app/components/ui/BackLink'
import EmptyState, { PageSkeleton } from '@/app/components/ui/EmptyState'
import { FOCUS_RING } from '@/app/components/ui/states'
import { bucketOf, chipCounts, detailLine, filterRows, renewDate, signed, titleOf } from '../studioCreditsLib'
import { readMovements, type Balance, type Movement, type MovementKind } from '../studioCreditsService'
import { BUY, CHIPS, COMPRAR_PATH, MOVES, SALDO_PATH, type ChipKey } from '../studioCreditsWords'

const PAGE = 'mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const CARD = 'rounded-[20px] bg-white shadow-light'

const ICON: Record<MovementKind, { Icon: LucideIcon; warm: boolean }> = {
  generation: { Icon: Sparkles, warm: false },
  revision: { Icon: Sparkles, warm: false },
  released: { Icon: Undo2, warm: false },
  reserved: { Icon: Hourglass, warm: false },
  renewal: { Icon: CalendarClock, warm: true },
  expired: { Icon: CalendarX2, warm: false },
  purchase: { Icon: CreditCard, warm: true },
}

function Pill({ label, warm }: { label: string; warm: boolean }) {
  return <span className={`inline-flex shrink-0 rounded-md px-1.5 py-px font-sans text-[11px] font-medium leading-4 text-ink ${warm ? 'bg-yellow-soft' : 'bg-surface-muted'}`}>{label}</span>
}

function Row({ m }: { m: Movement }) {
  const { Icon, warm } = ICON[m.kind] ?? ICON.generation
  const bucket = bucketOf(m)
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <span aria-hidden="true" className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${warm ? 'bg-yellow-soft text-ink' : 'bg-green-soft text-green-d'}`}>
        <Icon className="h-[17px] w-[17px]" strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-sans text-sm font-medium leading-5 text-ink">{titleOf(m)}</span>
          {bucket && <Pill label={bucket} warm={m.bucket === 'purchased'} />}
        </span>
        <span className="block font-sans text-xs leading-[18px] text-ink-secondary">{detailLine(m)}</span>
      </span>
      <span className={`shrink-0 font-sans text-sm font-medium leading-5 ${m.credits > 0 ? 'text-secondary' : 'text-ink'}`}>{signed(m.credits)}</span>
    </li>
  )
}

function Available({ balance }: { balance: Balance }) {
  return (
    <aside aria-label={MOVES.available} className={`${CARD} hidden self-start p-5 lg:block`}>
      <p className="font-sans text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{MOVES.available}</p>
      <p className="mt-2 flex items-baseline gap-1.5"><span className="font-serif text-[34px] font-normal leading-10 text-ink">{balance.total}</span><span className="font-sans text-sm text-ink-secondary">{MOVES.credits}</span></p>
      <dl className="mt-3 space-y-2 font-sans text-xs text-ink-secondary">
        <div className="flex items-center gap-2"><dt><Pill label={MOVES.included} warm={false} /></dt><dd className="min-w-0 flex-1 leading-4">{balance.renewsAtMs !== null ? MOVES.renews(renewDate(balance.renewsAtMs)) : ''}</dd><dd className="font-medium text-ink">{balance.included}</dd></div>
        <div className="flex items-center gap-2"><dt><Pill label={MOVES.purchased} warm /></dt><dd className="flex-1" /><dd className="font-medium text-ink">{balance.purchased}</dd></div>
      </dl>
      <Link to={COMPRAR_PATH} className={`mt-4 inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-secondary px-4 font-sans text-sm font-bold uppercase tracking-[1px] text-white hover:bg-green-d ${FOCUS_RING}`}>
        <WalletCards aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
        {MOVES.buy}
      </Link>
    </aside>
  )
}

export default function MovimientosPage({ accountKey }: { accountKey: string }) {
  const [data, setData] = useState<{ rows: Movement[]; balance: Balance | null } | 'error' | null>(null)
  const [chip, setChip] = useState<ChipKey>('all')

  const load = useCallback(async () => {
    const out = await readMovements(accountKey)
    setData(out.ok ? { rows: out.rows, balance: out.balance } : 'error')
  }, [accountKey])
  useEffect(() => { void load() }, [load])

  const rows = data && data !== 'error' ? data.rows : null
  const counts = useMemo(() => chipCounts(rows ?? []), [rows])
  const shown = useMemo(() => filterRows(rows ?? [], chip), [rows, chip])

  const top = (
    <>
      <BackLink to={SALDO_PATH}>{BUY.back}</BackLink>
      <h1 className="mt-3 font-serif text-[28px] font-normal leading-9 text-ink">{MOVES.title}</h1>
      <p className="mt-1 font-sans text-sm leading-5 text-ink-secondary">{MOVES.line}</p>
    </>
  )
  if (data === null) return <div className={PAGE}>{top}<div className="mt-6"><PageSkeleton rows={4} /></div></div>
  if (data === 'error') {
    return (
      <div className={PAGE}>
        {top}
        <EmptyState icon="offline" tone="muted" title={MOVES.loadFailed} action={{ label: MOVES.retryLoad, variant: 'outline', onClick: () => { setData(null); void load() } }} className="py-16" />
      </div>
    )
  }

  return (
    <div className={PAGE}>
      {top}
      <div role="tablist" aria-label={MOVES.title} className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 py-1.5 sm:mx-0 sm:flex-wrap sm:px-0">
        {CHIPS.map((c) => {
          const on = c.key === chip
          return (
            <button
              key={c.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setChip(c.key)}
              className={`inline-flex h-11 shrink-0 sm:h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 font-sans text-xs font-medium ${FOCUS_RING} ${on ? 'bg-secondary text-white' : 'bg-white text-ink shadow-light hover:bg-green-soft'}`}
            >
              {c.label}<span className={on ? 'text-white/85' : 'text-ink-secondary'}>{counts[c.key]}</span>
            </button>
          )
        })}
      </div>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_310px]">
        <ul aria-label={MOVES.title} className={`${CARD} divide-y divide-border py-1`}>
          {shown.map((m) => <Row key={m.id} m={m} />)}
        </ul>
        {data.balance && <Available balance={data.balance} />}
      </div>
    </div>
  )
}
