// STU-L2 — «Comprar créditos» (concept w-ea-comprar V26 computer, m-w-ea-comprar V31 phone, Web PDF pp. 830 and 809).
// Three packages as cards (radio; the chosen one with a green border), «Tu compra» with «Continuar al pago» and the
// secure-payment line. Sizes and prices come only from the server; no price yet reads «US$ —» / «aprox. S/ —».
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { BookOpen, Lock } from 'lucide-react'
import BackLink from '@/app/components/ui/BackLink'
import Button from '@/app/components/ui/Button'
import EmptyState, { PageSkeleton } from '@/app/components/ui/EmptyState'
import ErrorLine from '@/app/components/ui/ErrorLine'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useFxRate } from '@/lib/fxRate'
import ResultStrip, { usePurchaseView } from '../ResultStrip'
import { approxLine, createRequestIds, usdLine } from '../studioCreditsLib'
import { openStudioCreditsPage, readCatalog, startStudioCreditsCheckout, type CreditPackage } from '../studioCreditsService'
import { BUY, SALDO_PATH } from '../studioCreditsWords'
import { REQUEST_ID, forgetRequest, optionsPath, packageFor, rememberRequest, rememberedRequest } from '../../studioVideo/request/videoReturn'

const PAGE = 'mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'

export default function ComprarPage({ accountKey }: { accountKey: string }) {
  const [catalog, setCatalog] = useState<{ packages: CreditPackage[] } | 'error' | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const ids = useRef(createRequestIds())
  const rate = useFxRate()?.usdToPen
  const { view, dismiss } = usePurchaseView(accountKey)
  // STU-WEB-REQ: opened from «Revisa tu video» (?pedido=<request>&faltan=<n>): back link, the shortfall line, the smallest
  // package that covers it, and the way back from Stripe straight to the video with everything kept.
  const [params] = useSearchParams()
  const pedidoParam = params.get('pedido')
  const pedido = pedidoParam && REQUEST_ID.test(pedidoParam) ? pedidoParam : null
  const missingParam = Number(params.get('faltan'))
  const missing = pedido && Number.isInteger(missingParam) && missingParam > 0 ? missingParam : null
  const [returning] = useState(() => (!pedido && (params.get('compra') === 'ok' || params.get('compra') === 'cancelado') ? rememberedRequest() : null))
  useEffect(() => { if (returning) forgetRequest() }, [returning])

  const load = useCallback(async () => {
    const out = await readCatalog(accountKey)
    if (!out.ok) { setCatalog('error'); return }
    setCatalog({ packages: out.packages })
    // The middle package starts chosen, as drawn; whatever sizes the server sends.
    setChosen((c) => c ?? packageFor(out.packages, missing)?.id ?? out.packages[Math.floor(out.packages.length / 2)]?.id ?? null)
  }, [accountKey, missing])
  useEffect(() => { void load() }, [load])

  const pkg = useMemo(() => (catalog && catalog !== 'error' ? catalog.packages.find((p) => p.id === chosen) ?? null : null), [catalog, chosen])

  async function pay() {
    if (!pkg || opening) return
    setOpening(true)
    setRefusal(null)
    const out = await startStudioCreditsCheckout({ packageId: pkg.id, accountKey, requestId: ids.current.get(pkg.id) })
    if (out.ok) { if (pedido) rememberRequest(pedido); openStudioCreditsPage(out.url); return } // the page stays busy while Stripe's opens
    ids.current.reset()
    setOpening(false)
    setRefusal(out.message)
  }

  const back = pedido ? <BackLink to={optionsPath(pedido)}>{BUY.backToVideo}</BackLink> : <BackLink to={SALDO_PATH}>{BUY.back}</BackLink>
  const heading = (
    <>
      <h1 className="mt-3 font-serif text-[28px] font-normal leading-9 text-ink">{BUY.title}</h1>
      <p className="mt-1 font-sans text-sm leading-5 text-ink-secondary">{missing ? BUY.missingLine(missing) : BUY.line}</p>
    </>
  )

  if (returning) return <Navigate to={`${optionsPath(returning)}${window.location.search}`} replace />
  if (catalog === null) return <div className={PAGE}>{back}{heading}<div className="mt-6"><PageSkeleton rows={3} /></div></div>
  if (catalog === 'error') {
    return (
      <div className={PAGE}>
        {back}{heading}
        <EmptyState icon="offline" tone="muted" title={BUY.loadFailed} action={{ label: BUY.retryLoad, variant: 'outline', onClick: () => { setCatalog(null); void load() } }} className="py-16" />
      </div>
    )
  }

  return (
    <div className={PAGE}>
      {back}
      {heading}
      {view.kind !== 'none' && <div className="mt-5"><ResultStrip view={view} onRetry={dismiss} /></div>}

      <div role="radiogroup" aria-label={BUY.title} className="mt-6 grid gap-3 sm:grid-cols-3 sm:gap-4">
        {catalog.packages.map((p) => {
          const on = p.id === chosen
          return (
            <label
              key={p.id}
              data-testid="package"
              data-selected={on ? 'true' : 'false'}
              className={`relative flex cursor-pointer items-center justify-between gap-3 rounded-[20px] bg-white px-4 py-3.5 shadow-light has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-secondary sm:flex-col sm:items-stretch sm:justify-start sm:gap-0 sm:p-5 ${on ? 'border-2 border-secondary' : 'border-2 border-transparent'}`}
            >
              <input type="radio" name="package" value={p.id} checked={on} onChange={() => { setChosen(p.id); setRefusal(null) }} className="peer sr-only" />
              <span aria-hidden="true" className="flex items-center gap-3 sm:contents">
                <span className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] sm:absolute sm:right-5 sm:top-5 ${on ? 'border-secondary' : 'border-ink-tertiary'}`}>
                  {on && <span className="h-2 w-2 rounded-full bg-secondary" />}
                </span>
              </span>
              <span className="hidden font-sans text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary sm:block">{BUY.packageLabel}</span>
              <span className="flex min-w-0 flex-1 items-baseline gap-1.5 sm:mt-2 sm:flex-none sm:flex-col sm:gap-0">
                <span className="font-serif text-[22px] font-normal leading-7 text-ink sm:text-[28px] sm:leading-8">{p.credits}</span>
                <span className="font-sans text-xs text-ink-secondary">{BUY.credits}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end sm:mt-5 sm:items-start">
                <span className="font-serif text-[18px] font-normal leading-6 text-secondary sm:text-[20px]">{usdLine(p.priceUsdCents)}</span>
                <span className="font-sans text-xs text-ink-secondary">{approxLine(p.priceUsdCents, rate)}</span>
              </span>
            </label>
          )
        })}
      </div>
      <p className="mt-3 text-center font-sans text-xs text-ink-secondary sm:hidden">{BUY.onePaymentPhone}</p>

      <section aria-label={BUY.yourPurchase} className="mt-5 rounded-[20px] bg-white p-4 shadow-light sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="hidden sm:block">
            <p className="font-sans text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{BUY.yourPurchase}</p>
            {pkg && <p className="mt-1.5 font-sans text-[15px] font-medium leading-5 text-ink">{pkg.credits} {BUY.credits} · {BUY.onePayment}</p>}
            {pkg && <p className="mt-0.5 font-sans text-xs text-ink-secondary">{usdLine(pkg.priceUsdCents)} · {BUY.payWithCard}{pedido ? ` ${BUY.thenVideo}` : ''}</p>}
          </div>
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <Button variant="main" className="w-full sm:w-auto" disabled={!pkg} isLoading={opening} onClick={() => void pay()}>
              {!opening && <Lock aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />}
              {BUY.pay}
            </Button>
            {opening && <span role="status" className="text-center font-sans text-[15px] leading-5 text-ink-secondary sm:text-right">{BUY.opening}</span>}
          </div>
        </div>
        {refusal && <ErrorLine className="mt-3">{refusal}</ErrorLine>}
        <p className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 font-sans text-xs text-ink-secondary sm:justify-end">
          <span>{BUY.secure} ·</span>
          <Link to="/libro-de-reclamaciones" className={`inline-flex items-center gap-1 rounded underline-offset-2 hover:underline ${FOCUS_RING}`}>
            <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
            {BUY.book}
          </Link>
        </p>
      </section>
    </div>
  )
}
