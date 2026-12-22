// PRO-15 (F57 w-resumen-gratis) — the side menu of a Gratis inmobiliaria's
// administradora: Resumen, Propiedades, Grupos (lock), Analítica (lock),
// Equipo, Oportunidades, Tu página y QR, Plan. The locked pages are links (they
// open the locked Negocio page), unlike the independent asesor's inert ones.
import { describe, it, expect } from 'vitest'
import { getNavGroups } from '@/app/components/shell/navItems'
import type { Capabilities } from '@/app/components/shell/capabilities'

const admin: Capabilities = {
  isAdmin: false, isRealtor: true, isMetricsViewer: false, isTeamMember: false, isMarketingMember: false,
  isMember: true, negocioPages: { resumen: true }, showEquipo: true, showTuPagina: true, showPlan: true,
}
const gratis: Capabilities = { ...admin, gratisNegocio: true }
const ids = (c: Capabilities) => getNavGroups(c).flatMap((g) => g.items).map((i) => i.id)
const item = (c: Capabilities, id: string) => getNavGroups(c).flatMap((g) => g.items).find((i) => i.id === id)

describe('Gratis inmobiliaria side menu', () => {
  it('draws the pages in the drawn order, the rest after', () => {
    expect(ids(gratis).slice(0, 8)).toEqual(['resumen', 'propiedades', 'grupos', 'analitica', 'equipoInm', 'oportunidades', 'tuPagina', 'plan'])
  })
  it('Grupos and Analítica are locked links to their own addresses', () => {
    for (const [id, to] of [['grupos', '/app/grupos'], ['analitica', '/app/analitica']] as const) {
      const it_ = item(gratis, id)!
      expect(it_.locked).toBe(true)
      expect(it_.planLock).toBe(true)
      expect(it_.inert).toBeFalsy()
      expect(it_.to).toBe(to)
    }
    expect(item(gratis, 'analitica')!.beta).toBeFalsy()
  })
  it('Grupos is added even while the groups switch leaves it out, and shown once when it is on', () => {
    expect(ids(gratis).filter((i) => i === 'grupos')).toHaveLength(1)
    const withGroups = { ...gratis, negocioPages: { resumen: true, groups: true } }
    expect(ids(withGroups).filter((i) => i === 'grupos')).toHaveLength(1)
    expect(item(withGroups, 'grupos')!.planLock).toBe(true)
  })
  it('Resumen, Propiedades, Equipo and Plan are not locked', () => {
    for (const id of ['resumen', 'propiedades', 'equipoInm', 'oportunidades', 'tuPagina', 'plan']) expect(item(gratis, id)!.locked).toBeFalsy()
  })
  it('without the flag (a Negocio inmobiliaria, or the switch off) nothing changes', () => {
    expect(ids(admin)).toEqual(ids({ ...admin, gratisNegocio: false }))
    expect(item(admin, 'analitica')?.planLock).toBeFalsy()
    expect(item(admin, 'grupos')).toBeUndefined()
  })
  it('an asesor member (not administradora) is not given the flag by the shell, and the menu ignores it without membership', () => {
    const notMember = { ...gratis, isMember: false, negocioPages: null }
    expect(item(notMember, 'analitica')?.planLock).toBeFalsy()
  })
})
