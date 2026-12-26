// @vitest-environment jsdom
// STU-WEB-REQ — the request screens, against a stand-in of the API client (no network, no server).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom'

const h = vi.hoisted(() => ({ verified: false }))
const api = vi.hoisted(() => ({
  readConsent: vi.fn(), setConsent: vi.fn(), requestVideo: vi.fn(), readRequest: vi.fn(), chooseForRequest: vi.fn(),
  quoteVideo: vi.fn(), draftVideo: vi.fn(), generateVideo: vi.fn(), videoStatus: vi.fn(), cancelJob: vi.fn(), readProject: vi.fn(), spendRead: vi.fn(),
}))
vi.mock('../../studioVideoApi', () => api)
const proj = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('../../projects/projectsApi', async (orig) => ({ ...(await orig<typeof import('../../projects/projectsApi')>()), listProjects: (...a: unknown[]) => proj.list(...a) }))
vi.mock('../../projects/useListingCover', () => ({ useListingCover: () => null, useListingInfo: () => ({ cover: null, title: 'Casa en Castilla' }), cachedListingTitle: () => null, loadListingTitle: async () => 'Casa en Castilla' }))
vi.mock('../videoListings', () => ({
  loadVideoListings: async () => [{ id: 'L1', title: 'Casa en Los Ejidos', photos: 7, photoRef: null }],
  loadVideoListing: async (id: string) => ({ id, title: 'Casa en Los Ejidos', photos: 7, photoRef: null }),
}))
vi.mock('@/app/features/studioCredits/studioCreditsService', () => ({ readCatalog: async () => ({ ok: true, packages: [], balance: { total: 45, included: 45, purchased: 0, renewsAtMs: null } }), readPurchase: vi.fn() }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { name: 'Carla Ruiz', isPhoneVerified: h.verified }, firebaseUser: { uid: 'u1', email: 'carla@x.pe' } }) }))
vi.mock('@/app/features/profilePhoto/profilePhotoSwitch', () => ({ useOwnPhotoRef: () => undefined }))

import CrearPage from '../CrearPage'
import FotosPage from '../FotosPage'
import OpcionesPage from '../OpcionesPage'
import ProgresoPage, { stageIndex } from '../ProgresoPage'
import type { VideoAccess } from '../videoAccess'

const access = (over: Partial<Extract<VideoAccess, { status: 'on' }>> = {}): Extract<VideoAccess, { status: 'on' }> => ({ status: 'on', uid: 'u1', accountKey: 'u1', company: null, canBuy: true, email: 'carla@x.pe', ...over })
const Where = () => { const l = useLocation(); const t = useNavigationType(); return <><p data-testid="where">{l.pathname}{l.search}</p><p data-testid="navtype">{t}</p></> }
const at = (path: string, element: React.ReactNode, route: string) => render(
  <MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={element} /><Route path="*" element={<Where />} /></Routes></MemoryRouter>,
)
const OPTS = { profilePhoto: false, agencyLogo: false, aiLabelWholeVideo: false, voiceOver: false, showPhone: false }
const req = (over: Record<string, unknown> = {}) => ({
  requestId: 'vr_1', projectId: 'p1', listingId: 'L1', state: 'ready', options: OPTS, userLine: '', notifyBy: ['app', 'email'], photoCount: 5,
  photoKeys: ['k0', 'k1', 'k2', 'k3', 'k4'], aiPhotos: null, choice: null, quoteId: null, refusal: null, revisionsLeft: 2,
  analysis: { outcome: 'proceed', usable: 5, correctable: 0, photos: [0, 1, 2, 3, 4].map((i) => ({ photoIndex: i, verdict: 'support', problems: [] })), weakPhotos: [], choices: [] },
  ...over,
})
const weak = () => req({
  aiPhotos: { count: 2, credits: 4 },
  analysis: {
    outcome: 'weak', usable: 3, correctable: 2, weakPhotos: [], choices: ['upload', 'improve_ai', 'continue'],
    photos: [
      { photoIndex: 0, verdict: 'anchor', problems: [] }, { photoIndex: 1, verdict: 'support', problems: [] }, { photoIndex: 2, verdict: 'support', problems: [] },
      { photoIndex: 3, verdict: 'correct', problems: ['too_dark'] }, { photoIndex: 4, verdict: 'omit', problems: ['wrong_kind'] },
    ],
  },
})

const lastQuote = () => api.quoteVideo.mock.calls[api.quoteVideo.mock.calls.length - 1]!
beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  api.draftVideo.mockResolvedValue({ ok: true, saved: true })
  proj.list.mockReset()
  proj.list.mockResolvedValue({ ok: true, projects: [] })
  sessionStorage.clear()
  h.verified = false
  // jsdom has no <dialog>.showModal
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open') }
})
afterEach(cleanup)

