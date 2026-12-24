import { describe, it, expect } from 'vitest'
import { getNavGroups, getMobileNavItems, negocioMenuItems, type NavItem } from '../navItems'
import type { Capabilities } from '../capabilities'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const noCaps: Capabilities = {
  isAdmin: false,
  isRealtor: false,
  isMetricsViewer: false,
  isTeamMember: false,
  isMarketingMember: false,
}

const realtorOnly: Capabilities = { ...noCaps, isRealtor: true }
const adminOnly: Capabilities = { ...noCaps, isAdmin: true }
const adminAndRealtor: Capabilities = { ...noCaps, isAdmin: true, isRealtor: true }
const metricsViewer: Capabilities = { ...noCaps, isMetricsViewer: true }
const teamMember: Capabilities = { ...noCaps, isTeamMember: true }
const marketingMember: Capabilities = { ...noCaps, isMarketingMember: true }

function flatItems(caps: Capabilities): NavItem[] {
  return getNavGroups(caps).flatMap((g) => g.items)
}

function itemIds(items: NavItem[]): string[] {
  return items.map((i) => i.id)
}

// ---------------------------------------------------------------------------
// getNavGroups — structure & inclusion
// ---------------------------------------------------------------------------
describe('getNavGroups', () => {
  describe('plain owner (no special caps)', () => {
    it('returns a single group with no label', () => {
      const groups = getNavGroups(noCaps)
      expect(groups).toHaveLength(1)
      expect(groups[0]!.label).toBeUndefined()
    })

    it('includes dashboard, misAnuncios, misListas, pagos, miPerfil', () => {
      const ids = itemIds(flatItems(noCaps))
      expect(ids).toContain('dashboard')
      expect(ids).toContain('misAnuncios')
      expect(ids).toContain('misListas')
      expect(ids).toContain('pagos')
      expect(ids).toContain('miPerfil')
    })

    it('does not include admin-only items', () => {
      const ids = itemIds(flatItems(noCaps))
      expect(ids).not.toContain('aplicaciones')
      expect(ids).not.toContain('oportunidades')
    })

    it('does not include internal staff tabs', () => {
      const ids = itemIds(flatItems(noCaps))
      expect(ids).not.toContain('numeros')
      expect(ids).not.toContain('equipo')
      expect(ids).not.toContain('contenido')
    })
  })

  describe('realtor only', () => {
    it('returns a single flat group', () => {
      const groups = getNavGroups(realtorOnly)
      expect(groups).toHaveLength(1)
    })

    it('includes oportunidades and miRegistroAgente', () => {
      const ids = itemIds(flatItems(realtorOnly))
      expect(ids).toContain('oportunidades')
      expect(ids).toContain('miRegistroAgente')
    })

    it('does not include aplicaciones', () => {
      const ids = itemIds(flatItems(realtorOnly))
      expect(ids).not.toContain('aplicaciones')
    })
  })

  describe('admin only', () => {
    it('returns a single flat group', () => {
      const groups = getNavGroups(adminOnly)
      expect(groups).toHaveLength(1)
    })

    it('includes aplicaciones', () => {
      const ids = itemIds(flatItems(adminOnly))
      expect(ids).toContain('aplicaciones')
    })

    it('does not include oportunidades or miRegistroAgente', () => {
      const ids = itemIds(flatItems(adminOnly))
      expect(ids).not.toContain('oportunidades')
      expect(ids).not.toContain('miRegistroAgente')
    })
  })

  describe('admin + realtor (dual role)', () => {
    it('returns three groups with labels', () => {
      const groups = getNavGroups(adminAndRealtor)
      expect(groups).toHaveLength(3)
      const labels = groups.map((g) => g.label)
      expect(labels).toContain('Principal')
      expect(labels).toContain('Asesor')
      expect(labels).toContain('Admin')
    })

    it('puts aplicaciones in the Admin group', () => {
      const groups = getNavGroups(adminAndRealtor)
      const adminGroup = groups.find((g) => g.label === 'Admin')!
      expect(itemIds(adminGroup.items)).toContain('aplicaciones')
    })

    it('puts oportunidades in the Asesor group', () => {
      const groups = getNavGroups(adminAndRealtor)
      const agenteGroup = groups.find((g) => g.label === 'Asesor')!
      expect(itemIds(agenteGroup.items)).toContain('oportunidades')
    })
  })

  describe('internal staff tabs', () => {
    it('adds equipo tab for a team member', () => {
      const ids = itemIds(flatItems(teamMember))
      expect(ids).toContain('equipo')
    })

    it('adds contenido tab for a marketing member', () => {
      const ids = itemIds(flatItems(marketingMember))
      expect(ids).toContain('contenido')
    })

    it('adds numeros tab for a metrics viewer', () => {
      const ids = itemIds(flatItems(metricsViewer))
      expect(ids).toContain('numeros')
    })

    it('adds all internal tabs for admin with all access', () => {
      const allCaps: Capabilities = {
        isAdmin: true,
        isRealtor: false,
        isMetricsViewer: true,
        isTeamMember: true,
        isMarketingMember: true,
      }
      const ids = itemIds(flatItems(allCaps))
      expect(ids).toContain('equipo')
      expect(ids).toContain('contenido')
      expect(ids).toContain('numeros')
    })
  })

  describe('every item has required fields', () => {
    it('all items have id, label, to, and icon', () => {
      for (const caps of [noCaps, realtorOnly, adminOnly, adminAndRealtor]) {
        for (const item of flatItems(caps)) {
          expect(item.id).toBeTruthy()
          expect(item.label).toBeTruthy()
          expect(item.to).toBeTruthy()
          expect(item.icon).toBeDefined()
        }
      }
    })
  })
})

