// @vitest-environment jsdom
// ACC-03 — the way in: "Crear mi inmobiliaria" on Mi perfil, only while the
// commandGateway, inmobiliarias and inmobiliariaCreate switches are all on.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
  useCapabilitySwitchState: (name: string) => state.switches[name] === true,
}))

import CrearInmobiliariaLink from '../CrearInmobiliariaLink'

const renderLink = () => render(<MemoryRouter><CrearInmobiliariaLink /></MemoryRouter>)

beforeEach(() => {
  state.switches = { commandGateway: true, inmobiliarias: true, inmobiliariaCreate: true }
})

describe('CrearInmobiliariaLink', () => {
  it('all three switches on: links to the create page, saying where the person came from', () => {
    renderLink()
    const link = screen.getByRole('link', { name: /Crear mi inmobiliaria/ })
    expect(link.getAttribute('href')).toBe('/app/inmobiliaria/crear')
  })

  it.each(['commandGateway', 'inmobiliarias', 'inmobiliariaCreate'])('%s off: nothing', (name) => {
    state.switches[name] = false
    const { container } = renderLink()
    expect(container.innerHTML).toBe('')
  })
})