describe('Crear and the AI permission', () => {
  const pick = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Elegir propiedad' }))
    fireEvent.click(await screen.findByText('Casa en Los Ejidos'))
  }
  it('the first time: the permission comes first; AUTORIZAR records it, then the request is made and the photo check page opens', async () => {
    api.readConsent.mockResolvedValue({ ok: true, granted: false })
    api.setConsent.mockResolvedValue({ ok: true, granted: true })
    api.requestVideo.mockResolvedValue({ ok: true, requestId: 'vr_9', projectId: 'p9' })
    at('/app/estudio', <CrearPage access={access()} />, '/app/estudio')
    await pick()
    fireEvent.click(screen.getByRole('button', { name: /crear/i }))
    expect(await screen.findByText('Crea con inteligencia artificial')).toBeTruthy()
    expect(api.requestVideo).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Autorizar y continuar' }))
    await waitFor(() => expect(api.requestVideo).toHaveBeenCalledTimes(1))
    expect(api.setConsent).toHaveBeenCalledWith({ accountKey: 'u1', uid: 'u1' }, true)
    expect(api.requestVideo.mock.calls[0]![1]).toEqual({ listingId: 'L1' })
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/video/vr_9')
  })
  it('«Ahora no» sends nothing anywhere', async () => {
    api.readConsent.mockResolvedValue({ ok: true, granted: false })
    at('/app/estudio', <CrearPage access={access()} />, '/app/estudio')
    await pick()
    fireEvent.click(screen.getByRole('button', { name: /crear/i }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ahora no' }))
    expect(api.setConsent).not.toHaveBeenCalled()
    expect(api.requestVideo).not.toHaveBeenCalled()
  })
  it('already authorised: no permission screen; a refusal is shown in our words; no property says so', async () => {
    api.readConsent.mockResolvedValue({ ok: true, granted: true })
    api.requestVideo.mockResolvedValue({ ok: false, code: 'too_few_photos', message: 'x' })
    at('/app/estudio', <CrearPage access={access()} />, '/app/estudio')
    fireEvent.click(screen.getByRole('button', { name: /crear/i }))
    expect(await screen.findByText('Elige primero la propiedad.')).toBeTruthy()
    await pick()
    fireEvent.click(screen.getByRole('button', { name: /crear/i }))
    expect(await screen.findByText('La propiedad necesita al menos 3 fotos que se puedan usar.')).toBeTruthy()
    expect(screen.queryByText('Crea con inteligencia artificial')).toBeNull()
  })
  it('a property attached from «Crear con IA» (?propiedad=) is already chosen', async () => {
    at('/app/estudio?propiedad=L1', <CrearPage access={access()} />, '/app/estudio')
    expect(await screen.findByTestId('chosen')).toBeTruthy()
  })
})

describe('Revisamos tus fotos', () => {
  const open = (r: unknown) => { api.readRequest.mockResolvedValue({ ok: true, request: r }); return at('/app/estudio/video/vr_1', <FotosPage access={access()} />, '/app/estudio/video/:requestId') }
  it('all good', async () => {
    open(req())
    expect(await screen.findByText('Tus 5 fotos sirven para el video.')).toBeTruthy()
    expect(screen.getByText('Tus fotos originales no cambian.')).toBeTruthy()
  })
  it('weak: which photos and why, the three choices; AI off by default means «continue»; AI on sends improve_ai and opens the options', async () => {
    api.chooseForRequest.mockResolvedValue({ ok: true })
    open(weak())
    expect(await screen.findByText('2 fotos pueden salir mal en el video.')).toBeTruthy()
    expect(screen.getByText('Oscura')).toBeTruthy()
    expect(screen.getByText('No muestra la propiedad')).toBeTruthy()
    expect(screen.getByText('La foto que no muestra la propiedad no se usa en el video.')).toBeTruthy()
    expect(screen.getByText('4 créditos')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^continuar$/i }))
    await waitFor(() => expect(api.chooseForRequest).toHaveBeenCalledWith({ accountKey: 'u1', uid: 'u1' }, 'vr_1', 'continue', expect.any(String)))
    cleanup()
    api.chooseForRequest.mockClear()
    open(weak())
    await screen.findByText('2 fotos pueden salir mal en el video.')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mejorar con IA' }))
    fireEvent.click(screen.getByRole('button', { name: /^continuar$/i }))
    await waitFor(() => expect(api.chooseForRequest.mock.calls[0]![2]).toBe('improve_ai'))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/video/vr_1/opciones')
  })
  it('«Subir mejores fotos» closes the request and opens the listing photos', async () => {
    api.chooseForRequest.mockResolvedValue({ ok: true })
    open(weak())
    await screen.findByText('2 fotos pueden salir mal en el video.')
    fireEvent.click(screen.getByRole('radio', { name: /Subir mejores fotos/ }))
    fireEvent.click(screen.getByRole('button', { name: /^continuar$/i }))
    await waitFor(() => expect(api.chooseForRequest.mock.calls[0]![2]).toBe('upload'))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/listings/L1/edit')
  })
  it('fewer than 3 usable: refused, nothing charged, no way to continue', async () => {
    open(req({ state: 'refused', analysis: { outcome: 'too_few', usable: 2, correctable: 0, weakPhotos: [], choices: [], photos: [{ photoIndex: 0, verdict: 'anchor', problems: [] }, { photoIndex: 1, verdict: 'support', problems: [] }, { photoIndex: 2, verdict: 'omit', problems: ['blurry'] }] } }))
    expect(await screen.findByText('Aún no podemos hacer el video.')).toBeTruthy()
    expect(screen.getByText('No se cobra nada.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /continuar/i })).toBeNull()
  })
  it('while the check runs it says so, then shows the result', async () => {
    api.readRequest.mockResolvedValueOnce({ ok: true, request: req({ state: 'analyzing', analysis: null }) }).mockResolvedValue({ ok: true, request: req() })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    at('/app/estudio/video/vr_1', <FotosPage access={access()} />, '/app/estudio/video/:requestId')
    expect(await screen.findByTestId('checking')).toBeTruthy()
    await vi.advanceTimersByTimeAsync(3000)
    expect(await screen.findByText('Tus 5 fotos sirven para el video.')).toBeTruthy()
    vi.useRealTimers()
  })
})

describe('Revisa tu video', () => {
  const quote = { quoteId: 'q1', credits: 34, balanceAtQuote: { available: 45 }, balanceAfter: 11, expiresAt: 1 }
  const open = (r = req({ choice: 'continue' }), a = access()) => { api.readRequest.mockResolvedValue({ ok: true, request: r }); return at('/app/estudio/video/vr_1/opciones', <OpcionesPage access={a} />, '/app/estudio/video/:requestId/opciones') }

  it('shows the cost once with the balance, the waiting line, and the four options with their info', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open()
    expect(await screen.findByText('34 créditos')).toBeTruthy()
    expect(screen.getByText('45 créditos')).toBeTruthy()
    expect(screen.getByText('11 créditos')).toBeTruthy()
    expect(screen.getByText('Te avisamos cuando esté listo')).toBeTruthy()
    // decision 2026-12-25 (ADR-121): no number of minutes promised
    expect(screen.getByText('Tarda un rato. No tienes que esperar aquí.')).toBeTruthy()
    expect(screen.queryByText(/Te avisamos cuando esté listo\.$/)).toBeNull()
    expect(screen.getAllByText(/34 créditos/)).toHaveLength(1)
    expect(screen.queryByRole('checkbox', { name: 'Incluir el logo de mi inmobiliaria' })).toBeNull() // members only
  })
  it('the info popover opens above the icon with the drawn words; Escape and a tap outside close it', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open()
    await screen.findByText('34 créditos')
    const btn = screen.getByRole('button', { name: 'Qué significa: Mostrar «Hecho con IA» en todo el video' })
    fireEvent.click(btn)
    expect(screen.getByRole('note').textContent).toContain('Pone la etiqueta «Hecho con IA» durante todo el video.') // decision 2026-12-25 (ADR-121)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('note')).toBeNull()
    fireEvent.click(btn)
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('note')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Qué significa: Incluir mi foto de perfil' }))
    expect(screen.getByRole('note').textContent).toBe('Tu foto aparece en el cierre del video, para que sepan con quién hablar.')
  })
  it('«Incluir mi teléfono verificado»: only with a verified phone, off by default, sent only when ticked', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open()
    await screen.findByText('34 créditos')
    expect(screen.queryByRole('checkbox', { name: 'Incluir mi teléfono verificado' })).toBeNull()
    cleanup()
    h.verified = true
    sessionStorage.clear()
    open()
    await screen.findByText('34 créditos')
    const box = screen.getByRole('checkbox', { name: 'Incluir mi teléfono verificado' })
    expect(box.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'Qué significa: Incluir mi teléfono verificado' }))
    expect(screen.getByRole('note').textContent).toBe('Tu número verificado aparece en el cierre del video para que te llamen o escriban.')
    fireEvent.click(box)
    api.generateVideo.mockResolvedValue({ ok: true, started: { jobId: 'j', projectId: 'p', credits: 34 } })
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' }))
    await waitFor(() => expect(api.generateVideo).toHaveBeenCalled())
    expect(lastQuote()[2]).toMatchObject({ options: { showPhone: true } })
  })
  it('«Quién presenta el video»: first in «Qué incluir», Mujer chosen as it comes, Hombre one tap away; no voice-over option', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    api.generateVideo.mockResolvedValue({ ok: true, started: { jobId: 'job_q1', projectId: 'p1', credits: 34 } })
    open()
    await screen.findByText('34 créditos')
    const group = screen.getByRole('radiogroup', { name: 'Quién presenta el video' })
    expect(within(group).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Mujer', 'Hombre'])
    expect(screen.getByRole('radio', { name: 'Mujer' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Hombre' }).getAttribute('aria-checked')).toBe('false')
    // the row opens the list: nothing of «Qué incluir» comes before it
    const rows = screen.getAllByRole('checkbox').filter((c) => !c.closest('aside'))
    expect(group.compareDocumentPosition(rows[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: /voz en off/i })).toBeNull()
    expect(screen.queryByText(/voz en off/i)).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Hombre' }))
    expect(screen.getByRole('radio', { name: 'Hombre' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Mujer' }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' }))
    await waitFor(() => expect(api.generateVideo).toHaveBeenCalled())
    expect(lastQuote()[2].options).toMatchObject({ presenter: 'man' })
    expect(lastQuote()[2].options).not.toHaveProperty('voiceOver')
  })
  it('the presenter is sent even when she never touches it, and a voice-over saved by an older server is never sent back', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    api.generateVideo.mockResolvedValue({ ok: true, started: { jobId: 'job_q1', projectId: 'p1', credits: 34 } })
    open(req({ choice: 'continue', quoteId: 'q0', options: { ...OPTS, voiceOver: true } }))
    await screen.findByText('34 créditos')
    expect(screen.getByRole('radio', { name: 'Mujer' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' }))
    await waitFor(() => expect(api.generateVideo).toHaveBeenCalled())
    expect(lastQuote()[2].options).toMatchObject({ presenter: 'woman' })
    expect(lastQuote()[2].options).not.toHaveProperty('voiceOver')
  })
  it('left before generating and opened again in another tab: the drawn defaults, not everything off (staging, 2026-12-25)', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open(req({ choice: 'continue', options: { ...OPTS, presenter: 'woman', voiceOver: true } }), access({ company: { inmId: 'X', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' } }))
    await screen.findByText('34 créditos')
    expect(screen.getByRole('checkbox', { name: 'Incluir mi foto de perfil' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('checkbox', { name: 'Incluir el logo de mi inmobiliaria' }).getAttribute('aria-checked')).toBe('true')
  })
  it('a request kept with Hombre (a retry, or a cancel) opens with Hombre chosen', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open(req({ choice: 'continue', quoteId: 'q0', options: { ...OPTS, presenter: 'man' } }))
    await screen.findByText('34 créditos')
    expect(screen.getByRole('radio', { name: 'Hombre' }).getAttribute('aria-checked')).toBe('true')
  })
  it('the choice survives the trip to Comprar créditos and back', async () => {
    api.quoteVideo.mockResolvedValue({ ok: false, code: 'insufficient_credits', message: 'x', credits: 34, shortfall: 4 })
    open()
    await screen.findByText('No te alcanzan los créditos para esto.')
    fireEvent.click(screen.getByRole('radio', { name: 'Hombre' }))
    fireEvent.click(screen.getByRole('button', { name: /Comprar créditos/ }))
    await screen.findByTestId('where')
    expect(lastQuote()[2].options).toMatchObject({ presenter: 'man' })
    cleanup()
    // back on the page (the server may answer with a request that never saw the choice): her tab remembers it
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open()
    await screen.findByText('34 créditos')
    expect(screen.getByRole('radio', { name: 'Hombre' }).getAttribute('aria-checked')).toBe('true')
  })
  // decision 2026-12-25 (coordinator, STU-QUESTION): a new video is «hasta 90 segundos»
  it('the format line promises up to 90 seconds', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open()
    await screen.findByText('34 créditos')
    const text = (document.body.textContent ?? '').replace(/\u00a0/g, ' ') // the words never break between «hasta 90»
    expect(text).toContain('hasta 90 segundos')
    expect(text).toContain('hasta 90 s')
    expect(text).not.toMatch(/20 a 40/)
  })
  it('a phone or a link in her line is stopped before anything is sent', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open()
    await screen.findByText('34 créditos')
    fireEvent.change(screen.getByLabelText(/Una línea tuya/), { target: { value: 'llama al 987 654 321' } })
    expect(screen.getByText('Escribe solo palabras: sin teléfonos, enlaces ni correos.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Generar video' }).getAttribute('aria-disabled')).toBe('true')
  })
  it('GENERAR quotes again with her picks, then starts; one job; goes to «Creando tu video»', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    api.generateVideo.mockResolvedValue({ ok: true, started: { jobId: 'job_q1', projectId: 'p1', credits: 34 } })
    open()
    await screen.findByText('34 créditos')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mostrar «Hecho con IA» en todo el video' }))
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' }))
    await waitFor(() => expect(api.generateVideo).toHaveBeenCalledWith({ accountKey: 'u1', uid: 'u1' }, 'q1', 34, 'generate-q1'))
    const lq = lastQuote()
    expect(lq[2]).toMatchObject({ options: { aiLabelWholeVideo: true, presenter: 'woman' }, notifyBy: ['app', 'email'], userLine: '' })
    expect(lq[2].options).not.toHaveProperty('voiceOver')
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/creando/p1/job_q1?pedido=vr_1')
  })
  it('a changed price is shown, never charged blind', async () => {
    api.quoteVideo.mockResolvedValueOnce({ ok: true, quote }).mockResolvedValueOnce({ ok: true, quote: { ...quote, quoteId: 'q2', credits: 40 } })
    open()
    await screen.findByText('34 créditos')
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' }))
    expect(await screen.findByText('El precio cambió. Revisa el costo y vuelve a tocar Generar video.')).toBeTruthy()
    expect(api.generateVideo).not.toHaveBeenCalled()
    expect(screen.getByText('40 créditos')).toBeTruthy()
  })
  it('not enough credits: the shortfall, COMPRAR CRÉDITOS (to the existing page, options kept), GENERAR off', async () => {
    api.quoteVideo.mockResolvedValue({ ok: false, code: 'insufficient_credits', message: 'x', credits: 34, shortfall: 4 })
    open(req({ choice: 'improve_ai', aiPhotos: { count: 2, credits: 4 } }))
    expect(await screen.findByText('No te alcanzan los créditos para esto.')).toBeTruthy()
    expect(screen.getByText('Te faltan')).toBeTruthy()
    expect(screen.getByText('30 del video y 4 por mejorar 2 fotos con IA.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Generar video' }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: /Comprar créditos/ }))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/comprar?pedido=vr_1&faltan=4')
    expect(sessionStorage.getItem('oqupa.estudio.pedido')).toBe('vr_1')
    expect(lastQuote()[2]).toMatchObject({ notifyBy: ['app', 'email'] })
  })
  it('a member who may not spend the company\'s credits sees PEDIR APROBACIÓN and the 72 hours line; the answer is a waiting strip', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote: { ...quote, balanceAtQuote: null, balanceAfter: null } })
    api.generateVideo.mockResolvedValue({ ok: true, started: { spendRequest: true, expiresAt: 5 } })
    open(req({ choice: 'continue' }), access({ company: { inmId: 'X', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }, canBuy: false }))
    expect(await screen.findByText('Tu inmobiliaria pide aprobación para gastar créditos.')).toBeTruthy()
    expect(screen.getByText('Tu pedido espera hasta 72 horas.')).toBeTruthy()
    expect(screen.queryByText('Saldo después')).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'Incluir el logo de mi inmobiliaria' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Pedir aprobación' }))
    expect(await screen.findByText('Pedimos la aprobación. Tu pedido espera hasta 72 horas.')).toBeTruthy()
  })
  it('after a cancel: the strip, and everything is as she left it', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    api.readRequest.mockResolvedValue({ ok: true, request: req({ choice: 'continue', userLine: 'la piscina', options: { ...OPTS, presenter: 'man' } }) })
    at('/app/estudio/video/vr_1/opciones?cancelado=1', <OpcionesPage access={access()} />, '/app/estudio/video/:requestId/opciones')
    expect(await screen.findByText('Cancelaste este proyecto antes de empezar. Tus créditos se liberaron.')).toBeTruthy()
    expect((screen.getByLabelText(/Una línea tuya/) as HTMLInputElement).value).toBe('la piscina')
    expect(screen.getByRole('radio', { name: 'Hombre' }).getAttribute('aria-checked')).toBe('true')
  })
  it('a request still without its photo choice goes back to the photo check', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open(weak())
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/video/vr_1')
  })
})

