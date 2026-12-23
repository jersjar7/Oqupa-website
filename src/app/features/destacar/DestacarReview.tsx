// PUB-25 — Destacar, our review before paying (concept E13 / E14 on the computer, L59 / L60 on the phone; Web PDF pp. 299-300, 567).
// Two columns in a window on the computer, one page on the phone: what Destacar does, the price — US$ 4.99 is the
// TOTAL with IGV inside (ADR-077), nothing added by Stripe and no tax line — with PAY-06's «aprox. S/. …», and
// «Compro para mi empresa»: the RUC is checked against SUNAT's padrón before Stripe, the same price. CONTINUAR AL PAGO
// asks the server (createDestacarCheckoutSession) and opens Stripe's own page; the boost itself starts from Stripe's event.
// No line promises results (that is in the terms). Only mounted when the server switch `destacarCheckout` is on.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, CalendarDays, CircleCheck, List, Lock, MapPin, Star, X } from 'lucide-react'
import Button from '@/app/components/ui/Button'
import Checkbox from '@/app/components/ui/Checkbox'
import ErrorLine from '@/app/components/ui/ErrorLine'
import TextField from '@/app/components/ui/TextField'
import { ApproxSoles } from '@/components/pricing/ApproxSoles'
import { useListingDetails } from '@/hooks/useListings'
import { lookupRuc, warmRucLookup, type RucLookup } from '@/app/features/inmobiliaria/services/inmobiliariaService'
import { checkRuc, onlyDigits } from '@/app/features/inmobiliaria/lib/ruc'
import { openDestacarPage, rememberPendingDestacar, startDestacarCheckout, DESTACAR_MESSAGES } from './destacarService'
import { reviewTitle, subtitleOf } from './destacarWords'

/** US$ 4.99, in cents: the one price (stored Price destacar_30d). Display only; Stripe charges its own Price. */
export const DESTACAR_USD_CENTS = 499

type Ruc =
  | { s: 'idle' }
  | { s: 'invalid' }
  | { s: 'checking' }
  | { s: 'found'; ruc: string; name: string }
  | { s: 'problem'; line: string }

const BENEFITS: { icon: typeof MapPin; text: string }[] = [
  { icon: MapPin, text: 'El pin de tu casa se ve dorado, con una estrella' },
  { icon: List, text: 'Aparece con la etiqueta DESTACADO en las listas' },
  { icon: CalendarDays, text: 'Dura 30 días. No se renueva solo' },
]

