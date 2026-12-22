// @vitest-environment jsdom
// DISC-36 — Pagos in US$ (C6 w-x-payments, C7 w-x-refund, L103 m-w-payments): every row in its own currency, «aprox. S/. …» beside
// each US$ amount only, Pedir reembolso only where the server would allow it (and only here, ADR-049), the server's refusal in our Spanish.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const h = vi.hoisted(() => ({
  phone: false,
  rate: { usdToPen: 3.75, rateDate: '2026-12-22' } as { usdToPen: number; rateDate: string } | null,
  payments: { data: [] as unknown[], isLoading: false, error: null as unknown, refetch: vi.fn() },
  refund: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
  boostRefund: vi.fn(),
  auth: { firebaseUser: { uid: 'u1', emailVerified: true } as unknown, user: { id: 'u1', name: 'Carmen' } as Record<string, unknown> | null, isLoading: false, isInitialized: true },
  web: true as boolean | 'loading',
}))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/hooks/useBoost', () => ({
  useUserBoostPayments: () => h.payments,
  useRefundBoostPayment: () => ({ mutateAsync: h.refund, isPending: false }),
}))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: { boostRefund: h.boostRefund } }))
vi.mock('@/lib/fxRate', async (orig) => ({ ...(await orig<typeof import('@/lib/fxRate')>()), useFxRate: () => h.rate }))
vi.mock('@/app/components/shell/phoneShell', () => ({ usePhoneWidth: () => h.phone }))
vi.mock('@/app/features/entrar/webAccount', () => ({ useWebAccountState: () => h.web }))
vi.mock('@/app/features/ajustes/AjustesShell', () => ({ default: ({ children }: { children: React.ReactNode }) => <div data-testid="shell">{children}</div> }))
vi.mock('@/services/firestoreService', () => ({
  firestoreService: { getListingWithProperty: vi.fn(async () => ({ listing: {}, property: { propertyType: 'casa', location: { distrito: 'Castilla' } } })) },
}))

import PagosPage from '../PagosPage'

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open') }

const HOUR = 3600_000
const NOW = Date.now()
const usd = (over: Record<string, unknown> = {}) => ({
  id: 'pay_usd', amount: 4.99, currency: 'USD', status: 'completed', provider: 'stripe', method: 'card', description: 'Destacar propiedad · 30 días',
  paymentPurpose: 'listingBoost', listingId: 'L1', boostTier: 'destacarUsd30', userId: 'u1', stripePaymentIntentId: 'pi_1',
  createdAt: new Date(NOW - HOUR), updatedAt: new Date(NOW - HOUR), completedAt: new Date(NOW - HOUR), refundWindowHours: 48, ...over,
})
const soles = (over: Record<string, unknown> = {}) => usd({ id: 'pay_pen', amount: 29.9, currency: 'PEN', boostTier: 'thirtyDays', completedAt: new Date(NOW - 80 * HOUR), createdAt: new Date(NOW - 80 * HOUR), ...over })

const renderPage = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><PagosPage /></MemoryRouter></QueryClientProvider>)