describe('Creando tu video', () => {
  const open = (status: Record<string, unknown>) => {
    api.videoStatus.mockResolvedValue({ ok: true, video: status })
    api.readProject.mockResolvedValue({ ok: false, code: 'x', message: 'x' })
    return at('/app/estudio/creando/p1/job_q1?pedido=vr_1', <ProgresoPage access={access()} />, '/app/estudio/creando/:projectId/:jobId')
  }
  it('working before any paid step: the reservation, the five stages, leaving is fine, cancel is offered', async () => {
    open({ state: 'working', versionId: 'v1', canCancel: true, stage: 'preparing', credits: 34 })
    expect(await screen.findByText('Reservamos 34 créditos para tu video. Se usan cuando esté listo.')).toBeTruthy()
    expect(screen.getByText('Tarda un rato. Puedes salir de esta página y seguir usando Oqupa: te avisamos cuando esté listo.')).toBeTruthy() // decision 2026-12-25 (ADR-121)
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(5)
    expect((screen.getByRole('button', { name: 'Cancelar proyecto' }) as HTMLButtonElement).disabled).toBe(false)
  })
  it('cancel: the safe choice VOLVER, then CANCELAR PROYECTO returns to the options with the strip', async () => {
    api.cancelJob.mockResolvedValue({ ok: true })
    open({ state: 'working', versionId: 'v1', canCancel: true, stage: 'preparing', credits: 34 })
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar proyecto' }))
    const dialog = await screen.findByTestId('cancel-dialog')
    expect(within(dialog).getByText('¿Cancelar este proyecto?')).toBeTruthy()
    expect(dialog.textContent).toContain('Todavía no gastamos nada en crearlo. Tus 34 créditos se liberan y lo que elegiste queda guardado.')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar proyecto' }))
    await waitFor(() => expect(api.cancelJob).toHaveBeenCalledWith({ accountKey: 'u1', uid: 'u1' }, 'job_q1', 'cancel-job_q1'))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/video/vr_1/opciones?cancelado=1')
  })
  it('after the first paid step: «Ya empezamos a crearlo.» and the button is off', async () => {
    open({ state: 'working', versionId: 'v1', canCancel: false, stage: 'editing', credits: 34 })
    expect(await screen.findByText('Ya empezamos a crearlo.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Cancelar proyecto' }) as HTMLButtonElement).disabled).toBe(true)
  })
  it('a cancel the server refuses (already started) closes the window and says so', async () => {
    api.cancelJob.mockResolvedValue({ ok: false, code: 'already_started', message: 'x' })
    open({ state: 'working', versionId: 'v1', canCancel: true, stage: 'generating', credits: 34 })
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar proyecto' }))
    const dialog = await screen.findByTestId('cancel-dialog')
    api.videoStatus.mockResolvedValue({ ok: true, video: { state: 'working', versionId: 'v1', canCancel: false, stage: 'editing', credits: 34 } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar proyecto' }))
    expect(await screen.findByText('Ya empezamos a crearlo.')).toBeTruthy()
  })
  // STU-PROGRESS: the server tells the real phase; each drawn step lights when its work runs.
  const current = () => screen.getAllByRole('listitem').filter((li) => li.getAttribute('aria-current') === 'step').map((li) => li.textContent)
  it('while the editor plans: «Generando tu video» is the step under way, the music is still ahead', async () => {
    open({ state: 'working', versionId: 'v1', canCancel: false, stage: 'generating', credits: 34 })
    await screen.findByText('Ya empezamos a crearlo.')
    expect(current()).toEqual(['Generando tu video'])
  })
  it('while the music is made: «Preparando la música» is the step under way, the ones before it are done', async () => {
    open({ state: 'working', versionId: 'v1', canCancel: false, stage: 'music', credits: 34 })
    await screen.findByText('Ya empezamos a crearlo.')
    expect(current()).toEqual(['Preparando la música'])
    expect(stageIndex('music')).toBe(3)
  })
  it('while the video is edited and checked: «Editando tu video»', async () => {
    open({ state: 'working', versionId: 'v1', canCancel: false, stage: 'editing', credits: 34 })
    await screen.findByText('Ya empezamos a crearlo.')
    expect(current()).toEqual(['Editando tu video'])
  })
  it('ready: the video is in Mis proyectos', async () => {
    open({ state: 'ready', versionId: 'v1', credits: 34 })
    expect(await screen.findByText('Tu video está listo.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver video' }).getAttribute('href')).toBe('/app/estudio/proyectos/p1')
  })
})

