// @vitest-environment jsdom
// NEG-28 — the server (PAY-02) sends the buyer back from Stripe to /app/payments?negocio=ok|cancelado. Until the
// server's return addresses point at the Negocio pages, this route hands those two over and leaves Pagos alone.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

vi.mock('@/app/features/boost/pages/PaymentHistoryPage', () => ({ default: () => <p>PAGOS</p> }))
import PaymentsReturn from '../PaymentsReturn'

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname + l.search}</p> }
const at = (url: string) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/app/payments" element={<PaymentsReturn />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)
afterEach(cleanup)

describe('/app/payments coming back from Stripe', () => {
  it('a paid Negocio goes to «Negocio activo»', () => {
    at('/app/payments?negocio=ok')
    expect(screen.getByTestId('where').textContent).toBe('/negocio/listo')
  })
  it('a Negocio left unpaid goes back to the review with the quiet line', () => {
    at('/app/payments?negocio=cancelado')
    expect(screen.getByTestId('where').textContent).toBe('/negocio/activar?pago=cancelado')
  })
  it('everything else is Pagos as it was (the Destacar returns too)', () => {
    at('/app/payments')
    expect(screen.getByText('PAGOS')).toBeTruthy()
    cleanup()
    at('/app/payments?destacar=ok')
    expect(screen.getByText('PAGOS')).toBeTruthy()
  })
})
