// @vitest-environment jsdom
// PLN-01 — how the Plan page is reached: its place in the side menu (last, drawn F66), the capability behind it, and the way
// back from Stripe's own card/cancel page (PAY-03 returns to /app/payments; F73 draws «Vuelve a Plan»).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { getNavGroups } from '@/app/components/shell/navItems'
import type { Capabilities } from '@/app/components/shell/capabilities'
import { markPortalTrip, takePortalTrip } from '../planCache'

vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => false, useCapabilitySwitchState: () => false }))
vi.mock('@/app/features/boost/pages/PaymentHistoryPage', () => ({ default: () => <p>Pagos de siempre</p> }))
import PaymentsReturn from '@/app/features/negocioActivar/PaymentsReturn'

const admin: Capabilities = {
  isAdmin: false, isRealtor: true, isMetricsViewer: false, isTeamMember: false, isMarketingMember: false,
  isMember: true, negocioPages: { resumen: true, groups: true }, showEquipo: true, showTuPagina: true,
}
const ids = (caps: Capabilities) => getNavGroups(caps).flatMap((g) => g.items.map((i) => i.id))

describe('Plan in the side menu', () => {
  it('comes right after Tu página y QR for an admin with Negocio', () => {
    const list = ids({ ...admin, showPlan: true })
    expect(list.indexOf('plan')).toBe(list.indexOf('tuPagina') + 1)
    const item = getNavGroups({ ...admin, showPlan: true }).flatMap((g) => g.items).find((i) => i.id === 'plan')!
    expect(item.label).toBe('Plan')
    expect(item.to).toBe('/app/plan')
  })
  it('is not there without the capability', () => {
    expect(ids(admin)).not.toContain('plan')
    expect(ids({ ...admin, showPlan: false })).not.toContain('plan')
  })
  it('is never shown to someone who is not a member', () => {
    expect(ids({ ...admin, isMember: false, showPlan: true })).not.toContain('plan')
  })
})

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p> }
const returnTo = () => render(
  <MemoryRouter initialEntries={['/app/payments']}>
    <Routes>
      <Route path="/app/payments" element={<PaymentsReturn />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)

describe('Back from Stripe\'s card or cancel page', () => {
  beforeEach(() => { cleanup(); try { window.sessionStorage.clear() } catch { /* none */ } })

  it('lands on Plan when the Plan page sent her there, once', async () => {
    markPortalTrip()
    returnTo()
    expect((await screen.findByTestId('where')).textContent).toBe('/app/plan')
    cleanup()
    returnTo()
    expect(await screen.findByText('Pagos de siempre')).toBeTruthy()
  })
  it('is Pagos, unchanged, for everyone else', async () => {
    returnTo()
    expect(await screen.findByText('Pagos de siempre')).toBeTruthy()
  })
  it('forgets a trip that is more than an hour old', () => {
    markPortalTrip(1_000)
    expect(takePortalTrip(1_000 + 61 * 60 * 1000)).toBe(false)
    markPortalTrip(1_000)
    expect(takePortalTrip(1_000 + 5 * 60 * 1000)).toBe(true)
  })
})
