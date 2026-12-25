// @vitest-environment jsdom
// STU-WEB-PROJ — Mis proyectos (w-ea-proyectos): cards with their state, chips with counts, search, the empty and failed states.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'

const h = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('../projectsApi', async (orig) => ({ ...(await orig<typeof import('../projectsApi')>()), listProjects: (...a: unknown[]) => h.list(...a) }))
const li = vi.hoisted(() => ({ titles: {} as Record<string, string> }))
vi.mock('../useListingCover', () => ({ useListingCover: () => null, useListingInfo: (id: string | null) => ({ cover: null, title: id ? li.titles[id] ?? null : null }), cachedListingTitle: (id: string | null) => (id ? li.titles[id] ?? null : null) }))
vi.mock('@/app/features/studioCredits/studioCreditsService', () => ({ readCatalog: async () => ({ ok: true, packages: [], balance: { total: 45, included: 45, purchased: 0, renewsAtMs: null } }) }))

import ProyectosPage from '../pages/ProyectosPage'

const NOW = Date.now()
const row = (o: Record<string, unknown>) => ({ projectId: 'p', title: 'Casa', kind: 'video', status: 'ready', via: 'oqupa_ia', listingId: 'L', favorite: false, currentVersionId: 'v1', createdAtMs: NOW, updatedAtMs: NOW - 2 * 3_600_000, ...o })
const ROWS = [
  row({ projectId: 'p1', title: 'Casa en Los Ejidos', via: 'chatgpt', updatedAtMs: NOW - 2 * 86_400_000 }),
  row({ projectId: 'p2', title: 'Casa en El Chipe', status: 'running', currentVersionId: null }),
  row({ projectId: 'p3', title: 'Departamento en Club Grau', status: 'failed', currentVersionId: null, via: 'claude', updatedAtMs: NOW - 30 * 3_600_000 }),
  row({ projectId: 'p4', title: 'Local en Centro', kind: 'images', favorite: true }),
  row({ projectId: 'p5', title: 'Borrador de casa', status: 'draft', currentVersionId: null, updatedAtMs: NOW - 6 * 86_400_000 }),
]
const show = () => render(<MemoryRouter><ProyectosPage uid="u1" accountKey="u1" /></MemoryRouter>)

describe('Mis proyectos', () => {
  beforeEach(() => { cleanup(); li.titles = {}; h.list.mockReset(); h.list.mockResolvedValue({ ok: true, projects: ROWS }) })

  it('reads the account\'s projects and draws a card per project that opens its page', async () => {
    show()
    const link = await screen.findByRole('link', { name: 'Abrir Casa en Los Ejidos' })
    expect(h.list).toHaveBeenCalledWith({ uid: 'u1', accountKey: 'u1' })
    expect(link.getAttribute('href')).toBe('/app/estudio/proyectos/p1')
    expect(within(screen.getByRole('list')).getAllByRole('link')).toHaveLength(5)
  })

  it('says the state of each, as drawn: Lista · hace 2 días, Generando tu video, No se completó · ayer, Borrador · hace 6 días', async () => {
    show()
    await screen.findByText('Casa en Los Ejidos')
    const text = (name: string) => screen.getByRole('link', { name }).textContent ?? ''
    expect(text('Abrir Casa en Los Ejidos')).toContain('Lista · hace 2 días')
    expect(text('Abrir Casa en Los Ejidos')).toContain('ChatGPT')
    expect(text('Abrir Casa en El Chipe')).toContain('Generando tu video')
    expect(text('Abrir Departamento en Club Grau')).toContain('No se completó · ayer')
    expect(text('Abrir Departamento en Club Grau')).toContain('Claude')
    expect(text('Abrir Borrador de casa')).toContain('Borrador · hace 6 días')
  })

  it('a failed re-edit leaves the project «Lista» (its video is still there); a re-edit in progress says Rehaciendo', async () => {
    h.list.mockResolvedValue({ ok: true, projects: [row({ projectId: 'a', title: 'A', status: 'failed' }), row({ projectId: 'b', title: 'B', status: 'running' })] })
    show()
    expect((await screen.findByRole('link', { name: 'Abrir A' })).textContent).toContain('Lista')
    expect(screen.getByRole('link', { name: 'Abrir B' }).textContent).toContain('Rehaciendo tu video')
  })

  it('counts each chip and a chip filters', async () => {
    show()
    await screen.findByText('Casa en Los Ejidos')
    const count = (n: string) => screen.getByRole('tab', { name: new RegExp(`^${n}`) }).textContent
    expect(count('Todos')).toBe('Todos5')
    expect(count('Videos')).toBe('Videos4')
    expect(count('Imágenes')).toBe('Imágenes1')
    expect(count('Favoritos')).toBe('Favoritos1')
    expect(count('En proceso')).toBe('En proceso1')
    expect(count('Borradores')).toBe('Borradores1')
    fireEvent.click(screen.getByRole('tab', { name: /^Favoritos/ }))
    expect(within(screen.getByRole('list')).getAllByRole('link').map((l) => l.getAttribute('aria-label'))).toEqual(['Abrir Local en Centro'])
  })

  it('searches by name, ignoring accents and capitals; nothing found says so', async () => {
    show()
    await screen.findByText('Casa en Los Ejidos')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'CLUB grau' } })
    expect(within(screen.getByRole('list')).getAllByRole('link')).toHaveLength(1)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(screen.getByText('No encontramos proyectos con ese nombre.')).toBeTruthy()
  })

  it('no projects: one line and one action to create a video', async () => {
    h.list.mockResolvedValue({ ok: true, projects: [] })
    show()
    expect(await screen.findByText('Todavía no tienes proyectos.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Crear un video' })).toBeTruthy()
  })

  it('a failed read says so and the retry reads again', async () => {
    h.list.mockResolvedValueOnce({ ok: false, code: 'error', message: 'x' })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Casa en Los Ejidos')).toBeTruthy()
    expect(h.list).toHaveBeenCalledTimes(2)
  })

  it('shows the project title as text, never as markup', async () => {
    h.list.mockResolvedValue({ ok: true, projects: [row({ title: '<img src=x onerror=alert(1)>' })] })
    show()
    const link = await screen.findByRole('link', { name: /^Abrir/ })
    expect(within(link).getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
    expect(link.querySelector('img[src="x"]')).toBeNull()
  })
})

