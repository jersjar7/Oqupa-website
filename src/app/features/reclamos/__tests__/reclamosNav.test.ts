// @vitest-environment jsdom
// PUB-05: the Reclamos tab — only for the Reclamos area, while the Libro is on.
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: null, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/components/ui', () => ({ Spinner: () => null }))
vi.mock('react-router-dom', () => ({ Navigate: () => null }))
import { getNavGroups } from '@/app/components/shell/navItems'
import { capabilitiesFor, effectiveCapabilities, type Capabilities } from '@/app/components/shell/capabilities'

const ids = (caps: Capabilities) => getNavGroups(caps).flatMap((g) => g.items).map((i) => i.id)
const base: Capabilities = { isAdmin: false, isRealtor: false, isMetricsViewer: false, isTeamMember: false, isMarketingMember: false }

describe('the Reclamos tab', () => {
  it('shows when showReclamos is set, pointing at the bandeja', () => {
    const items = getNavGroups({ ...base, showReclamos: true }).flatMap((g) => g.items)
    const it = items.find((i) => i.id === 'reclamos')
    expect(it).toMatchObject({ label: 'Reclamos', to: '/app/reclamos' })
  })

  it('is absent otherwise, for every role', () => {
    for (const caps of [base, { ...base, isAdmin: true }, { ...base, isRealtor: true }, { ...base, isAdmin: true, isRealtor: true, isMetricsViewer: true, isTeamMember: true }]) {
      expect(ids(caps)).not.toContain('reclamos')
    }
  })

  it('stays with the internal tabs inside Admin for a dual-role admin', () => {
    const groups = getNavGroups({ ...base, isAdmin: true, isRealtor: true, showReclamos: true })
    expect(groups.find((g) => g.label === 'Admin')!.items.map((i) => i.id)).toContain('reclamos')
  })

  it('the area comes from the one access list; view-as never shows it', () => {
    expect(capabilitiesFor({ email: 'admin@oqupa.com' } as never).hasReclamosArea).toBe(true)
    expect(capabilitiesFor({ email: 'sarahwalkerdev@gmail.com' } as never).hasReclamosArea).toBe(false)
    const caps = { ...capabilitiesFor({ email: 'admin@oqupa.com' } as never), showReclamos: true }
    expect(effectiveCapabilities(caps, 'asOwner').hasReclamosArea).toBe(false)
    expect(effectiveCapabilities(caps, 'self').hasReclamosArea).toBe(true)
  })
})
