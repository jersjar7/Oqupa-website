// @vitest-environment jsdom
// STU-RETRY — «INTENTAR NUEVAMENTE» on «No pudimos completar tu proyecto» asks the server to reopen the failed video's request and
// opens «Revisa tu video» for it, with what she chose last time ticked, her line and how to tell her, and the price and balance of
// today. Nothing is spent until GENERAR VIDEO. If the server refuses (photos changed, request gone…), the Estudio home opens with the
// property chosen, as before.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({ read: vi.fn(), retry: vi.fn() }))
vi.mock('../projectsApi', async (orig) => ({
  ...(await orig<typeof import('../projectsApi')>()),
  readProject: (...a: unknown[]) => h.read(...a),
  retryVideo: (...a: unknown[]) => h.retry(...a),
}))
const api = vi.hoisted(() => ({
  readConsent: vi.fn(), setConsent: vi.fn(), requestVideo: vi.fn(), readRequest: vi.fn(), chooseForRequest: vi.fn(),
  quoteVideo: vi.fn(), generateVideo: vi.fn(), videoStatus: vi.fn(), cancelJob: vi.fn(), readProject: vi.fn(),
}))
vi.mock('../../studioVideoApi', () => api)
vi.mock('../useListingCover', () => ({ useListingCover: () => null, useListingInfo: () => ({ cover: null, title: 'Casa en Piura' }), cachedListingTitle: () => null }))
vi.mock('../../request/videoListings', () => ({
  loadVideoListings: async () => [{ id: 'L1', title: 'Casa en Piura', photos: 5, photoRef: null }],
  loadVideoListing: async (id: string) => ({ id, title: 'Casa en Piura', photos: 5, photoRef: null }),
}))
vi.mock('@/app/features/studioCredits/studioCreditsService', () => ({ readCatalog: async () => ({ ok: true, packages: [], balance: { total: 45, included: 0, purchased: 45, renewsAtMs: null } }), readPurchase: vi.fn() }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { name: 'Carla Ruiz', isPhoneVerified: false }, firebaseUser: { uid: 'u1', email: 'carla@x.pe' } }) }))
vi.mock('@/app/features/profilePhoto/profilePhotoSwitch', () => ({ useOwnPhotoRef: () => undefined }))

import VideoPage from '../pages/VideoPage'
import OpcionesPage from '../../request/OpcionesPage'

const Where = () => { const l = useLocation(); return <p data-testid="where">{l.pathname}{l.search}</p> }
const failed = (o: Record<string, unknown> = {}) => ({
  projectId: 'prj_1', title: 'Video de la propiedad', kind: 'video', status: 'failed', via: 'oqupa_ia', listingId: 'L1', favorite: false, currentVersionId: null,
  createdAtMs: 1, updatedAtMs: Date.now() - 3_600_000,
  versions: [{ versionId: 'v1', number: 1, parentVersionId: null, status: 'failed', createdAtMs: 1, finishedAtMs: 2, deliverables: [{ kind: 'video', status: 'failed', credits: 30, url: null, posterUrl: null }] }],
  video: null, request: { requestId: 'vr_1', jobId: null, jobState: null }, ...o,
})
// The request as the server keeps it after the failed attempt: her choices, her line, email only, the old quote.
const kept = {
  requestId: 'vr_1', projectId: 'prj_1', listingId: 'L1', state: 'ready',
  options: { profilePhoto: true, agencyLogo: false, aiLabelWholeVideo: false, voiceOver: true, presenter: 'man', showPhone: false },
  userLine: 'Casa amplia de dos pisos con escalera de madera', notifyBy: ['email'], photoCount: 5, photoKeys: ['k0', 'k1', 'k2', 'k3', 'k4'], aiPhotos: null,
  choice: null, quoteId: 'q_old', refusal: null, revisionsLeft: 2, job: null,
  analysis: { outcome: 'proceed', usable: 5, correctable: 0, photos: [0, 1, 2, 3, 4].map((i) => ({ photoIndex: i, verdict: 'support', problems: [] })), weakPhotos: [], choices: [] },
}
const access = { status: 'on' as const, uid: 'u1', accountKey: 'u1', company: null, canBuy: true, email: 'carla@x.pe' }
const show = () => render(<MemoryRouter initialEntries={['/app/estudio/proyectos/prj_1']}><Routes>
  <Route path="/app/estudio/proyectos/:projectId" element={<VideoPage uid="u1" accountKey="u1" companyName={null} projectId="prj_1" />} />
  <Route path="/app/estudio/video/:requestId/opciones" element={<OpcionesPage access={access} />} />
  <Route path="*" element={<Where />} />
</Routes></MemoryRouter>)