export default function DestacarReview({ listingId, onClose }: { listingId: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { data } = useListingDetails(listingId) as { data?: { listing: { price: { amount: number; currency: 'PEN' | 'USD' } }; property: { propertyType?: string; operationType: string; rentalDurationType?: never; location?: { distrito?: string } } } | null }
  const [company, setCompany] = useState(false)
  const [rucText, setRucText] = useState('')
  const [ruc, setRuc] = useState<Ruc>({ s: 'idle' })
  const [opening, setOpening] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const busy = useRef(false)
  const asked = useRef('')

  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) d.showModal()
    return () => { if (d?.open) d.close() }
  }, [])
  useEffect(() => {
    const d = dialogRef.current
    if (!d) return
    const cancel = (e: Event) => { e.preventDefault(); onClose() }
    d.addEventListener('cancel', cancel)
    return () => d.removeEventListener('cancel', cancel)
  }, [onClose])
  useEffect(() => { if (company) void warmRucLookup() }, [company])

  // The RUC is asked of SUNAT once per distinct number that passes the check digit.
  useEffect(() => {
    if (!company || rucText.length < 11) { setRuc({ s: 'idle' }); return }
    if (checkRuc(rucText) !== 'ok') { setRuc({ s: 'invalid' }); return }
    if (asked.current === rucText) return
    asked.current = rucText
    setRuc({ s: 'checking' })
    let live = true
    void lookupRuc(rucText).then((a: RucLookup) => {
      if (!live) return
      if (a.state === 'found') setRuc(a.active ? { s: 'found', ruc: rucText, name: a.legalName } : { s: 'problem', line: DESTACAR_MESSAGES.rucNotActive! })
      else if (a.state === 'not_found') setRuc({ s: 'problem', line: DESTACAR_MESSAGES.rucNotFound! })
      else if (a.state === 'invalid') setRuc({ s: 'invalid' })
      else setRuc({ s: 'problem', line: DESTACAR_MESSAGES.rucUnavailable! })
    })
    return () => { live = false; asked.current = '' }
  }, [company, rucText])

  const ready = !company || ruc.s === 'found'
  const prop = data?.property
  const title = reviewTitle(prop?.propertyType)
  const subtitle = data && prop ? subtitleOf({
    propertyType: prop.propertyType, distrito: prop.location?.distrito, price: data.listing.price.amount, currency: data.listing.price.currency, operationType: prop.operationType,
    rentalDurationType: prop.rentalDurationType,
  }) : ''

  const pay = async () => {
    if (busy.current || !ready) return
    busy.current = true
    setOpening(true)
    setRefusal(null)
    const buyerRuc = company && ruc.s === 'found' ? ruc.ruc : undefined
    rememberPendingDestacar(listingId)
    const out = await startDestacarCheckout({ listingId, buyerRuc })
    if (out.ok) { openDestacarPage(out.url); return } // the page stays busy while Stripe's opens
    busy.current = false
    setOpening(false)
    setRefusal(out.message)
  }

  const rucError = ruc.s === 'invalid' ? DESTACAR_MESSAGES.rucInvalid! : ruc.s === 'problem' ? ruc.line : null

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      data-testid="destacar-review"
      onClick={(e) => { if (e.target === dialogRef.current) onClose() }}
      className="m-0 w-full max-w-none outline-none overflow-y-auto border-none bg-white p-0 text-ink backdrop:bg-black/50 backdrop:backdrop-blur-sm max-sm:h-dvh max-sm:max-h-none sm:m-auto sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)] sm:max-w-[760px] sm:rounded-[22px] sm:shadow-large"
    >
      {/* The phone's page header (L59): × and «Destacar». */}
      <div className="sticky top-0 z-10 flex h-14 items-center border-b border-border bg-white px-2 sm:hidden">
        <button type="button" aria-label="Cerrar" onClick={onClose} className="flex size-11 items-center justify-center rounded-full text-ink hover:bg-surface-muted">
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
        <p className="flex-1 pr-11 text-center font-sans text-[15px] font-medium text-ink">Destacar</p>
      </div>
      {/* On the computer the window has no ×, as drawn; Esc and the backdrop close it, and the keyboard can reach this. */}
      <button type="button" aria-label="Cerrar" onClick={onClose} className="max-sm:hidden sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:right-3 focus-visible:top-3 focus-visible:flex focus-visible:size-10 focus-visible:items-center focus-visible:justify-center focus-visible:rounded-full focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-secondary">
        <X aria-hidden="true" className="h-5 w-5" />
      </button>

      <div className="sm:grid sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section className="px-5 pb-2 pt-5 sm:bg-cream sm:p-8">
          <div className="flex items-center gap-3 sm:block">
            <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-[11px] bg-boost text-ink sm:size-14 sm:rounded-[14px]">
              <Star className="h-5 w-5 fill-current sm:h-6 sm:w-6" />
            </span>
            <div className="min-w-0">
              <h1 className="font-serif text-[22px] font-normal leading-7 text-ink sm:mt-5 sm:text-[24px] sm:leading-8">{title}</h1>
              {subtitle && <p className="font-sans text-[13px] leading-5 text-ink-secondary">{subtitle}</p>}
            </div>
          </div>
          <ul className="mt-4 flex flex-col gap-3.5 sm:mt-6">
            {BENEFITS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 font-sans text-[13.5px] leading-[19px] text-ink">
                <Icon aria-hidden="true" className="mt-px h-[18px] w-[18px] shrink-0 text-secondary" strokeWidth={1.6} />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col px-5 pb-5 pt-4 sm:justify-center sm:px-8 sm:py-9">
          <div className="max-sm:border-t max-sm:border-border max-sm:pt-4">
            <div className="flex items-baseline justify-between gap-x-2 max-sm:items-start sm:flex-nowrap">
              <p className="whitespace-nowrap font-sans text-[13px] font-medium text-ink max-sm:pt-2">30 días · un solo pago</p>
              <p className="flex items-baseline justify-end gap-x-1.5 max-sm:flex-col max-sm:items-end sm:flex-nowrap sm:whitespace-nowrap">
                <span className="font-serif text-[22px] font-normal leading-7 text-ink">US$ 4.99</span>
                <ApproxSoles usdCents={DESTACAR_USD_CENTS} className="text-xs" stackOnPhone />
              </p>
            </div>
            <p className="mt-0.5 text-right font-sans text-xs text-ink-secondary">{company ? 'IGV incluido. El RUC va en tu recibo' : 'IGV incluido.'}</p>
          </div>

          <div className="mt-4 rounded-xl border border-border bg-white p-3.5">
            <div className="flex items-center gap-2.5 [&_button>span:last-child]:whitespace-nowrap [&_button>span:last-child]:text-sm [&_button>span:last-child]:font-medium">
              <Checkbox label="Compro para mi empresa" checked={company} onChange={(v) => { setCompany(v); setRefusal(null) }} />
              {!company && <span className="whitespace-nowrap font-sans text-xs text-ink-secondary">· con RUC</span>}
            </div>
            {company && (
              <div className="mt-3">
                <TextField
                  label="RUC"
                  labelHidden
                  inputMode="numeric"
                  autoComplete="off"
                  value={rucText}
                  onChange={(e) => setRucText(onlyDigits(e.target.value))}
                  error={rucError}
                  suffix={ruc.s === 'found' ? <CircleCheck aria-label="RUC verificado" className="h-[18px] w-[18px] text-secondary" strokeWidth={2} /> : undefined}
                  fieldClassName="[&_[data-field-box]]:h-11 [&_[data-field-box]]:bg-cream"
                />
                {ruc.s === 'found' && <p className="mt-2 font-sans text-xs uppercase text-ink-secondary">{ruc.name}</p>}
              </div>
            )}
          </div>
          {company && !rucError && <p className="mt-2 font-sans text-xs text-ink-secondary">Te enviamos el recibo con tu RUC.</p>}

          {refusal && <ErrorLine className="mt-3">{refusal}</ErrorLine>}

          <Button variant="main" className="mt-4 w-full" disabled={!ready} isLoading={opening} onClick={() => void pay()}>
            {!opening && <Lock aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />}
            Continuar al pago
          </Button>
          {opening && <span role="status" className="mt-2 text-center font-sans text-[15px] leading-5 text-ink-secondary">Abriendo el pago seguro…</span>}
          <p className="mt-3 flex flex-col items-center justify-center gap-x-1.5 gap-y-1 font-sans text-xs text-ink-secondary sm:flex-row sm:flex-wrap">
            <span>Pago seguro con Stripe<span className="max-sm:hidden"> ·</span></span>
            <Link to="/libro-de-reclamaciones" className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
              <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
              Libro de Reclamaciones
            </Link>
          </p>
        </section>
      </div>
    </dialog>
  )
}