// ---- STU-UX-NAV: never lost, never stuck ----------------------------------------------------------------------------------------
const JOB = { projectId: 'p1', jobId: 'job_q1', state: 'working' as const }

describe('STU-UX-NAV: a request that already has its video', () => {
  it('«Revisamos tus fotos» sends her straight to «Creando tu video» for that job, in place of the photo check', async () => {
    api.readRequest.mockResolvedValue({ ok: true, request: req({ quoteId: 'q1', job: JOB }) })
    at('/app/estudio/video/vr_1', <FotosPage access={access()} />, '/app/estudio/video/:requestId')
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/creando/p1/job_q1?pedido=vr_1')
    expect(screen.getByTestId('navtype').textContent).toBe('REPLACE')
    expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull()
  })
  it('«Revisa tu video» does the same: no greyed GENERAR, no red «Ya empezamos a crearlo»', async () => {
    api.readRequest.mockResolvedValue({ ok: true, request: req({ choice: 'continue', quoteId: 'q1', job: JOB }) })
    at('/app/estudio/video/vr_1/opciones', <OpcionesPage access={access()} />, '/app/estudio/video/:requestId/opciones')
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/creando/p1/job_q1?pedido=vr_1')
    expect(api.quoteVideo).not.toHaveBeenCalled()
  })
  it('a delivered video: its page', async () => {
    api.readRequest.mockResolvedValue({ ok: true, request: req({ quoteId: 'q1', job: { ...JOB, state: 'ready' } }) })
    at('/app/estudio/video/vr_1/opciones', <OpcionesPage access={access()} />, '/app/estudio/video/:requestId/opciones')
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/proyectos/p1')
  })
  it('a quote refused «already started» (the job began in another tab) reads the request again and opens the video; never an alert', async () => {
    api.readRequest.mockResolvedValueOnce({ ok: true, request: req({ choice: 'continue' }) }).mockResolvedValue({ ok: true, request: req({ choice: 'continue', quoteId: 'q1', job: JOB }) })
    api.quoteVideo.mockResolvedValue({ ok: false, code: 'already_started', message: 'x' })
    at('/app/estudio/video/vr_1/opciones', <OpcionesPage access={access()} />, '/app/estudio/video/:requestId/opciones')
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/creando/p1/job_q1?pedido=vr_1')
    expect(screen.queryByText('Ya empezamos a crearlo.')).toBeNull()
  })
})

describe('STU-UX-NAV: the request screens resume where she stopped and keep history short', () => {
  it('a request whose options were already priced opens «Revisa tu video» from the photo-check address', async () => {
    api.readRequest.mockResolvedValue({ ok: true, request: req({ quoteId: 'q1' }) })
    at('/app/estudio/video/vr_1', <FotosPage access={access()} />, '/app/estudio/video/:requestId')
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/video/vr_1/opciones')
  })
  it('CONTINUAR replaces the photo check (Back from the options goes to Crear, not to a check already done)', async () => {
    api.readRequest.mockResolvedValue({ ok: true, request: req() })
    at('/app/estudio/video/vr_1', <FotosPage access={access()} />, '/app/estudio/video/:requestId')
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar' }))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/video/vr_1/opciones')
    expect(screen.getByTestId('navtype').textContent).toBe('REPLACE')
  })
  it('GENERAR replaces «Revisa tu video»: Back from «Creando tu video» never lands on a dead options page', async () => {
    api.readRequest.mockResolvedValue({ ok: true, request: req({ choice: 'continue' }) })
    api.quoteVideo.mockResolvedValue({ ok: true, quote: { quoteId: 'q1', credits: 34, balanceAtQuote: { available: 45 }, balanceAfter: 11, expiresAt: 1 } })
    api.generateVideo.mockResolvedValue({ ok: true, started: { jobId: 'job_q1', projectId: 'p1', credits: 34 } })
    at('/app/estudio/video/vr_1/opciones', <OpcionesPage access={access()} />, '/app/estudio/video/:requestId/opciones')
    await screen.findByText('34 créditos')
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' }))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/creando/p1/job_q1?pedido=vr_1')
    expect(screen.getByTestId('navtype').textContent).toBe('REPLACE')
  })
  it('«Volver a intentarlo» after a failed check, and «Volver y cambiar», keep the property attached', async () => {
    api.readRequest.mockResolvedValue({ ok: true, request: req({ state: 'failed' }) })
    at('/app/estudio/video/vr_1', <FotosPage access={access()} />, '/app/estudio/video/:requestId')
    expect((await screen.findByRole('link', { name: 'Volver a intentarlo' })).getAttribute('href')).toBe('/app/estudio?propiedad=L1')
    cleanup()
    api.readRequest.mockResolvedValue({ ok: true, request: req({ choice: 'continue' }) })
    api.quoteVideo.mockResolvedValue({ ok: true, quote: { quoteId: 'q1', credits: 34, balanceAtQuote: { available: 45 }, balanceAfter: 11, expiresAt: 1 } })
    at('/app/estudio/video/vr_1/opciones', <OpcionesPage access={access()} />, '/app/estudio/video/:requestId/opciones')
    expect((await screen.findByRole('link', { name: 'Volver y cambiar' })).getAttribute('href')).toBe('/app/estudio?propiedad=L1')
  })
})