// ---------------------------------------------------------------------------
// getMobileNavItems — max 5 tabs, always ends with miPerfil
// ---------------------------------------------------------------------------
describe('getMobileNavItems', () => {
  it('returns at most 5 items', () => {
    for (const caps of [noCaps, realtorOnly, adminOnly, adminAndRealtor]) {
      expect(getMobileNavItems(caps).length).toBeLessThanOrEqual(5)
    }
  })

  it('always ends with miPerfil', () => {
    for (const caps of [noCaps, realtorOnly, adminOnly, adminAndRealtor]) {
      const items = getMobileNavItems(caps)
      expect(items[items.length - 1]!.id).toBe('miPerfil')
    }
  })

  it('always starts with dashboard', () => {
    for (const caps of [noCaps, realtorOnly, adminOnly, adminAndRealtor]) {
      const items = getMobileNavItems(caps)
      expect(items[0]!.id).toBe('dashboard')
    }
  })

  it('includes oportunidades for realtor', () => {
    const items = getMobileNavItems(realtorOnly)
    expect(itemIds(items)).toContain('oportunidades')
  })

  it('includes aplicaciones for admin', () => {
    const items = getMobileNavItems(adminOnly)
    expect(itemIds(items)).toContain('aplicaciones')
  })

  it('includes both oportunidades and aplicaciones for admin+realtor within 5 items', () => {
    const items = getMobileNavItems(adminAndRealtor)
    const ids = itemIds(items)
    expect(ids).toContain('oportunidades')
    expect(ids).toContain('aplicaciones')
    expect(items.length).toBeLessThanOrEqual(5)
  })

  it('slots in internal tabs for a team member, trimmed to 5', () => {
    const caps: Capabilities = { ...noCaps, isTeamMember: true }
    const items = getMobileNavItems(caps)
    expect(items.length).toBeLessThanOrEqual(5)
    expect(itemIds(items)).toContain('equipo')
  })

  it('returns plain owner tabs when no special caps', () => {
    const items = getMobileNavItems(noCaps)
    const ids = itemIds(items)
    expect(ids).toContain('dashboard')
    expect(ids).toContain('misAnuncios')
    expect(ids).toContain('miPerfil')
  })
})

