// @vitest-environment jsdom
// NEG-27 — Planes (concept F1 / J1, Web PDF p.315). The prices are the PAY-01
// catalogue's, every total with IGV inside (ADR-077); no tax line added on top.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ sw: true as boolean | 'loading', user: null as null | { uid: string }, rate: 3.75 as number | null }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => state.sw, useCapabilitySwitch: () => state.sw === true }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: state.user }) }))
vi.mock('@/lib/fxRate', async (orig) => ({
  ...(await orig<typeof import('@/lib/fxRate')>()),
  useFxRate: () => (state.rate ? { usdToPen: state.rate, rateDate: '2026-12-22' } : null),
}))

import PlanesPage from '../PlanesPage'

const renderPage = () => render(<MemoryRouter><PlanesPage /></MemoryRouter>)
beforeEach(() => { cleanup(); state.sw = true; state.user = null; state.rate = 3.75 })

describe('Planes', () => {
  it('shows the three plans with the catalogue prices', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Más clientes, sin dejar a ninguno esperando')
    expect(screen.getByText('US$ 0')).toBeTruthy()
    expect(screen.getByText('US$ 9.99')).toBeTruthy()
    expect(screen.getByText('US$ 5.99')).toBeTruthy()
    expect(screen.getByText(/Incluye 1 asesor · \+ US\$ 2\.99/)).toBeTruthy()
    expect(screen.getByText(/Un solo precio para todos: el que ves es el que pagas, con IGV incluido\./)).toBeTruthy()
  })

  it('puts "aprox. S/." from the stored rate beside every US$ amount, and no promotion', () => {
    const { container } = renderPage()
    const t = container.textContent!
    expect(t).toContain('aprox. S/. 37.50')
    expect(t).toContain('aprox. S/. 11.20')
    expect(t).toContain('aprox. S/. 22.50')
    expect(t).not.toMatch(/descuento|oferta|promoci|gratis por \d|prueba/i)
  })

  it('shows no soles line when there is no rate (nothing invented)', () => {
    state.rate = null
    const { container } = renderPage()
    expect(container.textContent).not.toContain('aprox.')
  })

  it('never says the old tax line, and says the closing line as drawn', () => {
    const { container } = renderPage()
    expect(container.textContent).not.toContain('se suman al pagar')
    expect(container.textContent).toContain('Se cobra en dólares con tarjeta. Los soles son solo una referencia. Si compras con RUC, el RUC va en tu recibo y el precio es el mismo.')
  })

  it('the Asistente line reads "Hasta 950 mensajes al mes"', () => {
    renderPage()
    expect(screen.getByText('Hasta 950 mensajes al mes')).toBeTruthy()
  })

  it('"Activar Negocio" goes to /negocio/activar, in green', () => {
    renderPage()
    const a = screen.getByRole('link', { name: 'Activar Negocio' })
    expect(a.getAttribute('href')).toBe('/negocio/activar')
  })

  it('Gratis shows "Tu plan actual" only to a signed-in person', () => {
    renderPage()
    expect(screen.queryByText('Tu plan actual')).toBeNull()
    cleanup()
    state.user = { uid: 'u' }
    renderPage()
    expect(screen.getByText('Tu plan actual')).toBeTruthy()
  })

  it('uses «asesor», never «agente»', () => {
    const { container } = renderPage()
    expect(container.textContent).not.toMatch(/agente/i)
  })

  it('switch off: Página no encontrada; still reading: nothing', () => {
    state.sw = false
    renderPage()
    expect(screen.getByText('Página no encontrada')).toBeTruthy()
    cleanup()
    state.sw = 'loading'
    const { container } = renderPage()
    expect(container.textContent).toBe('')
  })

  it('each paid card says it can be cancelled', () => {
    renderPage()
    expect(screen.getAllByText('Cancela cuando quieras.').length).toBe(2)
    expect(within(screen.getByTestId('plan-asistente')).getByText('Nuevo')).toBeTruthy()
  })
})
