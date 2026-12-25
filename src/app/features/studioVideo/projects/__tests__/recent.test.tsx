// @vitest-environment jsdom
// STU-RETRY — «Tus proyectos recientes» on the Estudio home: while her projects and their property names are read, the three cards'
// shimmering shape holds their place; a card never paints «Video de la propiedad» and then changes to «Casa en Piura».
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ list: vi.fn(), title: vi.fn() }))
vi.mock('../projectsApi', async (orig) => ({ ...(await orig<typeof import('../projectsApi')>()), listProjects: (...a: unknown[]) => h.list(...a) }))
vi.mock('../useListingCover', () => ({
  useListingCover: () => null,
  useListingInfo: () => ({ cover: null, title: null }),
  cachedListingTitle: () => null,
  loadListingTitle: (...a: unknown[]) => h.title(...a),
}))

import RecentProjects from '../RecentProjects'

const row = (id: string, o: Record<string, unknown> = {}) => ({ projectId: id, title: 'Video de la propiedad', kind: 'video', status: 'ready', via: 'oqupa_ia', listingId: `L${id}`, favorite: false, currentVersionId: 'v1', createdAtMs: 1, updatedAtMs: Date.now() - 7_200_000, ...o })
const deferred = <T,>() => { let resolve: (v: T) => void = () => {}; const promise = new Promise<T>((r) => { resolve = r }); return { promise, resolve } }
const show = () => render(<MemoryRouter><RecentProjects uid="u1" accountKey="u1" /></MemoryRouter>)

beforeEach(() => { cleanup(); h.list.mockReset(); h.title.mockReset() })

describe('Tus proyectos recientes while it loads', () => {
  it('shows the shimmering shape of three cards while the list is read', async () => {
    const list = deferred<unknown>()
    h.list.mockReturnValue(list.promise)
    show()
    const sk = screen.getByTestId('recent-skeleton')
    expect(sk.getAttribute('aria-busy')).toBe('true')
    expect(sk.querySelectorAll('[data-sk="recent-card"]').length).toBe(3)
    expect(sk.innerHTML).toContain('animate-shimmer')
    await act(async () => { list.resolve({ ok: true, projects: [] }) })
  })

  it('keeps the shape until the property names are known: «Video de la propiedad» is never painted', async () => {
    const t = deferred<string | null>()
    h.list.mockResolvedValue({ ok: true, projects: [row('1'), row('2', { status: 'failed', currentVersionId: null })] })
    h.title.mockReturnValue(t.promise)
    show()
    await act(async () => {})
    expect(screen.getByTestId('recent-skeleton')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Video de la propiedad')
    await act(async () => { t.resolve('Casa en Piura') })
    const section = await screen.findByRole('region', { name: 'Tus proyectos recientes' })
    expect(within(section).getAllByText('Casa en Piura').length).toBe(2)
    expect(screen.queryByTestId('recent-skeleton')).toBeNull()
    expect(document.body.textContent).not.toContain('Video de la propiedad')
  })

  it('a name that cannot be read keeps the project title (after the wait, never before)', async () => {
    h.list.mockResolvedValue({ ok: true, projects: [row('1')] })
    h.title.mockRejectedValue(new Error('offline'))
    show()
    const section = await screen.findByRole('region', { name: 'Tus proyectos recientes' })
    expect(within(section).getByText('Video de la propiedad')).toBeTruthy()
  })

  it('no projects, or the list fails: nothing is left on the page', async () => {
    h.list.mockResolvedValue({ ok: true, projects: [] })
    show()
    await act(async () => {})
    expect(screen.queryByTestId('recent-skeleton')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Tus proyectos recientes' })).toBeNull()
    cleanup()
    h.list.mockResolvedValue({ ok: false, code: 'error', message: 'x' })
    show()
    await act(async () => {})
    expect(screen.queryByTestId('recent-skeleton')).toBeNull()
  })
})