describe('STU-UX-NAV: Mis proyectos', () => {
  beforeEach(() => { cleanup(); li.titles = {}; h.list.mockReset(); h.list.mockResolvedValue({ ok: true, projects: ROWS }) })
  const Where = () => { const l = useLocation(); const t = useNavigationType(); return <p data-testid="where">{l.pathname} {t}</p> }
  it('keeps the Crear / Mis proyectos switch and TU SALDO at the top, as drawn (w-ea-proyectos); the switch replaces history', async () => {
    render(<MemoryRouter initialEntries={['/app/estudio/proyectos']}><Routes>
      <Route path="/app/estudio/proyectos" element={<ProyectosPage uid="u1" accountKey="u1" />} />
      <Route path="*" element={<Where />} />
    </Routes></MemoryRouter>)
    await screen.findByText('Casa en Los Ejidos')
    expect(screen.getByRole('link', { name: 'Mis proyectos' }).getAttribute('aria-current')).toBe('page')
    expect((await screen.findByRole('link', { name: /Tu saldo/i })).getAttribute('href')).toBe('/app/estudio/movimientos')
    fireEvent.click(screen.getByRole('link', { name: 'Crear' }))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio REPLACE')
  })
  it('cards are named after their property; the search finds them by that name', async () => {
    li.titles = { L: 'Casa en Castilla' }
    h.list.mockResolvedValue({ ok: true, projects: [row({ projectId: 'x', title: 'Video de la propiedad' })] })
    show()
    expect(await screen.findByRole('link', { name: 'Abrir Casa en Castilla' })).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'castilla' } })
    expect(within(screen.getByRole('list')).getAllByRole('link')).toHaveLength(1)
  })
  it("while loading: the page's own skeleton (switch, chips, search and card shapes), not generic rows", () => {
    h.list.mockReturnValue(new Promise(() => {}))
    show()
    const sk = screen.getByTestId('proyectos-skeleton')
    expect(sk.querySelectorAll('[data-sk="chip"]').length).toBe(6)
    expect(sk.querySelectorAll('[data-sk="search"]').length).toBe(1)
    expect(sk.querySelectorAll('[data-sk="card"]').length).toBeGreaterThanOrEqual(3)
  })
})

// STU-SHAPE-WEB (decision 2026-12-25, ADR-121): the card shows the video's own shape and names it.
describe('STU-SHAPE-WEB: Mis proyectos shows each video in its own shape', () => {
  beforeEach(() => { cleanup(); li.titles = {}; h.list.mockReset() })
  const shapes = () => h.list.mockResolvedValue({ ok: true, projects: [
    row({ projectId: 'h', title: 'Horizontal', shape: 'landscape', durationSec: 32 }),
    row({ projectId: 'v', title: 'Vertical', shape: 'vertical', durationSec: 20 }),
    row({ projectId: 'g', title: 'Generando', shape: 'landscape', status: 'running', currentVersionId: null }),
    row({ projectId: 'o', title: 'Antiguo' }),
  ] })
  it('the second line names the shape and the length', async () => {
    shapes(); show()
    await screen.findByRole('link', { name: 'Abrir Horizontal' })
    expect(screen.getByRole('link', { name: 'Abrir Horizontal' }).textContent).toContain('Video horizontal 16:9 · 32 s')
    expect(screen.getByRole('link', { name: 'Abrir Vertical' }).textContent).toContain('Video vertical 9:16 · 20 s')
    expect(screen.getByRole('link', { name: 'Abrir Generando' }).textContent).toContain('Video horizontal 16:9')
    expect(screen.getByRole('link', { name: 'Abrir Generando' }).textContent).not.toMatch(/ s/)
    expect(screen.getByRole('link', { name: 'Abrir Antiguo' }).textContent).toMatch(/Video(?! (horizontal|vertical))/)
  })
  it('a vertical card is a 9:16 frame on blurred sides; a horizontal one fills the card', async () => {
    shapes(); show()
    await screen.findByRole('link', { name: 'Abrir Vertical' })
    expect(within(screen.getByRole('link', { name: 'Abrir Vertical' })).getByTestId('thumb').getAttribute('data-shape')).toBe('vertical')
    expect(within(screen.getByRole('link', { name: 'Abrir Horizontal' })).getByTestId('thumb').getAttribute('data-shape')).toBe('landscape')
    expect(within(screen.getByRole('link', { name: 'Abrir Antiguo' })).getByTestId('thumb').getAttribute('data-shape')).toBe('landscape')
  })
})