describe('STU-UX-NAV: Crear', () => {
  const Back = () => { const n = useNavigate(); return <button type="button" onClick={() => n(-1)}>ATRÁS</button> }
  it('the property picker closes on the browser\'s Back and she stays on Crear', async () => {
    render(<MemoryRouter initialEntries={['/app/negocio', '/app/estudio']} initialIndex={1}><Routes>
      <Route path="/app/estudio" element={<><CrearPage access={access()} /><Back /></>} />
      <Route path="*" element={<Where />} />
    </Routes></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Elegir propiedad' }))
    expect(await screen.findByTestId('picker')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'ATRÁS' }))
    await waitFor(() => expect(screen.queryByTestId('picker')).toBeNull())
    expect(screen.getByRole('heading', { name: '¿Qué quieres crear hoy?' })).toBeTruthy()
  })
  it('picking a property closes the picker and Back then leaves Crear (no extra entry left behind)', async () => {
    render(<MemoryRouter initialEntries={['/app/negocio', '/app/estudio']} initialIndex={1}><Routes>
      <Route path="/app/estudio" element={<><CrearPage access={access()} /><Back /></>} />
      <Route path="*" element={<Where />} />
    </Routes></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Elegir propiedad' }))
    fireEvent.click(await screen.findByText('Casa en Los Ejidos'))
    expect(await screen.findByTestId('chosen')).toBeTruthy()
    await waitFor(() => expect(screen.queryByTestId('picker')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'ATRÁS' }))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/negocio')
  })
  it('the Crear / Mis proyectos switch replaces the history entry', async () => {
    at('/app/estudio', <CrearPage access={access()} />, '/app/estudio')
    fireEvent.click(screen.getByRole('link', { name: 'Mis proyectos' }))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/proyectos')
    expect(screen.getByTestId('navtype').textContent).toBe('REPLACE')
  })
  it('TU SALDO opens Movimientos (where COMPRAR CRÉDITOS is)', async () => {
    at('/app/estudio', <CrearPage access={access()} />, '/app/estudio')
    const pill = await screen.findByRole('link', { name: /Tu saldo/i })
    expect(pill.getAttribute('href')).toBe('/app/estudio/movimientos')
    expect(pill.textContent).toContain('45')
  })
  it('«Tus proyectos recientes» (w-ea-crear): her three latest projects, named after the property, and «Ver todos»', async () => {
    const r = (id: string, o: Record<string, unknown> = {}) => ({ projectId: id, title: 'Video de la propiedad', kind: 'video', status: 'ready', via: 'oqupa_ia', listingId: 'L1', favorite: false, currentVersionId: 'v1', createdAtMs: 1, updatedAtMs: Date.now() - 7_200_000, ...o })
    proj.list.mockResolvedValue({ ok: true, projects: [r('a', { status: 'running', currentVersionId: null }), r('b'), r('c'), r('d')] })
    at('/app/estudio', <CrearPage access={access()} />, '/app/estudio')
    const section = await screen.findByRole('region', { name: 'Tus proyectos recientes' })
    const links = within(section).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/app/estudio/proyectos', '/app/estudio/proyectos/a', '/app/estudio/proyectos/b', '/app/estudio/proyectos/c'])
    expect(links[1]!.textContent).toContain('Casa en Castilla')
    expect(links[1]!.textContent).toContain('Generando tu video')
    expect(links[2]!.textContent).toContain('Lista · hace 2 horas')
    expect(within(section).getByRole('link', { name: 'Ver todos' })).toBeTruthy()
  })
  it('no projects yet: the section is not drawn', async () => {
    at('/app/estudio', <CrearPage access={access()} />, '/app/estudio')
    await screen.findByRole('link', { name: /Tu saldo/i })
    expect(screen.queryByRole('region', { name: 'Tus proyectos recientes' })).toBeNull()
  })
})

