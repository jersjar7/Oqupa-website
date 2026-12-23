// PAY-06 / DEC-4 — "· aprox. S/. 18.70", the soles line beside a US$ price on
// every price screen of the website (Planes, Destacar, …). Reads only the one
// stored daily rate (src/lib/fxRate.ts); with no rate it shows nothing rather
// than an invented number. Display only: Stripe charges the US$ price.
import { formatApproxSoles, useFxRate } from '@/lib/fxRate'

export function ApproxSoles({ usdCents, className = '', stackOnPhone = false }: { usdCents: number; className?: string; stackOnPhone?: boolean }) {
  const fx = useFxRate()
  const text = formatApproxSoles(usdCents, fx?.usdToPen)
  if (!text) return null
  // stackOnPhone (VAR-15, L59): on a phone the soles sit under the dollars, so the separating dot goes.
  if (stackOnPhone) return <span className={`font-sans text-[color:var(--color-text-secondary)] ${className}`.trim()}><span className="max-sm:hidden">· </span>{text}</span>
  return <span className={`font-sans text-[color:var(--color-text-secondary)] ${className}`.trim()}>· {text}</span>
}
