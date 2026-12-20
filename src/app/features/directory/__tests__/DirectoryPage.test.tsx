// @vitest-environment jsdom
// DISC-31 — the Directorio page: cards, tabs, filters, Ver más, Seguir.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({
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
import DirectoryPage from '../DirectoryPage'

const inm = (id: string, nombre: string, over = {}) => ({ kind: 'inmobiliaria', id, nombre, path: `/${id}`, logoKey: null, verificada: false, distritos: ['Castilla', 'Catacaos'],
  propiedades: 11, asesores: 2, operaciones: ['venta', 'alquiler'], portadas: ['a.webp'], ...over })
const ase = (id: string, nombre: string, over = {}) => ({ kind: 'asesor', id, nombre, path: `/a/${id}`, photoKey: null, inmobiliaria: 'Sol del Norte', independiente: false, propiedades: 14, ...over })
const answer = (items: unknown[], over = {}) => ({ items, total: items.length, restantes: 0, siguiente: null, totales: { inmobiliarias: 24, asesores: 61 }, ...over })

const lastCall = () => h.list.mock.calls[h.list.mock.calls.length - 1]![0]
const show = (url = '/inmobiliarias') => render(<MemoryRouter initialEntries={[url]}><DirectoryPage /></MemoryRouter>)

beforeEach(() => {
  h.list.mockReset(); h.search.mockReset().mockResolvedValue([]); h.follow.mockReset().mockResolvedValue({ ok: true })
  h.read.mockReset().mockResolvedValue(new Set(['inm_b'])); h.uid = 'carla'; h.openEntrar.mockReset()
})
afterEach(cleanup)

