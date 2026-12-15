// PUB-28: the Equipo Oqupa tab — anyone with a team area, while opsQueues is on.
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: null, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/components/ui', () => ({ Spinner: () => null }))
vi.mock('react-router-dom', () => ({ Navigate: () => null }))
import { getNavGroups } from '@/app/components/shell/navItems'
import { capabilitiesFor, effectiveCapabilities, type Capabilities } from '@/app/components/shell/capabilities'

const base: Capabilities = { isAdmin: false, isRealtor: false, isMetricsViewer: false, isTeamMember: false, isMarketingMember: false }
const ids = (caps: Capabilities) => getNavGroups(caps).flatMap((g) => g.items).map((i) => i.id)

describe('the Equipo Oqupa tab', () => {
  it('shows when showEquipoOqupa is set, pointing at Hoy', () => {
    const item = getNavGroups({ ...base, showEquipoOqupa: true }).flatMap((g) => g.items).find((i) => i.id === 'equipoOqupa')
    expect(item).toMatchObject({ label: 'Equipo Oqupa', to: '/app/equipo-oqupa' })
  })

  it('is absent otherwise', () => {
    expect(ids({ ...base, isAdmin: true, isTeamMember: true, hasTeamArea: true })).not.toContain('equipoOqupa')
  })

  it('a team area comes from the one access list; view-as never shows it', () => {
    expect(capabilitiesFor({ email: 'admin@oqupa.com' } as never).hasTeamArea).toBe(true)
    expect(capabilitiesFor({ email: 'bbarba@oqupa.com' } as never).hasTeamArea).toBe(true)
    expect(capabilitiesFor({ email: 'sarahwalkerdev@gmail.com' } as never).hasTeamArea).toBe(false)
    const caps = capabilitiesFor({ email: 'admin@oqupa.com' } as never)
    expect(effectiveCapabilities(caps, 'asOwner').hasTeamArea).toBe(false)
    expect(effectiveCapabilities(caps, 'self').hasTeamArea).toBe(true)
  })
})
