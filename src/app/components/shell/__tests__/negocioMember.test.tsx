// @vitest-environment jsdom
//
// NEG-13 (ADR-086, ADR-082): a member of an inmobiliaria publishes only under
// it, so she has no Mis propiedades — not in the side menu, not in the phone
// tabs. The side menu's top names her inmobiliaria and her role and is not a
// button.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { getNavGroups, getMobileNavItems } from '../navItems'
import type { Capabilities } from '../capabilities'
import Sidebar from '../Sidebar'

afterEach(cleanup)

const base: Capabilities = { isAdmin: false, isRealtor: false, isMetricsViewer: false, isTeamMember: false, isMarketingMember: false }
const ids = (c: Capabilities) => getNavGroups(c).flatMap((g) => g.items.map((i) => i.id))

describe('a member has no Mis propiedades', () => {
  it.each([
    ['asesor member', { ...base, isRealtor: true, isMember: true }],
    ['member not verified as asesor', { ...base, isMember: true }],
    ['member who is also Oqupa staff', { ...base, isAdmin: true, isRealtor: true, isMember: true }],
    ['member with Actividad on', { ...base, isRealtor: true, isMember: true, showActivity: true }],
  ])('%s: no Mis propiedades in the side menu or the tabs', (_n, caps) => {
    expect(ids(caps)).not.toContain('misAnuncios')
    expect(getMobileNavItems(caps).map((i) => i.id)).not.toContain('misAnuncios')
  })

  it('the phone tabs still hold five', () => {
    expect(getMobileNavItems({ ...base, isRealtor: true, isMember: true })).toHaveLength(5)
    expect(getMobileNavItems({ ...base, isMember: true })).toHaveLength(5)
  })

  it('everyone else keeps Mis propiedades (an independent asesor, a dueño)', () => {
    expect(ids({ ...base, isRealtor: true })).toContain('misAnuncios')
    expect(ids(base)).toContain('misAnuncios')
  })
})

describe('Sidebar header', () => {
  const props = { caps: base, userName: 'Carla Zapata', roleLabel: 'Agente', onLogout: () => {} }
  it('names the inmobiliaria and the role, and is not a button', () => {
    render(<MemoryRouter><Sidebar {...props} header={{ name: 'Sol del Norte', role: 'Administrador', personal: false }} /></MemoryRouter>)
    const nav = screen.getByRole('complementary', { name: 'Navegación principal' })
    expect(nav.textContent).toContain('Sol del Norte')
    expect(nav.textContent).toContain('Administrador')
    expect(screen.queryByRole('button', { name: /Sol del Norte/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Sol del Norte/ })).toBeNull()
  })
  it('a person with no Negocio gets no header', () => {
    render(<MemoryRouter><Sidebar {...props} /></MemoryRouter>)
    expect(screen.queryByText('Sol del Norte')).toBeNull()
  })
})
