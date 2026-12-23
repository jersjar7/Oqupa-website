// NEG-32 (H5 w-renew) — «Renueva tu plan»: where RENOVAR NEGOCIO lands once the plan ended. The same review and pay step as
// Activar Negocio, with as many places as people attend today (never fewer, spec 03 §2.2 — the server refuses fewer too), the
// total with IGV inside, what comes back as she left it, and «Hoy pagas …». The card on file is not shown: Stripe's own page asks
// for it. La asistente is added afterwards, from Plan. Nothing is charged here; Stripe's page does it.
import { useRef, useState } from 'react'
import { ArrowLeftRight, ChartColumn, CircleCheck, Folder, Inbox, Minus, Plus, Users } from 'lucide-react'
import { useToast } from '@/app/components/ui'
import { formatApproxSoles, useFxRate } from '@/lib/fxRate'
import { L } from '@/app/features/planLapse/lapseWords'
import type { CompanyLegal } from './companyLegal'
import NegocioFlowHeader from './NegocioFlowHeader'
import { openCheckoutPage, startNegocioCheckout } from './negocioCheckoutService'
import { BASE_CENTS, EXTRA_CENTS, MAX_SEATS, clampSeats, totalCents, usdText } from './price'
import { CARD, LABEL, PayArea, initialsOf } from './reviewParts'

const BACK_ICONS = [ChartColumn, Folder, Inbox, Users]

export default function RenewForm({ inmId, inmName, minSeats, legal, cameBack }: { inmId: string; inmName: string; minSeats: number; legal: CompanyLegal | null; cameBack: boolean }) {
  const toast = useToast()
  const fx = useFxRate()
  const [seats, setSeats] = useState(minSeats)
  const [opening, setOpening] = useState(false)
  const busy = useRef(false)
  const cents = totalCents(seats)
  const soles = formatApproxSoles(cents, fx?.usdToPen)
  const more = seats - 1

  const pay = async () => {
    if (busy.current) return
    busy.current = true
    setOpening(true)
    const out = await startNegocioCheckout({ inmId, seats })
    if (out.ok) { openCheckoutPage(out.url); return } // the page stays busy while Stripe's opens
    busy.current = false
    setOpening(false)
    toast.show({ kind: 'error', message: out.message })
  }

  const atMin = seats <= minSeats
  return (
    <>
      <NegocioFlowHeader single title="Renovar Oqupa Negocio" step="Revisar y pagar" closeTo="/app" />
      <main className="min-h-[calc(100vh-57px)] bg-cream px-4 pb-40 pt-8 sm:px-6 sm:pb-16 sm:pt-12" data-testid="renew">
        <div className="mx-auto grid max-w-[920px] gap-8 sm:grid-cols-[minmax(0,420px)_minmax(0,1fr)] sm:gap-12 lg:gap-16">
          <section aria-labelledby="renueva-title">
            <h1 id="renueva-title" className="font-serif text-[28px] font-normal leading-[34px] text-ink">{L.renewTitle}</h1>
            <p className="mt-0.5 font-sans text-[13px] text-ink-secondary">{L.renewSubtitle(inmName)}</p>

            <p id="lugares-label" className={`${LABEL} mt-6`}>{L.renewPlaces}</p>
            <div className="mt-1.5 flex h-11 w-[124px] items-center justify-between rounded-lg border border-separator bg-white">
              <button type="button" aria-label="Quitar un lugar" aria-disabled={atMin ? 'true' : undefined} onClick={() => setSeats((n) => clampSeats(Math.max(minSeats, n - 1)))}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink aria-disabled:cursor-not-allowed aria-disabled:text-ink-tertiary/50 enabled:hover:bg-surface-muted">
                <Minus aria-hidden="true" className="h-4 w-4" />
              </button>
              <output aria-labelledby="lugares-label" aria-label="Lugares" className="font-sans text-sm font-medium text-ink">{seats}</output>
              <button type="button" aria-label="Agregar un lugar" aria-disabled={seats >= MAX_SEATS ? 'true' : undefined} onClick={() => setSeats((n) => clampSeats(n + 1))}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink aria-disabled:cursor-not-allowed aria-disabled:text-ink-tertiary/50 enabled:hover:bg-surface-muted">
                <Plus aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 font-sans text-[13px] text-ink-secondary">{L.renewAttending(minSeats)}</p>

            <div className="mt-5 rounded-2xl bg-green-soft p-4" data-testid="renew-back">
              <p className="font-sans text-sm font-medium text-ink">{L.renewBackTitle}</p>
              <ul className="mt-3 space-y-2.5">
                {L.renewBack.map((line, i) => {
                  const Icon = BACK_ICONS[i] ?? ArrowLeftRight
                  return (
                    <li key={line} className="flex items-start gap-2.5 font-sans text-[13px] leading-5 text-ink">
                      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-green-d" strokeWidth={1.8} />
                      <span>{line}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
            <p className="mt-2 font-sans text-xs text-ink-secondary">{L.renewAssistant}</p>
            {cameBack && !opening && <p className="mt-4 font-sans text-[15px] leading-5 text-ink">Volviste sin pagar. No te cobramos nada.</p>}

            <div className="mt-6 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:mt-0 max-sm:border-t max-sm:border-border max-sm:bg-white max-sm:px-4 max-sm:pb-4 max-sm:pt-3">
              <PayArea opening={opening} onPay={pay} />
            </div>
          </section>

          <aside aria-label="Tu plan" className="sm:pt-[72px]">
            <div className={`${CARD} sm:max-w-[320px]`} data-testid="price-card">
              <div className="flex items-center gap-3 border-b border-border pb-4 max-sm:hidden">
                <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-secondary font-serif text-sm text-white">{initialsOf(inmName)}</span>
                <div className="min-w-0">
                  <p className="font-sans text-sm font-medium text-ink">Oqupa Negocio</p>
                  <p className="font-sans text-xs text-ink-secondary">{seats} {seats === 1 ? 'lugar' : 'lugares'}</p>
                </div>
              </div>
              <dl className="mt-4 space-y-1.5 font-sans text-xs text-ink-secondary">
                <div className="flex justify-between"><dt>Negocio, 1 asesor</dt><dd className="font-medium text-ink">{usdText(BASE_CENTS)}</dd></div>
                {more > 0 && <div className="flex justify-between"><dt>{`${more} ${more === 1 ? 'asesor más' : 'asesores más'} x ${usdText(EXTRA_CENTS)}`}</dt><dd className="font-medium text-ink">{usdText(more * EXTRA_CENTS)}</dd></div>}
              </dl>
              <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
                <span className="font-sans text-sm font-medium text-ink">Al mes</span>
                <span className="font-serif text-[26px] font-normal leading-8 text-ink">{usdText(cents)}</span>
              </div>
              {soles && <p className="mt-0.5 text-right font-sans text-xs text-ink-secondary">{soles} al mes</p>}
              <p className="mt-3 flex items-center gap-1.5 font-sans text-xs text-green-d">
                <CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                <span>{legal?.ruc ? 'IGV incluido · El RUC va en tu recibo' : 'IGV incluido'}</span>
              </p>
              <p className="mt-2 font-sans text-xs text-ink-secondary">{L.renewToday(usdText(cents))}</p>
            </div>
          </aside>
        </div>
      </main>
    </>
  )
}