// F-03b: Actividad appears in the sidebar only when the `activityList`
// website switch is on (off on production: missing = off).
describe('Actividad (F-03b, behind the activityList switch)', () => {
  it('is not in the sidebar while the switch is off', () => {
    expect(itemIds(flatItems(noCaps))).not.toContain('actividad')
    expect(itemIds(flatItems({ ...adminAndRealtor, showActivity: false }))).not.toContain('actividad')
  })
  it('follows Mis propiedades for every role when the switch is on', () => {
    for (const caps of [noCaps, realtorOnly, adminOnly, adminAndRealtor]) {
      const ids = itemIds(flatItems({ ...caps, showActivity: true }))
      expect(ids.indexOf('actividad')).toBe(ids.indexOf('misAnuncios') + 1)
    }
  })
  it('points at /app/actividad', () => {
    const item = flatItems({ ...noCaps, showActivity: true }).find((i) => i.id === 'actividad')
    expect(item?.to).toBe('/app/actividad')
    expect(item?.label).toBe('Actividad')
  })
  it('stays out of the five phone tabs', () => {
    expect(itemIds(getMobileNavItems({ ...noCaps, showActivity: true }))).not.toContain('actividad')
  })
})

// LEAD-07: Visitas (Contactos today) appears only for a signed-in person while
// the `leads` server switch is on (showVisitas, read in DashboardShell).
describe('Visitas (LEAD-07, behind the leads switch)', () => {
  const allRoles = [noCaps, realtorOnly, adminOnly, adminAndRealtor]
  it('is nowhere while the switch is off', () => {
    for (const caps of allRoles) {
      expect(itemIds(flatItems(caps))).not.toContain('visitas')
      expect(itemIds(flatItems({ ...caps, showVisitas: false }))).not.toContain('visitas')
      expect(itemIds(getMobileNavItems({ ...caps, showVisitas: false }))).not.toContain('visitas')
    }
  })
  it('sits just before Guardados in the sidebar for every role', () => {
    for (const caps of allRoles) {
      const ids = itemIds(flatItems({ ...caps, showVisitas: true }))
      expect(ids).toContain('visitas')
      expect(ids.indexOf('visitas')).toBe(ids.indexOf('misListas') - 1)
    }
  })
  it('points at /app/visitas, labelled Visitas', () => {
    const item = flatItems({ ...noCaps, showVisitas: true }).find((i) => i.id === 'visitas')
    expect(item?.to).toBe('/app/visitas')
    expect(item?.label).toBe('Visitas')
  })
  it('is the phone tab just before Mi perfil, still five tabs at most', () => {
    for (const caps of [...allRoles, teamMember, { ...noCaps, isTeamMember: true, isMetricsViewer: true }]) {
      const items = getMobileNavItems({ ...caps, showVisitas: true })
      const ids = itemIds(items)
      expect(ids).toContain('visitas')
      expect(ids.indexOf('visitas')).toBe(ids.length - 2)
      expect(items.length).toBeLessThanOrEqual(5)
      expect(ids[0]).toBe('dashboard')
      expect(ids[ids.length - 1]).toBe('miPerfil')
      // Only the slot it takes changes.
      const without = itemIds(getMobileNavItems(caps))
      expect(ids.filter((id) => id !== 'visitas')).toEqual(without.filter((_, i) => i !== without.length - 2))
    }
  })
  it('works beside Actividad', () => {
    const ids = itemIds(flatItems({ ...noCaps, showActivity: true, showVisitas: true }))
    expect(ids.indexOf('actividad')).toBe(ids.indexOf('misAnuncios') + 1)
    expect(ids.indexOf('visitas')).toBe(ids.indexOf('misListas') - 1)
  })
})

// ASI-04: Asistente (Reportes) for asesores while the `asistente` switch is on
// (showAsistente, read in DashboardShell), right after Oportunidades.
describe('getNavGroups — Asistente (ASI-04)', () => {
  it('right after Oportunidades, for an asesor and an admin-asesor', () => {
    for (const caps of [realtorOnly, adminAndRealtor]) {
      const ids = itemIds(flatItems({ ...caps, showAsistente: true }))
      expect(ids[ids.indexOf('oportunidades') + 1]).toBe('asistente')
    }
    const item = flatItems({ ...realtorOnly, showAsistente: true }).find((i) => i.id === 'asistente')
    expect(item).toMatchObject({ label: 'Asistente', to: '/app/asistente' }) // ASI-12: Mi asistente first; Reportes is its second tab
    // ASI-11: also lit during her set-up (/app/asistente/configurar).
    expect(item?.section).toBe('/app/asistente')
  })

  it('never while the switch is off, and not in the phone tabs (five places only)', () => {
    expect(itemIds(flatItems({ ...realtorOnly, showAsistente: false }))).not.toContain('asistente')
    expect(itemIds(getMobileNavItems({ ...realtorOnly, showAsistente: true }))).not.toContain('asistente')
  })
})

