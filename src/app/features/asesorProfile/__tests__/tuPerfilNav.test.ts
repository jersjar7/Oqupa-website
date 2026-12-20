// PRO-16 — «Tu perfil y QR» in an independent asesor's side menu, right after Oportunidades (F49's sidebar).
import { describe, it, expect } from 'vitest'
import { getNavGroups } from '@/app/components/shell/navItems'
import type { Capabilities } from '@/app/components/shell/capabilities'

const realtor: Capabilities = { isAdmin: false, isRealtor: true, isMetricsViewer: false, isTeamMember: false, isMarketingMember: false }
const ids = (c: Capabilities) => getNavGroups(c).flatMap((g) => g.items).map((i) => i.id)

describe('side menu', () => {
  it('switch off: exactly as before', () => {
    expect(ids(realtor)).not.toContain('tuPerfil')
    expect(ids({ ...realtor, indepNegocio: { join: false } })).not.toContain('tuPerfil')
  })
  it('on: after Oportunidades, with the drawn label, leading to /app/perfil', () => {
    const c = { ...realtor, indepNegocio: { join: false }, showTuPerfil: true }
    const list = ids(c)
    expect(list.indexOf('tuPerfil')).toBe(list.indexOf('oportunidades') + 1)
    const item = getNavGroups(c).flatMap((g) => g.items).find((i) => i.id === 'tuPerfil')!
    expect(item.label).toBe('Tu perfil y QR')
    expect(item.to).toBe('/app/perfil')
  })
  it('a member never gets it (her page is Tu página y QR)', () => {
    expect(ids({ ...realtor, isMember: true, showTuPerfil: true })).not.toContain('tuPerfil')
  })
})