describe('Pagos (drawn)', () => {
  beforeEach(() => {
    h.phone = false
    h.rate = { usdToPen: 3.75, rateDate: '2026-12-22' }
    h.payments = { data: [usd(), soles({ id: 'pay_old' }), usd({ id: 'pay_refunded', status: 'refunded' })], isLoading: false, error: null, refetch: vi.fn() }
    h.refund.mockReset()
    h.toast.success.mockReset(); h.toast.error.mockReset(); h.boostRefund.mockReset()
    h.web = true
  })
  afterEach(cleanup)

  it('each row shows its own currency: US$ with the soles line, soles as soles with no conversion', () => {
    renderPage()
    const rows = screen.getAllByRole('row').slice(1)
    expect(within(rows[0]!).getByText('US$ 4.99')).toBeTruthy()
    expect(within(rows[0]!).getByText('aprox. S/. 18.70')).toBeTruthy()
    expect(within(rows[1]!).getByText('S/. 29.90')).toBeTruthy()
    expect(within(rows[1]!).queryByText(/aprox\./)).toBeNull()
    expect(within(rows[2]!).getByText('Reembolsado')).toBeTruthy()
  })

  it('a checkout that expired unpaid is not listed', () => {
    h.payments = { data: [usd(), usd({ id: 'pay_exp', status: 'expired' })], isLoading: false, error: null, refetch: vi.fn() }
    renderPage()
    expect(screen.getAllByRole('row').slice(1)).toHaveLength(1)
    expect(screen.queryByText('Expirado')).toBeNull()
  })

  it('names the concept with the property, and says Pagado', async () => {
    renderPage()
    expect((await screen.findAllByText('Destacar 30 días · Casa en Castilla')).length).toBe(3)
    expect(screen.getAllByText('Pagado').length).toBeGreaterThan(0)
  })

  it('with no usable rate the dollar amount stands alone', () => {
    h.rate = null
    renderPage()
    expect(screen.getAllByText('US$ 4.99').length).toBe(2)
    expect(screen.queryByText(/aprox\./)).toBeNull()
  })

  it('Pedir reembolso only on a paid payment inside its window', () => {
    renderPage()
    expect(screen.getAllByRole('button', { name: 'Pedir reembolso' })).toHaveLength(1) // not the 80-hour one, not the refunded one
  })

  it('the sheet states the total with its soles and the card it goes back to, then asks why', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Pedir reembolso' }))
    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getByText(/Te devolvemos US\$ 4\.99 \(aprox\. S\/\. 18\.70\) a tu tarjeta y tu (casa|propiedad) deja de estar destacada\./)).toBeTruthy()
    expect(within(sheet).getByText('Lo compré sin querer')).toBeTruthy()
    expect(within(sheet).getByText('Ya se vendió o alquiló')).toBeTruthy()
    expect(within(sheet).getByText('Otro motivo')).toBeTruthy()
    expect((within(sheet).getByLabelText('Lo compré sin querer') as HTMLInputElement).checked).toBe(true)
    expect(within(sheet).queryByText(/48 horas|24 horas/)).toBeNull() // the rule is the server's, not shown
  })

  it('asks the server once, thanks, and closes', async () => {
    h.refund.mockResolvedValue(undefined)
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Pedir reembolso' }))
    fireEvent.click(screen.getByLabelText('Ya se vendió o alquiló'))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'PEDIR REEMBOLSO' }))
    await waitFor(() => expect(h.refund).toHaveBeenCalledWith('pay_usd'))
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Reembolso procesado. Se quitaron de tu destacado los días de esta compra.'))
    expect(h.boostRefund).toHaveBeenCalledWith('requested', 'destacarUsd30', undefined, 'vendida')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('the server\'s refusal is shown in our Spanish inside the sheet, never its English', async () => {
    h.refund.mockRejectedValue(Object.assign(new Error('Refunds are only available within 48 hours of purchase. Contact support for assistance.'), { code: 'functions/failed-precondition' }))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Pedir reembolso' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'PEDIR REEMBOLSO' }))
    expect(await screen.findByText('Ya pasaron las 48 horas para pedir el reembolso de este pago.')).toBeTruthy()
    expect(screen.queryByText(/Refunds are only/)).toBeNull()
    expect(screen.getByRole('dialog')).toBeTruthy() // stays open so she can read it
  })

  it('on a phone: its own title, cards with the deadline, and the note under them', () => {
    h.phone = true
    renderPage()
    expect(screen.getByRole('heading', { name: 'Pagos' })).toBeTruthy()
    expect(screen.getByText('Recibos y reembolsos de lo que pagaste en Oqupa.')).toBeTruthy()
    expect(screen.getByText(/Puedes pedir reembolso hasta pasado mañana, \d{1,2}:\d{2}\./)).toBeTruthy()
    expect(screen.getByText('Precios con IGV incluido. Se cobran en dólares; los soles son una referencia.')).toBeTruthy()
    expect(screen.queryByTestId('shell')).toBeNull()
  })

  it('on a computer the page sits in Ajustes and carries no deadline line or note', () => {
    renderPage()
    expect(screen.getByTestId('shell')).toBeTruthy()
    expect(screen.queryByText(/Puedes pedir reembolso hasta/)).toBeNull()
  })

  it('on a tablet the rows are cards beside the Ajustes menu (a six-column table would be cut off)', () => {
    const real = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q.includes('1023'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    try {
      renderPage()
      expect(screen.queryByRole('table')).toBeNull()
      expect(screen.getByTestId('shell')).toBeTruthy()
      expect(screen.getAllByText('US$ 4.99').length).toBe(2)
    } finally { window.matchMedia = real }
  })

  it('no payments, a failed load: the words Pagos already had', () => {
    h.payments = { data: [], isLoading: false, error: null, refetch: vi.fn() }
    renderPage()
    expect(screen.getByText('Sin pagos')).toBeTruthy()
    cleanup()
    h.payments = { data: undefined as unknown as unknown[], isLoading: false, error: new Error('x'), refetch: vi.fn() }
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(h.payments.refetch).toHaveBeenCalled()
  })
})