// NEG-17: Equipo for an inmobiliaria's admin while membershipJoin is on.
describe('NEG-17 — Equipo', () => {
  it('a member admin with Equipo on: right after Propiedades', () => {
    const ids = itemIds(flatItems({ ...realtorOnly, isMember: true, negocioPages: { resumen: true }, showEquipo: true }))
    expect(ids.indexOf('equipoInm')).toBe(ids.indexOf('propiedades') + 1)
  })
  it('after Actividad when it shows', () => {
    const ids = itemIds(flatItems({ ...realtorOnly, isMember: true, negocioPages: { resumen: true }, showEquipo: true, showActivity: true }))
    expect(ids.indexOf('equipoInm')).toBe(ids.indexOf('actividad') + 1)
  })
  it('not a member, or Equipo off: absent', () => {
    expect(itemIds(flatItems({ ...realtorOnly, showEquipo: true }))).not.toContain('equipoInm')
    expect(itemIds(flatItems({ ...realtorOnly, isMember: true }))).not.toContain('equipoInm')
  })
  it('goes to the inmobiliaria\'s Equipo, never the internal board', () => {
    const it0 = flatItems({ ...realtorOnly, isMember: true, showEquipo: true }).find((i) => i.id === 'equipoInm')
    expect(it0?.to).toBe('/app/inmobiliaria/equipo')
  })
})

// NEG-22: Tu página y QR for an inmobiliaria's admin while her page's switches are on.
describe('NEG-22 — Tu página y QR', () => {
  it('an admin: right after Oportunidades (concept F27), to /app/pagina', () => {
    const items = flatItems({ ...realtorOnly, isMember: true, negocioPages: { resumen: true }, showEquipo: true, showTuPagina: true })
    const ids = itemIds(items)
    expect(ids.indexOf('tuPagina')).toBe(ids.indexOf('oportunidades') + 1)
    expect(items.find((i) => i.id === 'tuPagina')).toMatchObject({ label: 'Tu página y QR', to: '/app/pagina' })
  })
  it('not a member, or the page off: absent', () => {
    expect(itemIds(flatItems({ ...realtorOnly, showTuPagina: true }))).not.toContain('tuPagina')
    expect(itemIds(flatItems({ ...realtorOnly, isMember: true }))).not.toContain('tuPagina')
  })
})

// NEG-37: Grupos for an inmobiliaria's admin while listingGroups is on (concept sidebar: after Propiedades).
describe('NEG-37 — Grupos', () => {
  it('an admin with groups on: right after Propiedades, to /app/grupos; Equipo after it', () => {
    const items = flatItems({ ...realtorOnly, isMember: true, negocioPages: { resumen: true, groups: true }, showEquipo: true })
    const ids = itemIds(items)
    expect(ids.indexOf('grupos')).toBe(ids.indexOf('propiedades') + 1)
    expect(ids.indexOf('equipoInm')).toBe(ids.indexOf('grupos') + 1)
    expect(items.find((i) => i.id === 'grupos')).toMatchObject({ label: 'Grupos', to: '/app/grupos' })
  })
  it('groups off, not a member, or her pages off: absent — the sidebar as before', () => {
    expect(itemIds(flatItems({ ...realtorOnly, isMember: true, negocioPages: { resumen: true, groups: false } }))).not.toContain('grupos')
    expect(itemIds(flatItems({ ...realtorOnly, isMember: true, negocioPages: { resumen: true } }))).not.toContain('grupos')
    expect(itemIds(flatItems({ ...realtorOnly, isMember: true }))).not.toContain('grupos')
    expect(itemIds(flatItems({ ...realtorOnly, negocioPages: { resumen: true, groups: true } }))).not.toContain('grupos')
  })
  it('never in the phone tabs (five places only)', () => {
    const tabs = getMobileNavItems({ ...realtorOnly, isMember: true, negocioPages: { resumen: true, groups: true } })
    expect(itemIds(tabs)).not.toContain('grupos')
    expect(tabs).toHaveLength(getMobileNavItems({ ...realtorOnly, isMember: true, negocioPages: { resumen: true } }).length)
  })
})

