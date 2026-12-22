// @vitest-environment jsdom
// PUB-25 — the way back from Stripe for Destacar. PAY-05's session returns to /app/payments?destacar=ok|cancelado (it
// carries no listing), so the listing bought is the one remembered before leaving. Without that memory (an older tab,
// a private window) Pagos stays exactly as it was.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

vi.mock('@/app/features/boost/pages/PaymentHistoryPage', () => ({ default: () => <p>PAGOS</p> }))
vi.mock('../DestacadaDialog', () => ({ default: ({ listingId }: { listingId: string }) => <p>DESTACADA {listingId}</p> }))
import PaymentsReturn from '@/app/features/negocioActivar/PaymentsReturn'
import DestacadaReturn from '../DestacadaReturn'
import { rememberPendingDestacar, readPendingDestacar } from '../destacarService'

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname + l.search}</p> }
const at = (url: string) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/app/payments" element={<PaymentsReturn />} />
      <Route path="/app/listings" element={<><Where /><DestacadaReturn /></>} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)
beforeEach(() => window.sessionStorage.clear())
afterEach(cleanup)

describe('/app/payments?destacar=… coming back from Stripe', () => {
  it('paid: goes to Mis propiedades with the listing bought, where «Destacada» shows', async () => {
    rememberPendingDestacar('L7')
    at('/app/payments?destacar=ok')
    expect(screen.getByTestId('where').textContent).toBe('/app/listings?destacada=L7')
    expect(await screen.findByText('DESTACADA L7')).toBeTruthy()
  })
  it('left unpaid: back to Mis propiedades, nothing charged and nothing shown, and the memory is dropped', () => {
    rememberPendingDestacar('L7')
    at('/app/payments?destacar=cancelado')
    expect(screen.getByTestId('where').textContent).toBe('/app/listings')
    expect(screen.queryByText(/DESTACADA/)).toBeNull()
    expect(readPendingDestacar()).toBeNull()
  })
  it('with no memory of a purchase, Pagos stays as it was', () => {
    at('/app/payments?destacar=ok')
    expect(screen.getByText('PAGOS')).toBeTruthy()
  })
  it('a listing id in the address that is not a plain id shows nothing', () => {
    at('/app/listings?destacada=a/b')
    expect(screen.queryByText(/DESTACADA/)).toBeNull()
  })
})
