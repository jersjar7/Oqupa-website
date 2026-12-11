import { Check, CircleCheck, Lock } from 'lucide-react'
import Button from './Button'
import Checkbox from './Checkbox'
import TextField from './TextField'

/**
 * Paying on the web (UI-03b, board b-w-payment) — the visual review block
 * only: the price card, "Compro para mi empresa", Continuar al pago and the
 * way back from Stripe. Nothing here calls Stripe.
 *
 * ADR-072/077: one US$ price with its approximate soles beside it, at one
 * example rate on every screen (display only — the card is charged in US$).
 * Every price is the total with IGV included; Stripe adds nothing at checkout.
 */

/** The one example rate for the soles shown beside a US$ price (ADR-072 #4). */
export const SOLES_PER_USD = 3.75

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** "US$ 4.99" */
export const formatUsd = (usd: number) => `US$ ${money(usd)}`

/** "aprox. S/ 18.70" — rounded to 10 céntimos, as the boards do. */
export const approxSoles = (usd: number) => `aprox. S/ ${money(Math.round(usd * SOLES_PER_USD * 10) / 10)}`

/** "US$ 4.99 · aprox. S/ 18.70" */
export const usdWithSoles = (usd: number) => `${formatUsd(usd)} · ${approxSoles(usd)}`

// ---------------------------------------------------------------- price card

interface PriceCardProps {
  usd: number
  /** "al mes" for a plan; nothing for a one-off (Destacar). */
  period?: string
  /** Green line under the soles, e.g. "IGV incluido". Never "sin IGV": every price includes it (ADR-077). */
  note?: string
  /** What is paid today when it differs (a plan starting mid-month). */
  today?: number
  className?: string
}

/** What the price card says: the US$ total, its soles, and one line about IGV or today's amount. */
export function PriceCard({ usd, period, note, today, className = '' }: PriceCardProps) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <p className="flex items-baseline gap-1.5">
        <span className="font-serif text-[26px] font-normal leading-8 text-ink">{formatUsd(usd)}</span>
        {period && <span className="font-sans text-[15px] leading-5 text-ink-secondary">{period}</span>}
      </p>
      <span className="text-[15px] leading-5 text-ink-secondary">{approxSoles(usd)}</span>
      {today !== undefined && (
        <>
          <span className="text-[15px] leading-5 text-ink">Hoy pagas {formatUsd(today)}</span>
          <span className="text-[15px] leading-5 text-ink-secondary">{approxSoles(today)}</span>
        </>
      )}
      {note && <span className="text-[15px] leading-5 text-green-d">{note}</span>}
    </div>
  )
}

// ---------------------------------------------------------------- company

export type RucStatus = 'idle' | 'checking' | 'found' | 'not-found'

interface CompanyPurchaseProps {
  usd: number
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  ruc: string
  /** Digits only, at most 11. */
  onRucChange: (ruc: string) => void
  rucStatus: RucStatus
  /** The registered name, once the RUC is found. */
  companyName?: string
  className?: string
}

/**
 * "Compro para mi empresa": unticked, the price with "IGV incluido."; ticked,
 * the RUC field — found shows the company, the same total with "IGV
 * incluido." (ADR-077: companies pay the same IGV-included price) and that
 * the receipt counts for crédito fiscal; not found turns the field red.
 */
export function CompanyPurchase({
  usd, checked, onCheckedChange, ruc, onRucChange, rucStatus, companyName, className = '',
}: CompanyPurchaseProps) {
  return (
    <div className={`flex w-full max-w-[330px] flex-col gap-2 ${className}`}>
      <Checkbox label="Compro para mi empresa" checked={checked} onChange={onCheckedChange} />
      {!checked ? (
        <p className="text-[15px] leading-5 text-ink-secondary">
          {usdWithSoles(usd)}
          <br />
          IGV incluido.
        </p>
      ) : (
        <>
          <TextField
            label="RUC"
            inputMode="numeric"
            autoComplete="off"
            value={ruc}
            onChange={(e) => onRucChange(e.target.value.replace(/\D/g, '').slice(0, 11))}
            error={rucStatus === 'not-found' ? 'No encontramos ese RUC.' : null}
            suffix={rucStatus === 'found' ? <CircleCheck data-testid="ruc-found" aria-label="RUC encontrado" className="h-[18px] w-[18px] text-secondary" strokeWidth={2} /> : undefined}
          />
          {rucStatus === 'found' && (
            <>
              {companyName && <p className="text-[15px] leading-5 text-ink">{companyName}</p>}
              <p className="text-[15px] leading-5 text-ink-secondary">
                {usdWithSoles(usd)}
                <br />
                IGV incluido.
              </p>
              <p className="text-[15px] leading-5 text-green-d">Tu comprobante sirve para tu crédito fiscal.</p>
            </>
          )}
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- pay button

interface PayButtonProps {
  onClick: () => void
  /** Muted, with this line under it. */
  disabledReason?: string
  /** After the click, while Stripe's page opens: busy, further clicks ignored. */
  opening?: boolean
  /** /components page only. */
  demo?: 'hover' | 'focus' | 'pressed'
  className?: string
}

/** Continuar al pago: lock icon; disabled says why; opening keeps its width and ignores clicks. */
export function PayButton({ onClick, disabledReason, opening = false, demo, className = '' }: PayButtonProps) {
  return (
    <span className={`flex w-full max-w-[300px] flex-col items-center ${className}`}>
      <Button
        variant="main"
        className="w-full"
        disabled={!!disabledReason}
        reason={disabledReason}
        isLoading={opening}
        demo={demo}
        onClick={onClick}
      >
        {!opening && <Lock data-lock="" aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />}
        Continuar al pago
      </Button>
      {opening && <span role="status" className="mt-2 text-[15px] leading-5 text-ink-secondary">Abriendo el pago seguro…</span>}
    </span>
  )
}

// ---------------------------------------------------------------- the way back

/**
 * Back from Stripe. Paid: a green check and the title. Cancelled: a quiet line,
 * no error, and the button again. (A declined card never comes back here — it
 * stays on Stripe's page, in Stripe's words.)
 */
export function PaymentResult({ status, title = 'Pago listo', onRetry, className = '' }: {
  status: 'paid' | 'cancelled'
  title?: string
  onRetry?: () => void
  className?: string
}) {
  if (status === 'paid') {
    return (
      <div role="status" className={`flex flex-col items-center gap-1.5 text-center ${className}`}>
        <span aria-hidden="true" className="inline-flex size-11 items-center justify-center rounded-full bg-secondary text-white">
          <Check className="h-6 w-6" strokeWidth={2.6} />
        </span>
        <p className="font-serif text-[20px] font-normal leading-[26px] text-ink">{title}</p>
      </div>
    )
  }
  return (
    <div className={`flex flex-col items-center gap-2 text-center ${className}`}>
      <p className="text-[15px] leading-5 text-ink-secondary">Volviste sin pagar. No te cobramos nada.</p>
      <Button variant="main" size="sm" onClick={onRetry}>
        <Lock aria-hidden="true" className="h-4 w-4" strokeWidth={2.2} />
        Continuar al pago
      </Button>
    </div>
  )
}