describe('STU-UX-NAV: Creando tu video', () => {
  const open = (status: unknown) => {
    api.videoStatus.mockResolvedValue(status)
    api.readProject.mockResolvedValue({ ok: false, code: 'x', message: 'x' })
    return at('/app/estudio/creando/p1/job_q1?pedido=vr_1', <ProgresoPage access={access()} />, '/app/estudio/creando/:projectId/:jobId')
  }
  it('a job that is not there: «No encontramos este proyecto» and the way to Mis proyectos, never «revisa tu internet»', async () => {
    open({ ok: false, code: 'not_found', message: 'x' })
    expect(await screen.findByText(/No encontramos este proyecto/)).toBeTruthy()
    expect(screen.queryByText(/Revisa tu internet/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Mis proyectos' }))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/proyectos')
  })
  it('on a phone the steps come right under the title (the video box is for computers, m-w-ea-progreso)', async () => {
    open({ ok: true, video: { state: 'working', versionId: 'v1', canCancel: true, stage: 'preparing', credits: 34 } })
    await screen.findByText('Reservamos 34 créditos para tu video. Se usan cuando esté listo.')
    expect(screen.getByTestId('video-box').className).toMatch(/(^|\s)hidden(\s|$)/)
    expect(screen.getByTestId('video-box').className).toContain('md:flex')
  })
  it('the reserved-credits line has its place before the status arrives, so nothing jumps', async () => {
    api.videoStatus.mockReturnValue(new Promise(() => {}))
    api.readProject.mockResolvedValue({ ok: false, code: 'x', message: 'x' })
    at('/app/estudio/creando/p1/job_q1?pedido=vr_1', <ProgresoPage access={access()} />, '/app/estudio/creando/:projectId/:jobId')
    expect(screen.getByTestId('reserved-space')).toBeTruthy()
  })
})

describe('STU-UX-NAV: a failed job and an older server', () => {
  it('a failed job opens the drawn failure screen (the project page), not the steps with a spinner and a red line', async () => {
    api.videoStatus.mockResolvedValue({ ok: true, video: { state: 'failed', versionId: 'v1' } })
    api.readProject.mockResolvedValue({ ok: false, code: 'x', message: 'x' })
    at('/app/estudio/creando/p1/job_q1?pedido=vr_1', <ProgresoPage access={access()} />, '/app/estudio/creando/:projectId/:jobId')
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/proyectos/p1')
    expect(screen.getByTestId('navtype').textContent).toBe('REPLACE')
  })
  it('«already started» with no video named: one more read, then the sentence in ink (no alert), and no endless asking', async () => {
    api.readRequest.mockResolvedValue({ ok: true, request: req({ choice: 'continue' }) })
    api.quoteVideo.mockResolvedValue({ ok: false, code: 'already_started', message: 'x' })
    at('/app/estudio/video/vr_1/opciones', <OpcionesPage access={access()} />, '/app/estudio/video/:requestId/opciones')
    const line = await screen.findByText('Ya empezamos a crearlo.')
    expect(line.closest('[role="status"]')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    await new Promise((r) => setTimeout(r, 50))
    expect(api.readRequest.mock.calls.length).toBeLessThanOrEqual(2)
    expect(screen.getByRole('button', { name: 'Generar video' }).getAttribute('aria-disabled')).toBe('true')
  })
})

describe('STU-DRAFT: her choices follow her account', () => {
  const quote = { quoteId: 'q1', credits: 34, balanceAtQuote: { available: 45 }, balanceAfter: 11, expiresAt: 1 }
  const LINE_BOX = () => screen.getByLabelText(/Una línea tuya/) as HTMLInputElement
  const open = (r = req({ choice: 'continue' }), a = access()) => { api.readRequest.mockResolvedValue({ ok: true, request: r }); return at('/app/estudio/video/vr_1/opciones', <OpcionesPage access={a} />, '/app/estudio/video/:requestId/opciones') }
  const pause = (ms = 1500) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const saved = () => api.draftVideo.mock.calls.map((c) => c[2] as Record<string, unknown>)
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
  })
  afterEach(() => { vi.useRealTimers() })

  it('opening the page saves nothing (no cost for a look)', async () => {
    open()
    await screen.findByText('34 créditos')
    await pause(10_000)
    expect(api.draftVideo).not.toHaveBeenCalled()
  })

  it('a change is kept on the request after a pause: all her picks in one save, with the time of the change', async () => {
    open()
    await screen.findByText('34 créditos')
    fireEvent.click(screen.getByRole('radio', { name: 'Hombre' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mostrar «Hecho con IA» en todo el video' }))
    fireEvent.change(LINE_BOX(), { target: { value: 'Con piscina' } })
    await pause(500)
    expect(api.draftVideo).not.toHaveBeenCalled() // still typing
    await pause()
    expect(api.draftVideo).toHaveBeenCalledTimes(1)
    expect(saved()[0]).toEqual({ options: { profilePhoto: true, agencyLogo: false, aiLabelWholeVideo: true, showPhone: false, presenter: 'man' }, userLine: 'Con piscina', notifyBy: ['app', 'email'] })
    expect(typeof api.draftVideo.mock.calls[0]![3]).toBe('number')
    expect(api.quoteVideo).toHaveBeenCalledTimes(1) // no new price for a change: only GENERAR quotes with her picks
  })

  it('putting a pick back to what is kept sends nothing more', async () => {
    open()
    await screen.findByText('34 créditos')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mostrar «Hecho con IA» en todo el video' }))
    await pause()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mostrar «Hecho con IA» en todo el video' }))
    await pause()
    expect(api.draftVideo).toHaveBeenCalledTimes(2) // on, then off again: the server holds «off» only after the second
    api.draftVideo.mockClear()
    await pause(10_000)
    expect(api.draftVideo).not.toHaveBeenCalled()
  })

  it('leaving the page sends what is waiting at once', async () => {
    const view = open()
    await screen.findByText('34 créditos')
    fireEvent.change(LINE_BOX(), { target: { value: 'Salgo ya' } })
    expect(api.draftVideo).not.toHaveBeenCalled()
    view.unmount()
    await act(async () => { await Promise.resolve() })
    expect(api.draftVideo).toHaveBeenCalledTimes(1)
    expect(saved()[0]).toMatchObject({ userLine: 'Salgo ya' })
  })

  it('a new device (no tab copy) opens with what the server kept, with no save', async () => {
    open(req({ choice: 'continue', draftAt: 5000, userLine: 'Desde mi otro equipo', notifyBy: ['email'], options: { ...OPTS, aiLabelWholeVideo: true, presenter: 'man' } }))
    await screen.findByText('34 créditos')
    expect(LINE_BOX().value).toBe('Desde mi otro equipo')
    expect(screen.getByRole('radio', { name: 'Hombre' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('checkbox', { name: 'Mostrar «Hecho con IA» en todo el video' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('checkbox', { name: 'Incluir mi foto de perfil' }).getAttribute('aria-checked')).toBe('false') // unticked on purpose: kept as is
    await pause(10_000)
    expect(api.draftVideo).not.toHaveBeenCalled()
  })

  it('this tab\'s copy is newer than the server\'s draft: it wins, and is kept on the request once', async () => {
    sessionStorage.setItem('oqupa.estudio.picks.vr_1', JSON.stringify({ options: { profilePhoto: true, agencyLogo: false, aiLabelWholeVideo: false, showPhone: false }, presenter: 'woman', line: 'Más nueva', notifyBy: ['app'], at: 9000 }))
    open(req({ choice: 'continue', draftAt: 5000, userLine: 'Más vieja' }))
    await screen.findByText('34 créditos')
    expect(LINE_BOX().value).toBe('Más nueva')
    await pause()
    expect(api.draftVideo).toHaveBeenCalledTimes(1)
    expect(saved()[0]).toMatchObject({ userLine: 'Más nueva', notifyBy: ['app'] })
  })

  it('the server\'s draft is newer than this tab\'s copy: the server wins and nothing is saved', async () => {
    sessionStorage.setItem('oqupa.estudio.picks.vr_1', JSON.stringify({ options: { profilePhoto: true, agencyLogo: false, aiLabelWholeVideo: false, showPhone: false }, presenter: 'woman', line: 'Vieja', notifyBy: ['app'], at: 1000 }))
    open(req({ choice: 'continue', draftAt: 5000, userLine: 'Del otro equipo' }))
    await screen.findByText('34 créditos')
    expect(LINE_BOX().value).toBe('Del otro equipo')
    await pause(5000)
    expect(api.draftVideo).not.toHaveBeenCalled()
  })

  it('odd saved values never stop the page opening: the bad field is ignored, the rest is kept', async () => {
    open(req({ choice: 'continue', draftAt: 5000, userLine: 'llama 987654321', notifyBy: [], options: { ...OPTS, aiLabelWholeVideo: true } }))
    await screen.findByText('34 créditos')
    expect(LINE_BOX().value).toBe('')
    expect(screen.getByRole('checkbox', { name: 'Mostrar «Hecho con IA» en todo el video' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('button', { name: 'Generar video' }).getAttribute('aria-disabled')).not.toBe('true')
  })

  it('a failed save is silent; the next change sends everything again', async () => {
    api.draftVideo.mockResolvedValueOnce({ ok: false, code: 'error', message: 'x' })
    open()
    await screen.findByText('34 créditos')
    fireEvent.change(LINE_BOX(), { target: { value: 'Uno' } })
    await pause()
    expect(api.draftVideo).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
    await pause(20_000)
    expect(api.draftVideo).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('radio', { name: 'Hombre' }))
    await pause()
    expect(api.draftVideo).toHaveBeenCalledTimes(2)
    expect(saved()[1]).toMatchObject({ userLine: 'Uno', options: { presenter: 'man' } })
  })

  it('a line the server would refuse is not sent; the other choices still are', async () => {
    open()
    await screen.findByText('34 créditos')
    fireEvent.change(LINE_BOX(), { target: { value: 'llama al 987 654 321' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Hombre' }))
    await pause()
    expect(saved()[0]).toMatchObject({ options: { presenter: 'man' } })
    expect(saved()[0]).not.toHaveProperty('userLine')
  })

  it('GENERAR uses exactly what is on screen: the waiting save goes first, then the quote with her picks, and nothing is saved after', async () => {
    const calls: string[] = []
    api.draftVideo.mockImplementation(async () => { calls.push('draft'); return { ok: true, saved: true } })
    api.quoteVideo.mockImplementation(async () => { calls.push('quote'); return { ok: true, quote } })
    api.generateVideo.mockImplementation(async () => { calls.push('generate'); return { ok: true, started: { jobId: 'job_q1', projectId: 'p1', credits: 34 } } })
    open()
    await screen.findByText('34 créditos')
    calls.length = 0
    fireEvent.change(LINE_BOX(), { target: { value: 'Lo que veo' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Hombre' }))
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' })) // before the pause is over
    await waitFor(() => expect(api.generateVideo).toHaveBeenCalled())
    expect(calls).toEqual(['draft', 'quote', 'generate'])
    expect(lastQuote()[2]).toMatchObject({ userLine: 'Lo que veo', options: { presenter: 'man' } })
    await pause(10_000)
    expect(api.draftVideo).toHaveBeenCalledTimes(1) // none after GENERAR
  })

  it('a GENERAR that is refused hands saving back: the next change is kept again', async () => {
    api.quoteVideo.mockResolvedValueOnce({ ok: true, quote }).mockResolvedValueOnce({ ok: false, code: 'stale_price', message: 'No pudimos.' })
    open()
    await screen.findByText('34 créditos')
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' }))
    await waitFor(() => expect(api.quoteVideo).toHaveBeenCalledTimes(2))
    await pause()
    api.draftVideo.mockClear()
    fireEvent.change(LINE_BOX(), { target: { value: 'Sigo editando' } })
    await pause()
    expect(api.draftVideo).toHaveBeenCalledTimes(1)
  })

  it('a request whose video already started is never saved over', async () => {
    open(req({ choice: 'continue', job: { projectId: 'p1', jobId: 'job_1', state: 'working' } }))
    await pause(5000)
    expect(api.draftVideo).not.toHaveBeenCalled()
  })

  it('COMPRAR CRÉDITOS keeps her picks first, then opens the purchase', async () => {
    api.quoteVideo.mockResolvedValue({ ok: false, code: 'insufficient_credits', message: 'x', credits: 34, shortfall: 4 })
    open()
    await screen.findByText('No te alcanzan los créditos para esto.')
    fireEvent.change(LINE_BOX(), { target: { value: 'Antes de comprar' } })
    fireEvent.click(screen.getByRole('button', { name: /Comprar créditos/ }))
    await screen.findByTestId('where')
    expect(saved()[0]).toMatchObject({ userLine: 'Antes de comprar' })
    expect(lastQuote()[2]).toMatchObject({ userLine: 'Antes de comprar' })
  })
})

describe('STU-SHAPE-WEB: the shape of the video (decision 2026-12-25, ADR-121)', () => {
  const quote = { quoteId: 'q1', credits: 34, balanceAtQuote: { available: 45 }, balanceAfter: 11, expiresAt: 1 }
  const open = (over: Record<string, unknown> = {}) => { api.readRequest.mockResolvedValue({ ok: true, request: req({ choice: 'continue', ...over }) }); return at('/app/estudio/video/vr_1/opciones', <OpcionesPage access={access()} />, '/app/estudio/video/:requestId/opciones') }
  const SUPPORTED = { shapes: ['vertical', 'landscape'] }

  it('a server that does not say it makes horizontal videos: no choice, nothing sent, the page as before', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    api.generateVideo.mockResolvedValue({ ok: true, started: { jobId: 'job_q1', projectId: 'p1', credits: 34 } })
    open()
    await screen.findByText('34 créditos')
    expect(screen.queryByRole('radiogroup', { name: 'Formato' })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Hombre' }))
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' }))
    await waitFor(() => expect(api.generateVideo).toHaveBeenCalled())
    expect(lastQuote()[2].options).not.toHaveProperty('shape')
  })
  it('with support: two tiles, Vertical chosen by default, and the line follows the choice', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open(SUPPORTED)
    await screen.findByText('34 créditos')
    const group = screen.getByRole('radiogroup', { name: 'Formato' })
    const v = within(group).getByRole('radio', { name: /Vertical 9:16/ })
    const hz = within(group).getByRole('radio', { name: /Horizontal 16:9/ })
    expect(v.getAttribute('aria-checked')).toBe('true')
    expect(hz.getAttribute('aria-checked')).toBe('false')
    expect((document.body.textContent ?? '').replace(/\u00a0/g, ' ')).toContain('Vertical 9:16 · hasta 90 segundos')
    fireEvent.click(hz)
    expect(hz.getAttribute('aria-checked')).toBe('true')
    const text = (document.body.textContent ?? '').replace(/\u00a0/g, ' ')
    expect(text).toContain('Horizontal 16:9 · hasta 90 segundos')
    expect(screen.getByText('Horizontal 16:9 · hasta 90 s')).toBeTruthy()
    expect(text).toContain('Para YouTube, web y TV.')
  })
  it('arrow keys move the choice; the choice is saved with the draft and sent with the quote', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    api.generateVideo.mockResolvedValue({ ok: true, started: { jobId: 'job_q1', projectId: 'p1', credits: 34 } })
    open(SUPPORTED)
    await screen.findByText('34 créditos')
    const v = screen.getByRole('radio', { name: /Vertical 9:16/ })
    fireEvent.keyDown(v, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: /Horizontal 16:9/ }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' }))
    await waitFor(() => expect(api.generateVideo).toHaveBeenCalled())
    expect(lastQuote()[2].options).toMatchObject({ shape: 'landscape', presenter: 'woman' })
    const dc = api.draftVideo.mock.calls; expect(dc[dc.length - 1]![2].options).toMatchObject({ shape: 'landscape' })
  })
  it('opens on what the server kept (horizontal), and the poster says 16:9', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open({ ...SUPPORTED, draftAt: 5000, options: { ...OPTS, shape: 'landscape' } })
    await screen.findByText('34 créditos')
    expect(screen.getByRole('radio', { name: /Horizontal 16:9/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByTestId('poster').textContent).toContain('16:9')
  })
  it('the words of the decision: the AI note, the checkbox info, the waiting line; no promise of a label by itself', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open()
    await screen.findByText('34 créditos')
    const notes = screen.getAllByText(/Creamos movimiento, luz y ambiente con IA a partir de tus fotos\./)
    expect(notes.length).toBeGreaterThan(0)
    expect(notes[0]!.textContent).toContain('Términos')
    expect(screen.getAllByRole('link', { name: 'Términos' })[0]!.getAttribute('href')).toBe('/terms')
    expect(document.body.textContent).not.toMatch(/lleva una etiqueta|nunca cambia|Nunca cambia/)
    expect(screen.getByText('Tarda un rato. No tienes que esperar aquí.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Tarda unos minutos/)
    fireEvent.click(screen.getByRole('button', { name: 'Qué significa: Mostrar «Hecho con IA» en todo el video' }))
    expect(screen.getByRole('note').textContent).toBe('Pone la etiqueta «Hecho con IA» durante todo el video.')
  })
})

describe('STU-SHAPE-WEB: Creando tu video, horizontal', () => {
  const open = (project: Record<string, unknown>) => {
    api.videoStatus.mockResolvedValue({ ok: true, video: { state: 'working', versionId: 'v1', canCancel: true, stage: 'preparing', credits: 34 } })
    api.readProject.mockResolvedValue({ ok: true, project })
    return at('/app/estudio/creando/p1/job_q1?pedido=vr_1', <ProgresoPage access={access()} />, '/app/estudio/creando/:projectId/:jobId')
  }
  it('a horizontal video waits in a 16:9 card and says so; the new waiting line', async () => {
    open({ shape: 'landscape', property: { listingId: 'L1' } })
    await screen.findByText('Reservamos 34 créditos para tu video. Se usan cuando esté listo.')
    expect(screen.getByTestId('video-box').className).toContain('aspect-video')
    expect(await screen.findByText(/Casa en Los Ejidos · Video horizontal · Oqupa IA/)).toBeTruthy()
    expect(screen.getByText('Tarda un rato. Puedes salir de esta página y seguir usando Oqupa: te avisamos cuando esté listo.')).toBeTruthy()
  })
  it('a vertical video keeps the 9:16 card; an unknown shape is plain «Video»', async () => {
    open({ shape: 'vertical', property: { listingId: 'L1' } })
    await screen.findByText('Reservamos 34 créditos para tu video. Se usan cuando esté listo.')
    expect(screen.getByTestId('video-box').className).toContain('aspect-[9/16]')
    expect(await screen.findByText(/Casa en Los Ejidos · Video vertical · Oqupa IA/)).toBeTruthy()
  })
})

describe('STU-QUESTION: «¿Qué es lo mejor de esta propiedad?» (drawings-question, 2026-12-25)', () => {
  const quote = { quoteId: 'q1', credits: 34, balanceAtQuote: { available: 45 }, balanceAfter: 11, expiresAt: 1 }
  const open = (over: Record<string, unknown> = {}) => { api.readRequest.mockResolvedValue({ ok: true, request: req({ choice: 'continue', ...over }) }); return at('/app/estudio/video/vr_1/opciones', <OpcionesPage access={access()} />, '/app/estudio/video/:requestId/opciones') }
  const ASKS = { asks: ['bestOf'] }
  const box = () => screen.getByRole('textbox', { name: /¿Qué es lo mejor de esta propiedad\?/ }) as HTMLTextAreaElement

  it('a server that does not ask it: the old «Una línea tuya» works as before and the question is not there', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open()
    await screen.findByText('34 créditos')
    expect(screen.getByLabelText(/Una línea tuya/)).toBeTruthy()
    expect(screen.queryByText('¿Qué es lo mejor de esta propiedad?')).toBeNull()
  })
  it('with support: the question replaces «Una línea tuya», with its help and example, and 400 characters', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open(ASKS)
    await screen.findByText('34 créditos')
    expect(screen.queryByLabelText(/Una línea tuya/)).toBeNull()
    expect(screen.getByText('(opcional)')).toBeTruthy()
    expect(screen.getByText('Nos ayuda a venderla mejor en tu video.')).toBeTruthy()
    expect(box().placeholder).toBe('El sol entra a la cocina toda la mañana y el mercado está a dos cuadras.')
    expect(box().maxLength).toBe(400)
    expect(box().getAttribute('aria-describedby')).toContain('estudio-mejor-ayuda')
    expect(screen.queryByText(/ \/ 400/)).toBeNull()
  })
  it('the counter shows from 340 characters; at 400 it says «Llegaste al máximo.» (not red)', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open(ASKS)
    await screen.findByText('34 créditos')
    fireEvent.change(box(), { target: { value: 'a'.repeat(339) } })
    expect(screen.queryByText('339 / 400')).toBeNull()
    fireEvent.change(box(), { target: { value: 'a'.repeat(392) } })
    expect(screen.getByText('392 / 400')).toBeTruthy()
    fireEvent.change(box(), { target: { value: 'a'.repeat(400) } })
    expect(screen.getByText('Llegaste al máximo.')).toBeTruthy()
    expect(screen.getByText('400 / 400').className).not.toMatch(/error/)
    fireEvent.change(box(), { target: { value: 'b'.repeat(450) } }) // a paste is cut, never refused
    expect(box().value).toHaveLength(400)
  })
  it('what she writes is kept with the draft and sent with the quote as bestOf; the old line is not sent', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    api.generateVideo.mockResolvedValue({ ok: true, started: { jobId: 'job_q1', projectId: 'p1', credits: 34 } })
    open(ASKS)
    await screen.findByText('34 créditos')
    fireEvent.change(box(), { target: { value: '  El sol entra a la cocina.  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' }))
    await waitFor(() => expect(api.generateVideo).toHaveBeenCalled())
    expect(lastQuote()[2]).toMatchObject({ bestOf: 'El sol entra a la cocina.' })
    const dc = api.draftVideo.mock.calls
    expect(dc[dc.length - 1]![2]).toMatchObject({ bestOf: 'El sol entra a la cocina.' })
  })
  it('opens on what the server kept', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open({ ...ASKS, draftAt: 5000, bestOf: 'Tiene jardín' })
    await screen.findByText('34 créditos')
    expect(box().value).toBe('Tiene jardín')
  })
  it('the server refuses a phone or a link: red box, its sentence, her text kept, GENERAR not blocked, cleared when she edits', async () => {
    api.quoteVideo.mockResolvedValueOnce({ ok: true, quote }).mockResolvedValue({ ok: false, code: 'best_of_invalid', message: 'x' })
    open(ASKS)
    await screen.findByText('34 créditos')
    fireEvent.change(box(), { target: { value: 'Llámame al 987 654 321' } })
    expect(screen.queryByText(/Quita el teléfono/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Generar video' }).getAttribute('aria-disabled')).not.toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Generar video' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Quita el teléfono o el enlace. El video no puede llevarlos.')
    expect(box().value).toBe('Llámame al 987 654 321')
    expect(box().getAttribute('aria-invalid')).toBe('true')
    expect(api.generateVideo).not.toHaveBeenCalled()
    fireEvent.change(box(), { target: { value: 'Llámame' } })
    expect(screen.queryByText(/Quita el teléfono/)).toBeNull()
    expect(box().getAttribute('aria-invalid')).not.toBe('true')
  })
  it('the length is «hasta 90 segundos» for a new video, never 30 to 60', async () => {
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    open(ASKS)
    await screen.findByText('34 créditos')
    const text = (document.body.textContent ?? '').replace(/\u00a0/g, ' ')
    expect(text).toContain('hasta 90 segundos')
    expect(text).not.toMatch(/de 30 a 60/)
  })
})

describe('STU-SPEND-APPROVAL: the asesor after PEDIR APROBACIÓN', () => {
  const quote = { quoteId: 'q1', credits: 34, balanceAtQuote: null, balanceAfter: null, expiresAt: 1 }
  const asesor = () => access({ company: { inmId: 'X', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }, canBuy: false })
  const ask = async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.quoteVideo.mockResolvedValue({ ok: true, quote })
    api.generateVideo.mockResolvedValue({ ok: true, started: { spendRequest: true, expiresAt: 5, quoteId: 'q_77' } })
    api.readRequest.mockResolvedValue({ ok: true, request: req({ choice: 'continue' }) })
    at('/app/estudio/video/vr_1/opciones', <OpcionesPage access={asesor()} />, '/app/estudio/video/:requestId/opciones')
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir aprobación' }))
    await screen.findByText('Pedimos la aprobación. Tu pedido espera hasta 72 horas.')
  }
  afterEach(() => { vi.useRealTimers() })
  const tick = () => act(async () => { await vi.advanceTimersByTimeAsync(5100) })

  it('follows the request by itself: while it waits nothing changes; once approved the page opens «Creando tu video»', async () => {
    await ask()
    api.spendRead.mockResolvedValue({ ok: true, request: { quoteId: 'q_77', state: 'pending' } })
    await tick()
    expect(api.spendRead).toHaveBeenCalledWith({ accountKey: 'u1', uid: 'u1' }, 'q_77')
    expect(screen.getByText('Pedimos la aprobación. Tu pedido espera hasta 72 horas.')).toBeTruthy()
    api.spendRead.mockResolvedValue({ ok: true, request: { quoteId: 'q_77', state: 'approved', jobId: 'job_q_77', projectId: 'p9' } })
    await tick()
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/creando/p9/job_q_77?pedido=vr_1')
  })
  it.each([
    ['rejected', 'Tu inmobiliaria no aprobó este video. No se gastó nada. Puedes cambiarlo y pedirlo otra vez.'],
    ['expired', 'El pedido venció sin respuesta. No se gastó nada. Puedes pedirlo otra vez.'],
    ['superseded', 'Este pedido se cambió por otro. Puedes pedirlo otra vez.'],
    ['stale', 'Este pedido ya no es válido. Puedes pedirlo otra vez.'],
  ])('%s: the page says so, stops waiting and lets her ask again', async (state, words) => {
    await ask()
    api.spendRead.mockResolvedValue({ ok: true, request: { quoteId: 'q_77', state } })
    await tick()
    expect(await screen.findByText(words)).toBeTruthy()
    expect(screen.queryByText('Pedimos la aprobación. Tu pedido espera hasta 72 horas.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Pedir aprobación' })).toBeTruthy()
    const n = api.spendRead.mock.calls.length
    await tick()
    expect(api.spendRead.mock.calls.length).toBe(n)
  })
  it('a lost answer is asked again, never a reason to move on', async () => {
    await ask()
    api.spendRead.mockResolvedValueOnce({ ok: false, code: 'error', message: 'x' }).mockResolvedValue({ ok: true, request: { quoteId: 'q_77', state: 'pending' } })
    await tick(); await tick()
    expect(api.spendRead.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Pedimos la aprobación. Tu pedido espera hasta 72 horas.')).toBeTruthy()
  })
})
