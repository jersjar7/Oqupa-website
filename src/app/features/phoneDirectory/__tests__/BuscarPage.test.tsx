// @vitest-environment jsdom
// VAR-16 — Buscar as its own page on a phone (m-w-search): zones first, a zone moves the map.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({ on: true as boolean | 'loading', phone: true, places: vi.fn(), people: vi.fn(), boundsOf: vi.fn() }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => h.on, useCapabilitySwitch: () => false }))
vi.mock('@/app/components/shell/phoneShell', () => ({ usePhoneWidth: () => h.phone }))
vi.mock('@/components/explore/explorar/placeSearch', () => ({ searchPlaces: (...a: unknown[]) => h.places(...a) }))
vi.mock('@/app/features/directory/directoryService', () => ({ searchPeople: (...a: unknown[]) => h.people(...a) }))
vi.mock('@/lib/map/districtResolver', () => ({ DistrictResolver: { load: async () => ({ boundsOf: (...a: unknown[]) => h.boundsOf(...a) }) } }))
vi.mock('@/lib/map/peruPlaces', () => ({ PeruPlaces: { load: async () => ({}) } }))
import BuscarPage from '../BuscarPage'

function Probe() { const l = useLocation(); return <div data-testid="at">{l.pathname}|{JSON.stringify(l.state)}</div> }
const show = () => render(
  <MemoryRouter initialEntries={['/buscar']}>
    <Routes><Route path="/buscar" element={<BuscarPage />} /><Route path="*" element={<Probe />} /></Routes>
  </MemoryRouter>,
)
const zone = (id: string, title: string) => ({ id, kind: 'zone', title, subtitle: 'Distrito · Piura, Piura' })
const type = (v: string) => fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: v } })

beforeEach(() => {
  h.on = true; h.phone = true
  h.places.mockReset().mockResolvedValue({
    results: [zone('d:PE200101', 'Los Ejidos'), zone('p:1', 'Los Ejidos del Norte')],
    hits: new Map<string, unknown>([['d:PE200101', { kind: 'district', district: { distrito: 'Los Ejidos' } }], ['p:1', { kind: 'point', lat: -5.1, lng: -80.6 }]]),
  })
  h.people.mockReset().mockResolvedValue([{ kind: 'inmobiliaria', nombre: 'Sol del Norte', path: '/sol-del-norte' }])
  h.boundsOf.mockReset().mockReturnValue({ south: 1, west: 2, north: 3, east: 4 })
})
afterEach(cleanup)

describe('Buscar, its own page', () => {
  it('off, or on a computer: goes to Explorar', () => {
    h.on = false
    show()
    expect(screen.getByTestId('at').textContent).toMatch(/^\/explorar/)
    cleanup(); h.on = true; h.phone = false
    show()
    expect(screen.getByTestId('at').textContent).toMatch(/^\/explorar/)
  })

  it('shows nothing while the switch is being read', () => {
    h.on = 'loading'
    const { container } = show()
    expect(container.innerHTML).toBe('')
  })

  it('zones first under «Zonas», then «Inmobiliarias y asesores»', async () => {
    show()
    type('los ej')
    expect(await screen.findByText('Zonas')).toBeTruthy()
    expect(screen.getByText('Inmobiliarias y asesores')).toBeTruthy()
    const text = screen.getByRole('listbox').textContent ?? ''
    expect(text.indexOf('Zonas')).toBeLessThan(text.indexOf('Inmobiliarias y asesores'))
    expect(text.indexOf('Ejidos')).toBeLessThan(text.indexOf('Sol del Norte'))
  })

  it('choosing a district opens Explorar with its box, so the map moves there', async () => {
    show()
    type('los ej')
    fireEvent.click((await screen.findAllByRole('button', { name: /Los Ejidos/ }))[0]!)
    await waitFor(() => expect(screen.getByTestId('at').textContent).toContain('/explorar|'))
    expect(screen.getByTestId('at').textContent).toContain('"focusBox":{"south":1,"west":2,"north":3,"east":4}')
  })

  it('choosing a place opens Explorar on its point', async () => {
    show()
    type('los ej')
    fireEvent.click(await screen.findByRole('button', { name: /Los Ejidos del Norte/ }))
    await waitFor(() => expect(screen.getByTestId('at').textContent).toContain('"focusLat":-5.1'))
  })

  it('choosing an inmobiliaria opens its page; Enter takes the first row', async () => {
    show()
    type('sol')
    fireEvent.click(await screen.findByRole('button', { name: /Sol del Norte/ }))
    await waitFor(() => expect(screen.getByTestId('at').textContent).toMatch(/^\/sol-del-norte/))
    cleanup()
    show()
    type('los ej')
    await screen.findByText('Zonas')
    fireEvent.keyDown(screen.getByLabelText('Buscar'), { key: 'Enter' })
    await waitFor(() => expect(screen.getByTestId('at').textContent).toContain('focusBox'))
  })

  it('← goes back to Explorar and × clears the box', async () => {
    show()
    type('abc')
    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    expect((screen.getByLabelText('Buscar') as HTMLInputElement).value).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }))
    expect(screen.getByTestId('at').textContent).toMatch(/^\/explorar/)
  })
})

describe('Buscar states (L124, L125)', () => {
  it('no results: «Sin resultados para «…»» and the line that invites another try', async () => {
    h.places.mockResolvedValue({ results: [], hits: new Map() }); h.people.mockResolvedValue([])
    show()
    type('zzxq')
    expect(await screen.findByText('Sin resultados para «zzxq»')).toBeTruthy()
    expect(screen.getByText('Prueba con otro distrito, una urbanización o el nombre de una inmobiliaria.')).toBeTruthy()
  })
  it('a failed search: one line and REINTENTAR, which asks again', async () => {
    h.places.mockRejectedValueOnce(new Error('x'))
    show()
    type('los ej')
    expect(await screen.findByText('No se pudo buscar.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Zonas')).toBeTruthy()
  })
})
