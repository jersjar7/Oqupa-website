// PRO-14 (F45 w-resumen-indep) — an independent asesor's side menu while
// `webNegocioFree` is on: Resumen, Propiedades, Grupos and Analítica locked,
// Oportunidades — no Equipo (a team is an inmobiliaria). Off: as before.
import { describe, it, expect } from 'vitest'
import { getMobileNavItems, getNavGroups } from '@/app/components/shell/navItems'
import type { Capabilities } from '@/app/components/shell/capabilities'

const realtor: Capabilities = { isAdmin: false, isRealtor: true, isMetricsViewer: false, isTeamMember: false, isMarketingMember: false }
const indep: Capabilities = { ...realtor, indepNegocio: { join: false } }
const ids = (c: Capabilities) => getNavGroups(c).flatMap((g) => g.items).map((i) => i.id)
const item = (c: Capabilities, id: string) => getNavGroups(c).flatMap((g) => g.items).find((i) => i.id === id)

describe('independent asesor side menu', () => {
  it('switch off: exactly as before', () => {
    expect(ids(realtor)).toEqual(['dashboard', 'oportunidades', 'misAnuncios', 'analitica', 'misListas', 'pagos', 'miRegistroAgente', 'miPerfil'])
  })
  it('on: the drawn pages first, in the drawn order, the rest after', () => {
    expect(ids(indep)).toEqual(['resumen', 'propiedades', 'grupos', 'analitica', 'oportunidades', 'misListas', 'pagos', 'miRegistroAgente', 'miPerfil'])
  })
  it('Grupos and Analítica are shown locked and lead nowhere until the plan page exists', () => {
    for (const id of ['grupos', 'analitica']) {
      const it_ = item(indep, id)!
      expect(it_.locked).toBe(true)
      expect(it_.inert).toBe(true)
      expect(it_.beta).toBeFalsy()
    }
    expect(item(indep, 'resumen')!.to).toBe('/app')
    expect(item(indep, 'propiedades')!.to).toBe('/app/listings')
  })
  it('no Equipo and no Tu página y QR, even with their switches on', () => {
    const c = { ...indep, showEquipo: true, showTuPagina: true }
    expect(ids(c)).not.toContain('equipoInm')
    expect(ids(c)).not.toContain('tuPagina')
  })
  it('Actividad, Visitas and Asistente keep their places after the drawn pages', () => {
    const c = { ...indep, showActivity: true, showVisitas: true, showAsistente: true }
    expect(ids(c)).toEqual(['resumen', 'propiedades', 'grupos', 'analitica', 'oportunidades', 'asistente', 'actividad', 'visitas', 'misListas', 'pagos', 'miRegistroAgente', 'miPerfil'])
  })
  it('a member is never treated as independent', () => {
    const c = { ...indep, isMember: true, negocioPages: { resumen: true } }
    expect(ids(c)).not.toContain('grupos')
    expect(item(c, 'analitica')?.locked).toBeFalsy()
  })
  it('phone tabs: Resumen and Propiedades take their places, nothing locked there', () => {
    expect(getMobileNavItems(indep).map((i) => i.id)).toEqual(['resumen', 'oportunidades', 'propiedades', 'misListas', 'miPerfil'])
    expect(getMobileNavItems(realtor).map((i) => i.id)).toEqual(['dashboard', 'oportunidades', 'misAnuncios', 'misListas', 'miPerfil'])
  })
})
