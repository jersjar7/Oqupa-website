// @vitest-environment jsdom
// VAR-16 (concept m-w-inm): the Directorio at phone width, behind `phoneDirectory`.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ phone: true,
  list: vi.fn(), search: vi.fn(), follow: vi.fn(), read: vi.fn(), uid: 'carla' as string | null, openEntrar: vi.fn(),
}))
vi.mock('../directoryService', () => ({
  listDirectory: (...a: unknown[]) => h.list(...a), searchPeople: (...a: unknown[]) => h.search(...a),
  setFollow: (...a: unknown[]) => h.follow(...a), readFollowing: (...a: unknown[]) => h.read(...a),
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: h.uid ? { uid: h.uid } : null }) }))
vi.mock('@/app/features/entrar/entrarStore', () => ({ useEntrarStore: (sel: (s: unknown) => unknown) => sel({ openEntrar: h.openEntrar }) }))
vi.mock('@/lib/map/peruPlaces', () => {
  const names: Record<string, string> = { PE20: 'Piura', PE08: 'Cusco', PE01: 'Amazonas', PE200101: 'Piura', PE200104: 'Castilla' }
  class P {
    static load() { return Promise.resolve(new P()) }
    get departmentCodes() { return ['PE01', 'PE08', 'PE20'] }
    departmentName(c: string) { return names[c] ?? null }
    districtName(c: string) { return names[c] ?? null }
    provincesOf(d: string) { return d === 'PE20' ? ['PE2001'] : [] }
    districtsOf() { return ['PE200101', 'PE200104'] }
    search() { return [] }
    departmentsAround() { return ['PE20'] }
  }
  return { PeruPlaces: P }
})
vi.mock('@/app/features/phoneDirectory/phoneDirectory', async (orig) => ({ ...(await orig<object>()), usePhoneDirectory: () => h.phone }))
import DirectoryPage from '../DirectoryPage'

const inm = (id: string, nombre: string, over = {}) => ({ kind: 'inmobiliaria', id, nombre, path: `/${id}`, logoKey: null, verificada: false, distritos: ['Castilla', 'Catacaos'],
  propiedades: 11, asesores: 2, operaciones: ['venta', 'alquiler'], portadas: ['a.webp'], ...over })
const answer = (items: unknown[], over = {}) => ({ items, total: items.length, restantes: 0, siguiente: null, totales: { inmobiliarias: 24, asesores: 61 }, ...over })

const show = (url = '/inmobiliarias') => render(<MemoryRouter initialEntries={[url]}><DirectoryPage /></MemoryRouter>)

beforeEach(() => {
  h.list.mockReset(); h.search.mockReset().mockResolvedValue([]); h.follow.mockReset().mockResolvedValue({ ok: true })
  h.read.mockReset().mockResolvedValue(new Set(['inm_b'])); h.uid = 'carla'; h.openEntrar.mockReset(); h.phone = true
})
afterEach(cleanup)

describe('Inmobiliarias at phone width', () => {
  const two = () => h.list.mockResolvedValue(answer([inm('a', 'Algarrobo'), inm('b', 'Casa Piura', { verificada: true })]))
  it('one column of tiles: name, «11 propiedades · places», the photos, SEGUIR or SIGUIENDO', async () => {
    two()
    show()
    expect(await screen.findByText('Algarrobo')).toBeTruthy()
    expect(screen.getByText('Todas las que publican en Oqupa.')).toBeTruthy()
    expect(screen.getAllByText('11 propiedades · Castilla · Catacaos')).toHaveLength(2)
    expect(screen.queryByText('11 propiedades · 2 asesores')).toBeNull()
    expect(screen.queryByText('Venta y alquiler')).toBeNull()
    expect(screen.getAllByTestId('inm-card')).toHaveLength(2)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Siguiendo a Casa Piura' })).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Seguir a Algarrobo' })).toBeTruthy()
  })
  it('the one search is the Buscar page now: no box on this page, no Negocio tile', async () => {
    two()
    show()
    await screen.findByText('Algarrobo')
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByTestId('negocio-tile')).toBeNull()
  })
  it('SEGUIR on a tile follows it (it is what Siguiendo then lists)', async () => {
    two()
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir a Algarrobo' }))
    await waitFor(() => expect(h.follow).toHaveBeenCalledTimes(1))
    expect(h.follow.mock.calls[0]![2]).toBe(true)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Siguiendo a Algarrobo' })).toBeTruthy())
  })
  it('switch off or a computer: the page as DISC-31 built it', async () => {
    h.phone = false
    two()
    show()
    await screen.findByText('Algarrobo')
    expect(screen.getAllByText('11 propiedades · 2 asesores')).toHaveLength(2)
    expect(screen.getByTestId('negocio-tile')).toBeTruthy()
    expect(screen.getByRole('combobox')).toBeTruthy()
  })
})

describe('FIX-Q-w-dir at phone width (L126, L127, L128)', () => {
  it('Asesores: a card per person, name and where they work, no property count, SEGUIR', async () => {
    h.list.mockResolvedValue(answer([{ kind: 'asesor', id: 'u1', nombre: 'Lucía Paredes', path: '/a/u1', photoKey: null, inmobiliaria: 'Sol del Norte', independiente: false, propiedades: 14 }]))
    show('/inmobiliarias?ver=asesores')
    expect(await screen.findByText('Lucía Paredes')).toBeTruthy()
    expect(within(screen.getByTestId('asesor-card')).queryByText(/propiedad/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Seguir a Lucía Paredes' })).toBeTruthy()
  })
  it('no inmobiliarias: the title and the line that says what to do', async () => {
    h.list.mockResolvedValue(answer([], { totales: { inmobiliarias: 0, asesores: 0 } }))
    show()
    expect(await screen.findByText('Aún no hay inmobiliarias en Piura')).toBeTruthy()
    expect(screen.getByText('Cambia de departamento para ver las de otros lugares.')).toBeTruthy()
  })
  it('loading: grey shapes where the cards go', () => {
    h.list.mockReturnValue(new Promise(() => {}))
    show()
    expect(screen.getByTestId('directory-loading').children.length).toBeGreaterThan(0)
  })
})
