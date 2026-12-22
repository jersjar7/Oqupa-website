// @vitest-environment jsdom
// DISC-36b — the drawn «Recibo» (C6) / «Recibo PDF» (L103) beside «Pedir reembolso», on every paid or refunded row.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const h = vi.hoisted(() => ({
  phone: false,
  payments: { data: [] as unknown[], isLoading: false, error: null as unknown, refetch: vi.fn() },
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ firebaseUser: { uid: 'u1' }, user: { id: 'u1' }, isLoading: false, isInitialized: true }) }))
vi.mock('@/hooks/useBoost', () => ({ useUserBoostPayments: () => h.payments, useRefundBoostPayment: () => ({ mutateAsync: vi.fn(), isPending: false }) }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: { boostRefund: vi.fn() } }))
vi.mock('@/lib/fxRate', async (orig) => ({ ...(await orig<typeof import('@/lib/fxRate')>()), useFxRate: () => ({ usdToPen: 3.75, rateDate: '2026-12-22' }) }))
vi.mock('@/app/components/shell/phoneShell', () => ({ usePhoneWidth: () => h.phone }))
vi.mock('@/app/features/entrar/webAccount', () => ({ useWebAccountState: () => true }))
vi.mock('@/app/features/ajustes/AjustesShell', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getListingWithProperty: vi.fn(async () => null) } }))

import PagosPage from '../PagosPage'

const HOUR = 3600_000
const NOW = Date.now()
const pay = (over: Record<string, unknown> = {}) => ({
  id: 'pay_a', amount: 4.99, currency: 'USD', status: 'completed', provider: 'stripe', method: 'card', description: 'Destacar',
  paymentPurpose: 'listingBoost', listingId: 'L1', boostTier: 'destacarUsd30', userId: 'u1',
  createdAt: new Date(NOW - HOUR), updatedAt: new Date(NOW - HOUR), completedAt: new Date(NOW - HOUR), refundWindowHours: 48, ...over,
})
const renderPage = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><PagosPage /></MemoryRouter></QueryClientProvider>)

beforeEach(() => {
  h.phone = false
  h.payments = { data: [pay(), pay({ id: 'pay_b', status: 'refunded' }), pay({ id: 'pay_c', status: 'failed' })], isLoading: false, error: null, refetch: vi.fn() }
})
afterEach(cleanup)

describe('Recibo link', () => {
  it('table: «Recibo» on a paid and a refunded row, none on a failed one, before «Pedir reembolso»', () => {
    renderPage()
    const rows = screen.getAllByRole('row').slice(1)
    const first = within(rows[0]!).getAllByRole('button').map((b) => b.textContent)
    expect(first).toEqual(['Recibo', 'Pedir reembolso'])
    expect(within(rows[1]!).getAllByRole('button').map((b) => b.textContent)).toEqual(['Recibo'])
    expect(within(rows[2]!).queryByRole('button', { name: /Recibo/ })).toBeNull()
  })
  it('phone cards: «Recibo PDF»', () => {
    h.phone = true
    renderPage()
    expect(screen.getAllByRole('button', { name: 'Recibo PDF' })).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Recibo' })).toBeNull()
  })
})
