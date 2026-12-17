// @vitest-environment jsdom
// PLN-03 — the Resumen of an inmobiliaria without titular (F79
// w-resumen-notitular) and the heir's «Terminar de aceptar» (F80 w-resumen-heir).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'lucia' } }) }))
const svc = vi.hoisted(() => ({ status: vi.fn() }))
vi.mock('../closeService', async (orig) => ({
  ...(await orig<typeof import('../closeService')>()),
  readInmStatus: (...a: unknown[]) => svc.status(...a),
}))
const ho = vi.hoisted(() => ({ preview: vi.fn() }))
vi.mock('@/app/features/titular/titularHandoverService', () => ({ previewHandover: () => ho.preview() }))
import SinTitularBanner from '../SinTitularBanner'

const ON = { inmobiliarias: true, titularExit: true }
const r = () => render(<MemoryRouter><SinTitularBanner inmId="inmS" inmName="Sol del Norte" /></MemoryRouter>)

beforeEach(() => {
  state.switches = { ...ON }
  svc.status.mockReset(); ho.preview.mockReset(); sessionStorage.clear()
  svc.status.mockResolvedValue('active')
  ho.preview.mockResolvedValue({ status: 'refused', message: 'No tienes ninguna entrega pendiente.' })
})

describe('SinTitularBanner', () => {
  it('off: nothing is read, nothing shown', () => {
    state.switches = { inmobiliarias: true }
    r()
    expect(svc.status).not.toHaveBeenCalled()
    expect(ho.preview).not.toHaveBeenCalled()
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('an open inmobiliaria with its titular: nothing', async () => {
    r()
    await new Promise((res) => setTimeout(res, 0))
    expect(svc.status).toHaveBeenCalledWith('inmS')
    expect(screen.queryByText(/no tiene titular/)).toBeNull()
  })

  it('without titular: the drawn notice and «Soy representante legal» to Oqupa\'s review (F79)', async () => {
    svc.status.mockResolvedValue('sin_titular')
    r()
    await screen.findByText('Sol del Norte no tiene titular')
    expect(screen.getByText('Su titular eliminó su cuenta. Todo sigue funcionando, pero nadie puede unirse y el plan no se renovará. Oqupa le escribió al equipo.')).toBeTruthy()
    expect(screen.getByText('Oqupa revisa tus documentos y te escribe.')).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Soy representante legal' })
    expect(link.getAttribute('href')).toBe(`mailto:admin@oqupa.com?subject=${encodeURIComponent('Soy representante legal de Sol del Norte')}`)
  })

  it('the heir: «Terminar de aceptar» opens her hand-over (F80)', async () => {
    ho.preview.mockResolvedValue({ status: 'ok', inmName: 'Sol del Norte', fromName: 'Carla Zapata', deleteAt: Date.UTC(2026, 11, 18, 15), needsRuc: true })
    r()
    await screen.findByText('Carla Zapata eliminará su cuenta el 18 de diciembre')
    expect(screen.getByText('Carla te eligió como titular.')).toBeTruthy()
    expect(screen.getByText('Al aceptar, lo eres.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Terminar de aceptar' }).getAttribute('href')).toBe('/app/titular')
    expect(screen.queryByRole('link', { name: 'Soy representante legal' })).toBeNull()
  })

  it('a hand-over for another inmobiliaria is not shown here', async () => {
    ho.preview.mockResolvedValue({ status: 'ok', inmName: 'Casa Piura', fromName: 'Carla Zapata', deleteAt: null, needsRuc: false })
    r()
    await new Promise((res) => setTimeout(res, 0))
    expect(screen.queryByText(/eliminará su cuenta/)).toBeNull()
  })

  it('a failed read shows nothing', async () => {
    svc.status.mockResolvedValue(null)
    r()
    await new Promise((res) => setTimeout(res, 0))
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('nobody\'s heir: the hand-over is not asked again for a while in this tab', async () => {
    const { unmount } = r()
    await new Promise((res) => setTimeout(res, 0))
    expect(ho.preview).toHaveBeenCalledTimes(1)
    unmount()
    svc.status.mockResolvedValue('sin_titular')
    r()
    await screen.findByText('Sol del Norte no tiene titular')
    expect(ho.preview).toHaveBeenCalledTimes(1)
  })

  it('without titular, the notice does not wait for the hand-over check', async () => {
    svc.status.mockResolvedValue('sin_titular')
    ho.preview.mockReturnValue(new Promise(() => {}))
    r()
    await screen.findByText('Sol del Norte no tiene titular')
  })
})
