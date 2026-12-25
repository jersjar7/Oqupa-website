// @vitest-environment jsdom
// STU-RETRY — a project page (and a Mis proyectos card) keeps its shape until the property's name is read: «Video de la propiedad» is
// never painted and then replaced by «Casa en Piura». A name that cannot be read settles on the stored title.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ read: vi.fn(), listing: vi.fn() }))
vi.mock('../projectsApi', async (orig) => ({ ...(await orig<typeof import('../projectsApi')>()), readProject: (...a: unknown[]) => h.read(...a) }))
vi.mock('../../request/videoListings', () => ({ loadVideoListing: (...a: unknown[]) => h.listing(...a), loadVideoListings: async () => [] }))

import VideoPage from '../pages/VideoPage'

const deferred = <T,>() => { let resolve: (v: T) => void = () => {}; let reject: (e: unknown) => void = () => {}; const promise = new Promise<T>((r, j) => { resolve = r; reject = j }); return { promise, resolve, reject } }
const failed = (listingId: string) => ({
  projectId: 'prj_1', title: 'Video de la propiedad', kind: 'video', status: 'failed', via: 'oqupa_ia', listingId, favorite: false, currentVersionId: null,
  createdAtMs: 1, updatedAtMs: Date.now() - 3_600_000, versions: [], video: null, request: null,
})
const show = () => render(<MemoryRouter><VideoPage uid="u1" accountKey="u1" companyName={null} projectId="prj_1" /></MemoryRouter>)

beforeEach(() => { cleanup(); h.read.mockReset(); h.listing.mockReset() })

describe('the project page waits for the property name', () => {
  it('skeleton while the name is read; then the name, never the stored title first', async () => {
    const l = deferred<unknown>()
    h.read.mockResolvedValue({ ok: true, project: failed('L_wait') })
    h.listing.mockReturnValue(l.promise)
    show()
    await act(async () => {})
    expect(screen.getByTestId('video-skeleton')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Video de la propiedad')
    await act(async () => { l.resolve({ id: 'L_wait', title: 'Casa en Piura', photos: 5, photoRef: null }) })
    expect(await screen.findByRole('heading', { level: 1, name: 'Casa en Piura' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('Video de la propiedad')
  })

  it('a name that cannot be read: the stored title, after the wait', async () => {
    h.read.mockResolvedValue({ ok: true, project: failed('L_fail') })
    h.listing.mockRejectedValue(new Error('offline'))
    show()
    expect(await screen.findByRole('heading', { level: 1, name: 'Video de la propiedad' })).toBeTruthy()
  })
})
