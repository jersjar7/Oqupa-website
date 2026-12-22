// @vitest-environment jsdom
// DISC-36 — with Destacar through Stripe on (and the website account), /app/payments is the drawn Pagos inside Ajustes;
// every other case is what NEG-28 / PUB-25 already do.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({ on: {} as Record<string, boolean> }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => h.on[n] === true }))
vi.mock('@/app/features/boost/pages/PaymentHistoryPage', () => ({ default: () => <p>PAGOS VIEJO</p> }))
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
afterEach(() => { cleanup(); h.on = {} })

describe('/app/payments with the drawn Pagos', () => {
  it('both switches on: goes to Pagos inside Ajustes', () => {
    h.on = { destacarCheckout: true, webAccount: true }
    at('/app/payments')
    expect(screen.getByTestId('where').textContent).toBe('/ajustes/pagos')
  })
  it('Destacar off: the old page, as always', () => {
    h.on = { webAccount: true }
    at('/app/payments')
    expect(screen.getByText('PAGOS VIEJO')).toBeTruthy()
  })
  it('no website account: the old page (Ajustes would send her away)', () => {
    h.on = { destacarCheckout: true }
    at('/app/payments')
    expect(screen.getByText('PAGOS VIEJO')).toBeTruthy()
  })
  it('the Negocio way back is untouched', () => {
    h.on = { destacarCheckout: true, webAccount: true }
    at('/app/payments?negocio=ok')
    expect(screen.getByTestId('where').textContent).toBe('/negocio/listo')
  })
})
