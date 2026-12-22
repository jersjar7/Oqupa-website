import { lazy, Suspense, useState, useCallback, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import BoostTierSelectionModal from './BoostTierSelectionModal'
import StripePaymentModal from './StripePaymentModal'
import { useCreateBoostPayment, useBoostTiers, usePollPaymentCompletion } from '@/hooks/useBoost'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { AnalyticsLogger, type BoostOfferPlacement } from '@/lib/analytics'
import { DEFAULT_BOOST_TIERS, ON_SALE_BOOST_TIER } from '@/types/boost'
import type { BoostTier, BoostTierConfiguration } from '@/types/boost'

// PUB-25: loaded only when the switch is on and the owner opens it.
const DestacarReview = lazy(() => import('@/app/features/destacar/DestacarReview'))

type FlowStep = 'closed' | 'destacar-review' | 'tier-selection' | 'payment' | 'processing' | 'success' | 'error'

interface BoostPurchaseFlowProps {
  listingId: string
  /** Where the offer is shown. Sent as `boost_offer_viewed.placement`. */
  placement: BoostOfferPlacement
  /** Called when boost purchase completes successfully */
  onSuccess?: (data: { tier: BoostTier; durationDays: number }) => void
  /** Render prop to trigger the flow */
  children: (openFlow: () => void) => React.ReactNode
}

/**
 * Orchestrates the entire boost purchase flow:
 * 1. Tier selection modal
 * 2. Cloud Function creates PaymentIntent
 * 3. Stripe Payment Element modal
 * 4. Poll for webhook confirmation
 * 5. Success/error feedback
 */
export default function BoostPurchaseFlow({
  listingId,
  placement,
  onSuccess,
  children,
}: BoostPurchaseFlowProps) {
  const [step, setStep] = useState<FlowStep>('closed')
  const [clientSecret, setClientSecret] = useState<string>('')
  const [paymentId, setPaymentId] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string>('')
  // Why the modal reopened on the 30-day option (a tier no longer sold).
  const [tierNotice, setTierNotice] = useState<string | undefined>(undefined)
  const [selectedTier, setSelectedTier] = useState<BoostTier | null>(null)
  const autoCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Set once this opening was abandoned at payment. Cancelling payment returns
  // to tier selection, and closing that is the same abandonment — the app
  // sends one event for it, not two.
  const abandonedAtPayment = useRef(false)

  // PUB-25: with the server switch `destacarCheckout` on, Destacar is bought through Stripe's page after our review.
  // Off, nothing below changes: the tier window and the in-page payment run exactly as before.
  const destacarOn = useCapabilitySwitch('destacarCheckout')
  const createPayment = useCreateBoostPayment()
  const pollCompletion = usePollPaymentCompletion()
  const { data: tiers } = useBoostTiers()
  const queryClient = useQueryClient()

  const openFlow = useCallback(() => {
    abandonedAtPayment.current = false
    track(() => AnalyticsLogger.boostOfferViewed(placement))
    setTierNotice(undefined)
    setStep(destacarOn ? 'destacar-review' : 'tier-selection')
  }, [placement, destacarOn])

  const handleTierClose = useCallback((highlightedTier: BoostTier) => {
    // A tier already confirmed, whose payment is still being created, was not abandoned.
    if (!createPayment.isPending && !abandonedAtPayment.current) {
      track(() => AnalyticsLogger.boostCheckoutAbandoned(highlightedTier, 'tier_selection'))
    }
    setStep('closed')
  }, [createPayment.isPending])

  const handleTierConfirm = useCallback(async (tier: BoostTier) => {
    track(() => AnalyticsLogger.boostTierSelected(tier))
    setTierNotice(undefined)
    setSelectedTier(tier)
    try {
      const result = await createPayment.mutateAsync({ listingId, boostTier: tier })
      setClientSecret(result.clientSecret)
      setPaymentId(result.paymentId)
      setStep('payment')
    } catch (err: unknown) {
      if (isTierNotOnSale(err)) {
        // One boost only (ADR-043 D16): back on the 30-day option, with the
        // reason, so one tap continues. The price is re-read in case it moved.
        const onSale = tiers?.find((t) => t.tier === ON_SALE_BOOST_TIER)
          ?? DEFAULT_BOOST_TIERS.find((t) => t.tier === ON_SALE_BOOST_TIER)!
        const notice = tierNotOnSaleMessage(err, onSale)
        setTierNotice(notice)
        setSelectedTier(null)
        setStep('tier-selection')
        void queryClient.invalidateQueries({ queryKey: ['config', 'boostTiers'] })
        return
      }
      const userMessage = mapErrorToSpanish(err)
      setErrorMessage(userMessage)
      setStep('error')
      toast.error(userMessage)
    }
  }, [listingId, createPayment, tiers, queryClient])

  const handleSuccessClose = useCallback(() => {
    if (autoCloseTimer.current) {
      clearTimeout(autoCloseTimer.current)
      autoCloseTimer.current = null
    }
    setStep('closed')
    setSelectedTier(null)
    setClientSecret('')
    setPaymentId('')
  }, [])

  const handlePaymentSuccess = useCallback(async () => {
    setStep('processing')

    // Poll for webhook confirmation. The hook refreshes every listing screen
    // once the server confirms (and keeps watching if the webhook is late).
    await pollCompletion.mutateAsync(paymentId)

    // Find the tier config for the summary
    const tierConfig = tiers?.find((t) => t.tier === selectedTier)
    const durationDays = tierConfig?.durationDays ?? 7

    onSuccess?.({ tier: selectedTier!, durationDays })

    // Show success step
    setStep('success')

    // Auto-close after 4 seconds
    autoCloseTimer.current = setTimeout(() => {
      handleSuccessClose()
    }, 4000)
  }, [paymentId, pollCompletion, onSuccess, tiers, selectedTier, handleSuccessClose])

  const handlePaymentCancel = useCallback(() => {
    setStep('tier-selection')
    setClientSecret('')
    setPaymentId('')
  }, [])

  const handlePaymentAbandon = useCallback(() => {
    abandonedAtPayment.current = true
    if (selectedTier) track(() => AnalyticsLogger.boostCheckoutAbandoned(selectedTier, 'payment'))
  }, [selectedTier])

  const handlePaymentError = useCallback((message: string) => {
    setErrorMessage(message)
    setStep('error')
    toast.error(message)
  }, [])

  // Clean up auto-close timer on unmount
  useEffect(() => {
    return () => {
      if (autoCloseTimer.current) clearTimeout(autoCloseTimer.current)
    }
  }, [])

  const handleErrorClose = useCallback(() => {
    setStep('closed')
    setErrorMessage('')
    setClientSecret('')
    setPaymentId('')
  }, [])

  const successContainerRef = useFocusTrap<HTMLDivElement>(step === 'success')
  const errorContainerRef = useFocusTrap<HTMLDivElement>(step === 'error')

  useEffect(() => {
    if (step !== 'error') return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleErrorClose()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [step, handleErrorClose])

  return (
    <>
      {children(openFlow)}

      {/* PUB-25: our review before Stripe's own page (switch destacarCheckout) */}
      {step === 'destacar-review' && <Suspense fallback={null}><DestacarReview listingId={listingId} onClose={() => setStep('closed')} /></Suspense>}

      {/* Step 1: Tier selection */}
      <BoostTierSelectionModal
        isOpen={step === 'tier-selection'}
        onClose={handleTierClose}
        onConfirm={handleTierConfirm}
        notice={tierNotice}
        isProcessing={createPayment.isPending}
      />

      {/* Step 2: Stripe Payment */}
      {clientSecret && (
        <StripePaymentModal
          isOpen={step === 'payment'}
          clientSecret={clientSecret}
          onSuccess={handlePaymentSuccess}
          onCancel={handlePaymentCancel}
          onAbandon={handlePaymentAbandon}
          onError={handlePaymentError}
        />
      )}

      {/* Step 3: Processing (polling) */}
      {step === 'processing' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Activando destacado"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-8 text-center shadow-xl">
            <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-boost border-t-transparent" />
            <h3 className="mt-4 font-sans text-lg font-medium text-text-primary">
              Tu pago fue exitoso
            </h3>
            <p className="mt-2 text-sm text-text-secondary">
              Activando tu destacado...
            </p>
          </div>
        </div>
      )}

      {/* Step 4: Success confirmation */}
      {step === 'success' && (
        <div
          ref={successContainerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Publicación destacada"
          tabIndex={-1}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 outline-none"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success/10">
                <svg className="h-7 w-7 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h3 className="mt-4 font-sans text-lg font-medium text-text-primary">
                Tu publicación ahora está destacada
              </h3>
              {(() => {
                const tierConfig = tiers?.find((t) => t.tier === selectedTier)
                if (!tierConfig) return null
                return (
                  <p className="mt-2 text-sm text-text-secondary">
                    Plan de {tierConfig.displayName} · S/. {tierConfig.feeInSoles.toFixed(2)}
                  </p>
                )
              })()}
            </div>
            <button
              onClick={handleSuccessClose}
              className="mt-6 flex w-full items-center justify-center rounded-xl bg-primary px-6 py-3 font-bold uppercase tracking-wider text-white transition-colors hover:bg-primary-hover"
            >
              Listo
            </button>
          </div>
        </div>
      )}

      {/* Step 5: Error state */}
      {step === 'error' && (
        <div
          ref={errorContainerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Error en el pago"
          tabIndex={-1}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 outline-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleErrorClose()
          }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-error/10">
                <svg className="h-6 w-6 text-error" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              <h3 className="mt-4 font-sans text-lg font-medium text-text-primary">
                Error en el pago
              </h3>
              <p className="mt-2 text-sm text-text-secondary">
                {errorMessage}
              </p>
            </div>
            <div className="mt-6 flex flex-col gap-3">
              <button
                onClick={() => setStep('tier-selection')}
                className="flex w-full items-center justify-center rounded-xl bg-primary px-6 py-3 font-bold uppercase tracking-wider text-white transition-colors hover:bg-primary-hover"
              >
                Reintentar
              </button>
              <button
                onClick={handleErrorClose}
                className="flex w-full items-center justify-center rounded-xl border border-border px-6 py-3 text-sm font-medium text-text-secondary transition-colors hover:bg-black/5"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  )
}

/** Analytics only observes: a failure there must never break or delay the purchase. */
function track(send: () => void) {
  try {
    send()
  } catch {
    // Ignored on purpose.
  }
}

/**
 * The server refused a tier that is no longer sold (7 or 15 days from an older
 * page). Recognised only by code + details.reason, never by message text.
 */
function isTierNotOnSale(err: unknown): boolean {
  const { code, details } = (err ?? {}) as { code?: unknown; details?: unknown }
  return code === 'functions/invalid-argument'
    && (details as { reason?: unknown } | null | undefined)?.reason === 'tierNotOnSale'
}

/** The server's exact Spanish sentence for that refusal. */
const TIER_NOT_ON_SALE_SHAPE = /^Ahora el destacado es de \d+ días por S\/\.? \d+\.\d{2}\. Elige \d+ días para continuar\.$/

/**
 * What the owner reads for that refusal: the server's sentence when it is that
 * exact Spanish sentence (it quotes today's price), otherwise the same sentence
 * built from the tier on offer — never any other server text.
 */
function tierNotOnSaleMessage(err: unknown, onSale: BoostTierConfiguration): string {
  const message = (err as { message?: unknown } | null | undefined)?.message
  if (typeof message === 'string' && TIER_NOT_ON_SALE_SHAPE.test(message)) return message.replace('S/ ', 'S/. ')
  const days = onSale.durationDays
  return `Ahora el destacado es de ${days} días por S/. ${onSale.feeInSoles.toFixed(2)}. Elige ${days} días para continuar.`
}

/**
 * Maps a refused createBoostPaymentIntent call to Spanish text. The SDK error
 * carries the code ('functions/already-exists') and the server's details; the
 * message itself never contains the code name.
 */
function mapErrorToSpanish(err: unknown): string {
  const { code, message, details } = (err ?? {}) as { code?: unknown; message?: unknown; details?: unknown }
  switch (typeof code === 'string' ? code.replace(/^functions\//, '') : '') {
    case 'unauthenticated':
      return 'Debes iniciar sesión para destacar tu publicación'
    case 'not-found':
      return 'Publicación no encontrada'
    case 'permission-denied':
      return 'Solo puedes destacar tus propias publicaciones'
    case 'failed-precondition':
      return 'La publicación debe estar activa para ser destacada'
    case 'already-exists': {
      // Two refusals share this code; details.reason says which. Older servers
      // send no reason, but their in-progress message says so.
      const reason = (details as { reason?: unknown } | null | undefined)?.reason
      const inProgress = reason === 'paymentInProgress'
        || (reason === undefined && typeof message === 'string' && message.includes('pago en proceso'))
      return inProgress
        ? 'Ya tienes un pago en proceso para esta publicación. Espera a que termine.'
        : 'Esta publicación ya está destacada'
    }
    default:
      return 'Error al procesar el pago. Intenta de nuevo.'
  }
}