// Batch 4 (H4 w-props-lapsed, L78 m-w-negocio).
describe('batch 4 — the plan ended; the inmobiliaria\'s list on a phone', () => {
  const admin: Capabilities = { ...realtorOnly, isMember: true, negocioPages: { resumen: true, groups: true }, showEquipo: true, showTuPagina: true }
  it('the plan ended: Grupos, Analítica and Equipo show a lock; nothing else does', () => {
    const items = flatItems({ ...admin, negocioPages: { resumen: true, groups: true, lapsed: true } })
    expect(items.filter((i) => i.locked).map((i) => i.id).sort()).toEqual(['analitica', 'equipoInm', 'grupos'])
  })
  it('on Negocio, or no plan read: no lock', () => {
    expect(flatItems(admin).some((i) => i.locked)).toBe(false)
  })
  it('the phone list: the business pages in the drawn order (L78), and nothing else', () => {
    const list = itemIds(negocioMenuItems(admin))
    expect(list).toEqual(['resumen', 'propiedades', 'grupos', 'analitica', 'equipoInm', 'oportunidades', 'tuPagina'])
    for (const id of ['misListas', 'pagos', 'miPerfil', 'dashboard']) expect(list).not.toContain(id)
  })
  it('the locks carry to the phone list', () => {
    expect(negocioMenuItems({ ...admin, negocioPages: { resumen: true, groups: true, lapsed: true } }).filter((i) => i.locked).map((i) => i.id).sort()).toEqual(['analitica', 'equipoInm', 'grupos'])
  })
  it('not a member: an empty list', () => {
    expect(negocioMenuItems(realtorOnly)).toEqual([])
  })
})

// ASI-18 (J42): an admin who is not an asesor — Asistente after Oportunidades, locked until her team has it.
describe('ASI-18 — Asistente for an admin who is not an asesor', () => {
  const admin = { ...realtorOnly, isRealtor: false, isMember: true, negocioPages: { resumen: true }, showEquipo: true }
  it('locked: a link with a lock, right after Oportunidades when the menu has it', () => {
    const items = flatItems({ ...adminAndRealtor, asistenteAdmin: 'locked' as const, showAsistente: false })
    const ids = itemIds(items)
    expect(ids[ids.indexOf('oportunidades') + 1]).toBe('asistente')
    expect(items.find((i) => i.id === 'asistente')).toMatchObject({ to: '/app/asistente', locked: true, planLock: true })
  })
  it('open: the same place, no lock', () => {
    const item = flatItems({ ...adminAndRealtor, asistenteAdmin: 'open' as const, showAsistente: false }).find((i) => i.id === 'asistente')
    expect(item?.locked).toBeUndefined()
  })
  it('never for an asesor who already has it, nor without the flag', () => {
    const ids = itemIds(flatItems({ ...adminAndRealtor, asistenteAdmin: 'locked' as const, showAsistente: true }))
    expect(ids.filter((i) => i === 'asistente')).toHaveLength(1)
    expect(itemIds(flatItems({ ...admin }))).not.toContain('asistente')
  })
})

describe('STU-WEB-REQ: Estudio IA in the side menu', () => {
  const member: Capabilities = { ...noCaps, isRealtor: true, isMember: true, negocioPages: { resumen: true, groups: true } }
  it('is absent until its switches are on', () => {
    expect(itemIds(flatItems(member))).not.toContain('estudio')
  })
  it('sits right after Analítica (concept w-ea-crear) and points at /app/estudio', () => {
    const ids = itemIds(flatItems({ ...member, showEstudio: true }))
    expect(ids[ids.indexOf('analitica') + 1]).toBe('estudio')
    expect(flatItems({ ...member, showEstudio: true }).find((i) => i.id === 'estudio')?.to).toBe('/app/estudio')
  })
  it('an independent asesor gets it too, and the phone list of business pages follows the same place', () => {
    expect(itemIds(flatItems({ ...realtorOnly, showEstudio: true }))).toContain('estudio')
    expect(itemIds(negocioMenuItems({ ...member, showEstudio: true }))).toContain('estudio')
  })
})