describe('Inmobiliarias tab', () => {
  it('draws the cards, the counters, the Negocio tile last and «Siguiendo» for a followed one', async () => {
    h.list.mockResolvedValue(answer([inm('a', 'Algarrobo'), inm('b', 'Casa Piura', { verificada: true, operaciones: ['alquiler'] })]))
    show()
    expect(await screen.findByText('Algarrobo')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Inmobiliarias en Piura')
    expect(screen.getByRole('tab', { name: 'Inmobiliarias · 24' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Asesores · 61' })).toBeTruthy()
    expect(screen.getAllByText('11 propiedades · 2 asesores')).toHaveLength(2)
    expect(screen.getAllByText('Castilla · Catacaos')).toHaveLength(2)
    expect(screen.getByText('Venta y alquiler')).toBeTruthy()
    expect(within(screen.getAllByTestId('inm-card')[1]!).getByText('Alquiler')).toBeTruthy()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Siguiendo a Casa Piura' })).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Seguir a Algarrobo' })).toBeTruthy()
    const tile = screen.getByTestId('negocio-tile')
    expect(within(tile).getByText('¿Tienes una inmobiliaria?')).toBeTruthy()
    expect(within(tile).getByRole('link', { name: 'Ver Oqupa Negocio' }).getAttribute('href')).toBe('/app/inmobiliaria/crear')
    expect(h.list.mock.calls[0]![0]).toMatchObject({ tab: 'inmobiliarias', departamento: 'PE20' })
  })
  it('«Ver más» asks for the next page with the cursor; the Negocio tile is the last tile', async () => {
    h.list.mockResolvedValueOnce(answer([inm('a', 'Algarrobo')], { restantes: 19, siguiente: 'cur1' }))
      .mockResolvedValueOnce(answer([inm('z', 'Zeta')], { restantes: 0, siguiente: null }))
    show()
    await screen.findByText('Algarrobo')
    expect(screen.getByTestId('negocio-tile')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver más inmobiliarias (19)' }))
    expect(await screen.findByText('Zeta')).toBeTruthy()
    expect(h.list.mock.calls[1]![1]).toBe('cur1')
    expect(screen.getByTestId('negocio-tile')).toBeTruthy()
  })
  it('Venta, Verificada and the departamento are sent to the server', async () => {
    h.list.mockResolvedValue(answer([inm('a', 'Algarrobo')]))
    show()
    await screen.findByText('Algarrobo')
    fireEvent.click(screen.getByRole('button', { name: 'Venta' }))
    await waitFor(() => expect(lastCall()).toMatchObject({ operacion: 'venta' }))
    fireEvent.click(screen.getByRole('button', { name: 'Verificada' }))
    await waitFor(() => expect(lastCall()).toMatchObject({ operacion: 'venta', verificada: true }))
    fireEvent.click(screen.getByRole('button', { name: /Piura/ }))
    fireEvent.click(await screen.findByRole('option', { name: 'Cusco' }))
    await waitFor(() => expect(lastCall()).toMatchObject({ departamento: 'PE08' }))
  })
})

describe('Asesores tab', () => {
  it('shows the asesor cards with Independientes and Distrito, no Venta/Alquiler/Verificada', async () => {
    h.list.mockResolvedValue(answer([ase('u1', 'Lucía Paredes'), ase('u2', 'Miguel Castro', { independiente: true, inmobiliaria: null, propiedades: 1 })]))
    show('/inmobiliarias?ver=asesores')
    expect(await screen.findByText('Lucía Paredes')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Asesores en Piura')
    expect(screen.getByText('Independiente')).toBeTruthy()
    for (const card of screen.getAllByTestId('asesor-card')) expect(within(card).queryByText(/propiedad/)).toBeNull() // B30: no «N propiedades» per person
    expect(screen.getByRole('button', { name: 'Independientes' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Venta' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Verificada' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Independientes' }))
    await waitFor(() => expect(lastCall()).toMatchObject({ tab: 'asesores', independientes: true }))
  })
  it('a departamento with nobody says it in one line', async () => {
    h.list.mockResolvedValue(answer([], { totales: { inmobiliarias: 0, asesores: 0 } }))
    show('/inmobiliarias?ver=asesores')
    expect(await screen.findByText('Aún no hay asesores en Piura.')).toBeTruthy()
  })
})

describe('Seguir', () => {
  it('sets follow.set for the card and flips to Siguiendo; a refusal flips it back and says why', async () => {
    h.list.mockResolvedValue(answer([ase('u1', 'Lucía Paredes')]))
    show('/inmobiliarias?ver=asesores')
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir a Lucía Paredes' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Siguiendo a Lucía Paredes' })).toBeTruthy())
    expect(h.follow).toHaveBeenCalledWith('carla', expect.objectContaining({ id: 'u1' }), true)
    h.follow.mockResolvedValueOnce({ ok: false, message: 'Llegaste al máximo de 500.' })
    fireEvent.click(screen.getByRole('button', { name: 'Siguiendo a Lucía Paredes' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Siguiendo a Lucía Paredes' })).toBeTruthy())
    expect((await screen.findByRole('alert')).textContent).toBe('Llegaste al máximo de 500.')
  })
  it('a visitor is asked to sign in, nothing is sent', async () => {
    h.uid = null
    h.list.mockResolvedValue(answer([ase('u1', 'Lucía Paredes')]))
    show('/inmobiliarias?ver=asesores')
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir a Lucía Paredes' }))
    expect(h.openEntrar).toHaveBeenCalled()
    expect(h.follow).not.toHaveBeenCalled()
  })
})

describe('keyboard', () => {
  it('the departamento menu moves with arrows and picks with Enter', async () => {
    h.list.mockResolvedValue(answer([inm('a', 'Algarrobo')]))
    show()
    await screen.findByText('Algarrobo')
    fireEvent.click(screen.getByRole('button', { name: /Piura/ }))
    const box = await screen.findByRole('textbox', { name: 'Busca un departamento' })
    fireEvent.keyDown(box, { key: 'ArrowDown' }); fireEvent.keyDown(box, { key: 'ArrowDown' }) // Piura leads (B30), then Amazonas, Cusco
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(lastCall()).toMatchObject({ departamento: 'PE08' }))
  })
})

describe('FIX-Q-w-dir states (B33, B34, B35)', () => {
  it('loading draws six grey cards, no numbers', () => {
    h.list.mockReturnValue(new Promise(() => {}))
    show('/inmobiliarias?ver=asesores')
    const sk = screen.getByTestId('directory-loading')
    expect(sk.getAttribute('aria-busy')).toBe('true')
    expect(sk.children).toHaveLength(6)
    expect(sk.textContent).toBe('')
  })
  it('a failure says it in one line with REINTENTAR, which asks again', async () => {
    h.list.mockRejectedValueOnce(new Error('x')).mockResolvedValue(answer([ase('u1', 'Lucía Paredes')]))
    show('/inmobiliarias?ver=asesores')
    expect((await screen.findByRole('alert')).textContent).toContain('No pudimos cargar el directorio.')
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Lucía Paredes')).toBeTruthy()
    expect(h.list).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('no inmobiliarias: one line, like the asesores one', async () => {
    h.list.mockResolvedValue(answer([], { totales: { inmobiliarias: 0, asesores: 0 } }))
    show()
    expect(await screen.findByText('Aún no hay inmobiliarias en Piura.')).toBeTruthy()
  })
})

describe('FIX-Q-w-dir review fixes', () => {
  it('the department menu lists the chosen one first', async () => {
    h.list.mockResolvedValue(answer([ase('u1', 'Lucía Paredes')]))
    show('/inmobiliarias?ver=asesores')
    await screen.findByText('Lucía Paredes')
    fireEvent.click(screen.getByRole('button', { name: /Piura/ }))
    expect(within(await screen.findByRole('listbox', { name: 'Busca un departamento' })).getAllByRole('option')[0]!.textContent).toBe('Piura')
  })
  it('the first load shows grey pills instead of the chips', () => {
    h.list.mockReturnValue(new Promise(() => {}))
    show('/inmobiliarias?ver=asesores')
    expect(screen.getByTestId('chips-skeleton')).toBeTruthy()
  })
})