beforeEach(() => {
  cleanup(); vi.clearAllMocks(); sessionStorage.clear()
  Object.values(api).forEach((f) => f.mockReset()); h.read.mockReset(); h.retry.mockReset()
  h.read.mockResolvedValue({ ok: true, project: failed() })
  api.readRequest.mockResolvedValue({ ok: true, request: kept })
  api.quoteVideo.mockResolvedValue({ ok: true, quote: { quoteId: 'q_new', credits: 30, balanceAtQuote: { available: 45 }, balanceAfter: 15, expiresAt: 1 } })
})

describe('INTENTAR NUEVAMENTE', () => {
  it('reopens the request and opens «Revisa tu video» with her last choices, her line, how to tell her, the price and balance', async () => {
    h.retry.mockResolvedValue({ ok: true, requestId: 'vr_1' })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Intentar nuevamente' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Revisa tu video' })).toBeTruthy()
    expect(h.retry).toHaveBeenCalledWith({ uid: 'u1', accountKey: 'u1' }, 'vr_1')
    expect(screen.getByRole('checkbox', { name: 'Incluir mi foto de perfil' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Hombre' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByRole('checkbox', { name: /voz en off/i })).toBeNull()
    expect(screen.getByRole('checkbox', { name: /Hecho con IA/ }).getAttribute('aria-checked')).toBe('false')
    expect((screen.getByLabelText(/Una línea tuya/) as HTMLInputElement).value).toBe('Casa amplia de dos pisos con escalera de madera')
    expect(screen.getByRole('checkbox', { name: 'Correo' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('checkbox', { name: 'Notificación en la app' }).getAttribute('aria-checked')).toBe('false')
    const cost = await screen.findByTestId('cost')
    expect(cost.textContent).toContain('30 créditos')
    expect(cost.textContent).toContain('45 créditos')
    expect(cost.textContent).toContain('15 créditos')
    // Nothing is started until GENERAR VIDEO: only the price was asked for (with no changes to what she kept).
    expect(api.generateVideo).not.toHaveBeenCalled()
    expect(api.quoteVideo).toHaveBeenCalledWith({ accountKey: 'u1', uid: 'u1' }, 'vr_1')
  })

  it('the photo check is not run again: the request is never re-made and the photo page is not opened', async () => {
    h.retry.mockResolvedValue({ ok: true, requestId: 'vr_1' })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Intentar nuevamente' }))
    await screen.findByRole('heading', { level: 1, name: 'Revisa tu video' })
    expect(api.requestVideo).not.toHaveBeenCalled()
  })

  it('refused (the photos changed, or the request is gone): the Estudio home with the property chosen, as before', async () => {
    h.retry.mockResolvedValue({ ok: false, code: 'stale', message: 'x' })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Intentar nuevamente' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app/estudio?propiedad=L1'))
  })

  it('no request known for this project (not hers to reopen): the Estudio home with the property, without asking the server', async () => {
    h.read.mockResolvedValue({ ok: true, project: failed({ request: null }) })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Intentar nuevamente' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app/estudio?propiedad=L1'))
    expect(h.retry).not.toHaveBeenCalled()
  })

  it('pressed twice while asking: one call', async () => {
    let done: (v: unknown) => void = () => {}
    h.retry.mockReturnValue(new Promise((r) => { done = r }))
    show()
    const b = await screen.findByRole('button', { name: 'Intentar nuevamente' })
    fireEvent.click(b); fireEvent.click(b)
    expect(h.retry).toHaveBeenCalledTimes(1)
    done({ ok: true, requestId: 'vr_1' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Revisa tu video' })).toBeTruthy()
  })
})
