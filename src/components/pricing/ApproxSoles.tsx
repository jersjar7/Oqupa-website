// PAY-06 / DEC-4 — "· aprox. S/. 18.70", the soles line beside a US$ price on
// every price screen of the website (Planes, Destacar, …). Reads only the one
// stored daily rate (src/lib/fxRate.ts); with no rate it shows nothing rather
// than an invented number. Display only: Stripe charges the US$ price.
import { formatApproxSoles, useFxRate } from '@/lib/fxRate'

export function ApproxSoles({ usdCents, className = '' }: { usdCents: number; className?: string }) {
  const fx = useFxRate()
  const text = formatApproxSoles(usdCents, fx?.usdToPen)
  if (!text) return null
  return <span className={`font-sans text-[color:var(--color-text-secondary)] ${className}`.trim()}>· {text}</span>
}
