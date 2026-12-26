// @vitest-environment jsdom
// STU-WEB-PROJ — the video page in every state of the storyboard (Paso 6–9): delivered, Rehacer's five states, the failure page,
// a first video being made, restoring a version, the Descargar o compartir sheet, and the links it plays.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'

const h = vi.hoisted(() => ({ read: vi.fn(), revise: vi.fn(), restore: vi.fn(), fresh: vi.fn(), download: vi.fn(), openTab: vi.fn() }))
vi.mock('../projectsApi', async (orig) => ({
  ...(await orig<typeof import('../projectsApi')>()),
  readProject: (...a: unknown[]) => h.read(...a),
  reviseVideo: (...a: unknown[]) => h.revise(...a),
  restoreVersion: (...a: unknown[]) => h.restore(...a),
  freshDownloadUrl: (...a: unknown[]) => h.fresh(...a),
}))
vi.mock('@/app/features/share/shareKit', async (orig) => ({ ...(await orig<typeof import('@/app/features/share/shareKit')>()), downloadFile: (...a: unknown[]) => h.download(...a), openTab: (...a: unknown[]) => h.openTab(...a) }))

const li = vi.hoisted(() => ({ title: null as string | null }))
vi.mock('../useListingCover', () => ({ useListingCover: () => null, useListingInfo: () => ({ cover: null, title: li.title }), cachedListingTitle: () => null }))

import VideoPage from '../pages/VideoPage'
import { mmss } from '../projectsLib'
const Where = () => { const l = useLocation(); const t = useNavigationType(); return <p data-testid="where">{l.pathname}{l.search} {t}</p> }

const OPTS = { profilePhoto: true, agencyLogo: true, aiLabelWholeVideo: false, voiceOver: false, showPhone: false }
const ver = (n: number, status = 'ready', extra: Record<string, unknown> = {}) => ({
  versionId: `v${n}`, number: n, parentVersionId: n > 1 ? `v${n - 1}` : null, status, createdAtMs: Date.now() - (4 - n) * 3_600_000, finishedAtMs: Date.now() - (4 - n) * 3_600_000,
  deliverables: [{ kind: 'video', status: status === 'ready' ? 'ready' : 'failed', credits: 12, url: status === 'ready' ? `https://acct.r2.cloudflarestorage.com/v${n}.mp4?sig=1` : null, posterUrl: status === 'ready' ? `https://acct.r2.cloudflarestorage.com/p${n}.jpg?sig=1` : null }], ...extra,
})
const video = (o: Record<string, unknown> = {}) => ({ requestId: 'vr_1', mine: true, options: OPTS, userLine: 'Destaca la piscina', revisionsLeft: 2, revising: false, versionLines: {}, ...o })
const project = (o: Record<string, unknown> = {}) => ({
  projectId: 'pj1', title: 'Casa en Los Ejidos', kind: 'video', status: 'ready', via: 'oqupa_ia', listingId: 'L1', favorite: false, currentVersionId: 'v1',
  createdAtMs: 1, updatedAtMs: Date.now() - 86_400_000, versions: [ver(1)], video: video(), ...o,
})
const serve = (p: unknown) => h.read.mockResolvedValue({ ok: true, project: p })
const show = (account = 'u1') => render(<MemoryRouter initialEntries={['/app/estudio/proyectos/pj1']}><Routes>
  <Route path="/app/estudio/proyectos/:projectId" element={<VideoPage uid="u1" accountKey={account} companyName={account.startsWith('inm_') ? 'Sol del Norte' : null} projectId="pj1" />} />
  <Route path="/app/estudio/proyectos" element={<p>MIS PROYECTOS</p>} />
  <Route path="/app/estudio" element={<><p>CREAR</p><Where /></>} />
  <Route path="*" element={<Where />} />
</Routes></MemoryRouter>)

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute('open') }
  cleanup(); vi.clearAllMocks()
  h.read.mockReset(); h.revise.mockReset(); h.restore.mockReset(); h.fresh.mockReset(); h.download.mockReset(); h.openTab.mockReset()
  h.fresh.mockResolvedValue('https://acct.r2.cloudflarestorage.com/fresh.mp4?sig=2'); h.download.mockResolvedValue('downloaded')
  li.title = null
  serve(project())
})

describe('the finished video', () => {
  it('reads the project in her account, draws title, LISTA chip, version and where it came from, and plays the signed link', async () => {
    show('inm_X')
    expect(await screen.findByRole('heading', { level: 1, name: 'Casa en Los Ejidos' })).toBeTruthy()
    expect(h.read).toHaveBeenCalledWith({ uid: 'u1', accountKey: 'inm_X' }, 'pj1')
    expect(screen.getByText('LISTA', { exact: false })).toBeTruthy()
    expect(screen.getByText(/Video · versión 1 · Oqupa IA/)).toBeTruthy()
    const v = screen.getByLabelText('Video de Casa en Los Ejidos') as HTMLVideoElement
    expect(v.getAttribute('src')).toBe('https://acct.r2.cloudflarestorage.com/v1.mp4?sig=1')
    expect(v.getAttribute('poster')).toContain('/p1.jpg')
    expect(v.hasAttribute('controls')).toBe(true)
    expect(screen.getByRole('link', { name: 'Mis proyectos' }).getAttribute('href')).toBe('/app/estudio/proyectos')
  })

  it('says the length once the video has loaded', async () => {
    show()
    const v = (await screen.findByLabelText('Video de Casa en Los Ejidos')) as HTMLVideoElement
    Object.defineProperty(v, 'duration', { value: 32.4, configurable: true })
    fireEvent.loadedMetadata(v)
    expect(await screen.findByText(/Video · 32 s · versión 1/)).toBeTruthy()
  })

  it('«Lo que elegiste»: ticks for what she chose, dashes for what she did not, her line in quotes; the agency row only for a company', async () => {
    show('inm_X')
    const box = within(await screen.findByRole('region', { name: 'Lo que elegiste' }))
    expect(box.getByText('Tu foto de perfil').parentElement?.textContent).toContain('Sí')
    expect(box.getByText('Logo de Sol del Norte').parentElement?.textContent).toContain('Sí')
    expect(box.getByText('«Hecho con IA» en todo el video').parentElement?.textContent).toContain('No')
    expect(box.getByText('Voz en off').parentElement?.textContent).toContain('No')
    expect(box.getByText('«Destaca la piscina»')).toBeTruthy()
    cleanup(); serve(project({ video: video({ options: { ...OPTS, agencyLogo: false } }) })); show('u1')
    await screen.findByRole('region', { name: 'Lo que elegiste' })
    expect(screen.queryByText(/Logo de/)).toBeNull()
  })

  it('a presenter video says who presents, never «Voz en off» (decision 2026-12-25, ADR-121: format and presenter replace the stale voice row)', async () => {
    serve(project({ video: video({ options: { ...OPTS, presenter: 'woman' } }) })); show('u1')
    const box = within(await screen.findByRole('region', { name: 'Lo que elegiste' }))
    expect(box.getByText('Presenta una mujer').parentElement?.textContent).toContain('Sí')
    expect(box.queryByText('Voz en off')).toBeNull()
  })
  it('a video of up to 60 seconds says its length, in the page and in Compartir', async () => {
    show()
    const v = (await screen.findByLabelText('Video de Casa en Los Ejidos')) as HTMLVideoElement
    Object.defineProperty(v, 'duration', { value: 58.6, configurable: true })
    fireEvent.loadedMetadata(v)
    expect(await screen.findByText(/Video · 59 s · versión 1/)).toBeTruthy()
    expect(mmss(60)).toBe('1:00')
    expect(mmss(58.6)).toBe('0:58')
  })

  // Decision 2026-12-25 (ADR-121, app repo): the finished page carries no note about AI (nor on the phone); Términos is linked from «Revisa tu video».
  it('the finished page has no AI note and no Términos link', async () => {
    show()
    await screen.findByRole('region', { name: 'Lo que elegiste' })
    expect(screen.queryByRole('link', { name: 'Términos' })).toBeNull()
  })

  it('the player never gets a link that is not https', async () => {
    serve(project({ versions: [ver(1, 'ready', { deliverables: [{ kind: 'video', status: 'ready', credits: 12, url: null, posterUrl: null }] })] }))
    show()
    expect(await screen.findByText('No pudimos abrir este proyecto. Revisa tu internet y vuelve a intentarlo.')).toBeTruthy()
    expect(document.querySelector('video')).toBeNull()
  })
})

describe('Descargar and Compartir', () => {
  it('Descargar asks for a fresh link and saves it under a plain file name', async () => {
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar' }))
    await waitFor(() => expect(h.download).toHaveBeenCalled())
    expect(h.fresh).toHaveBeenCalledWith({ uid: 'u1', accountKey: 'u1' }, 'pj1', 'v1')
    expect(h.download).toHaveBeenCalledWith('https://acct.r2.cloudflarestorage.com/fresh.mp4?sig=2', 'oqupa-casa-en-los-ejidos-v1.mp4')
  })

  it('a failed download says so', async () => {
    h.download.mockResolvedValue('failed')
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar' }))
    expect(await screen.findByText('No pudimos descargar el video. Vuelve a intentarlo.')).toBeTruthy()
  })

  it('Compartir opens «Descargar o compartir» (Z74): WhatsApp carries the property page, Copiar enlace copies it', async () => {
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Compartir' }))
    const sheet = await screen.findByRole('dialog', { name: /Descargar o compartir/ })
    expect(within(sheet).getByText(/Casa en Los Ejidos · versión 1/)).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: /Copiar enlace/ })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: /Enviar por WhatsApp/ }))
    const url = h.openTab.mock.calls[0]![0] as string
    expect(url.startsWith('https://wa.me/?text=')).toBe(true)
    expect(decodeURIComponent(url)).toContain(`${window.location.origin}/property/L1`)
    expect(decodeURIComponent(url)).not.toContain('r2.cloudflarestorage')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    fireEvent.click(within(sheet).getByRole('button', { name: /Copiar enlace/ }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/property/L1`))
    expect(await within(sheet).findByText('Enlace copiado.')).toBeTruthy()
  })
})

describe('Versiones', () => {
  it('lists the versions newest first with ACTUAL on the current one and Restaurar on the others', async () => {
    serve(project({ currentVersionId: 'v2', versions: [ver(1), ver(2, 'ready'), ver(3, 'failed')], video: video({ revisionsLeft: 1 }) }))
    show()
    const box = within(await screen.findByRole('region', { name: 'Versiones' }))
    expect(box.getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringContaining('Versión 2'), expect.stringContaining('Versión 1')])
    expect(box.getByText('Actual')).toBeTruthy()
    expect(box.getByText('La primera', { exact: false })).toBeTruthy()
    expect(box.queryByText('Versión 3')).toBeNull()
  })

  it('Restaurar makes that version the current one and reads the project again', async () => {
    serve(project({ currentVersionId: 'v2', versions: [ver(1), ver(2)] }))
    h.restore.mockResolvedValue({ ok: true })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar la versión 1' }))
    await waitFor(() => expect(h.restore).toHaveBeenCalledWith({ uid: 'u1', accountKey: 'u1' }, 'pj1', 'v1'))
    await waitFor(() => expect(h.read).toHaveBeenCalledTimes(2))
  })

  it('a refused restore says so', async () => {
    serve(project({ currentVersionId: 'v2', versions: [ver(1), ver(2)] }))
    h.restore.mockResolvedValue({ ok: false, code: 'not_found', message: 'x' })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar la versión 1' }))
    expect(await screen.findByText('No pudimos restaurar esa versión. Vuelve a intentarlo.')).toBeTruthy()
  })
})

describe('Rehacer', () => {
  it('state 1: 2 cambios gratis, the field with its counter, REHACER GRATIS and where it will be saved', async () => {
    show()
    const box = within(await screen.findByRole('region', { name: 'Rehacer' }))
    expect(box.getByText('2 cambios gratis')).toBeTruthy()
    expect(box.getByText('0 / 100')).toBeTruthy()
    expect(box.getByRole('button', { name: 'Rehacer gratis' })).toBeTruthy()
    expect(box.getByText('Se guarda como versión 2. La versión 1 sigue disponible.')).toBeTruthy()
    fireEvent.change(box.getByLabelText(/Qué cambiar/), { target: { value: 'Empieza con la piscina' } })
    expect(box.getByText('22 / 100')).toBeTruthy()
    expect((box.getByLabelText(/Qué cambiar/) as HTMLInputElement).maxLength).toBe(100)
  })

  it('sending a change asks the server with her line on the current version, then reads the project again and shows it running', async () => {
    h.revise.mockResolvedValue({ ok: true, jobId: 'j1' })
    show()
    const box = within(await screen.findByRole('region', { name: 'Rehacer' }))
    fireEvent.change(box.getByLabelText(/Qué cambiar/), { target: { value: 'más corto' } })
    h.read.mockResolvedValue({ ok: true, project: project({ video: video({ revising: true }) }) })
    fireEvent.click(box.getByRole('button', { name: 'Rehacer gratis' }))
    await waitFor(() => expect(h.revise).toHaveBeenCalled())
    expect(h.revise.mock.calls[0]![1]).toEqual({ projectId: 'pj1', parentVersionId: 'v1', userLine: 'más corto' })
    expect(await screen.findByText('Rehaciendo tu video…')).toBeTruthy()
    expect(screen.getByText('Tu video actual sigue disponible. Te avisamos cuando esté listo.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Rehacer gratis' })).toBeNull()
  })

  it('one press, one request: a second press while sending is ignored', async () => {
    let done: (v: unknown) => void = () => {}
    h.revise.mockReturnValue(new Promise((r) => { done = r }))
    show()
    const btn = await screen.findByRole('button', { name: 'Rehacer gratis' })
    fireEvent.click(btn); fireEvent.click(btn)
    expect(h.revise).toHaveBeenCalledTimes(1)
    await act(async () => { done({ ok: true, jobId: 'j' }) })
  })

  it('a lost answer retried sends the SAME keys; a final answer makes new ones', async () => {
    h.revise.mockResolvedValueOnce({ ok: false, code: 'error', message: 'Algo salió mal. Vuelve a intentarlo.' }).mockResolvedValueOnce({ ok: false, code: 'revisions_used', message: 'Ya usaste los 2 cambios gratis de este video.' }).mockResolvedValue({ ok: true, jobId: 'j' })
    show()
    const press = async () => { fireEvent.click(await screen.findByRole('button', { name: 'Rehacer gratis' })); await waitFor(() => expect(screen.queryByRole('button', { name: 'Enviando…' })).toBeNull()) }
    await press(); await press(); await press()
    const keys = h.revise.mock.calls.map((c) => c[2])
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[1])
  })

  it('a refusal is shown in our words and the panel stays', async () => {
    h.revise.mockResolvedValue({ ok: false, code: 'in_progress', message: 'Ya hay un cambio de este video en curso.' })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Rehacer gratis' }))
    expect(await screen.findByText('Ya hay un cambio de este video en curso.')).toBeTruthy()
  })

  it('state 2: after the first change it says 1 cambio gratis and the next number', async () => {
    serve(project({ currentVersionId: 'v2', versions: [ver(1), ver(2)], video: video({ revisionsLeft: 1 }) }))
    show()
    const box = within(await screen.findByRole('region', { name: 'Rehacer' }))
    expect(box.getByText('1 cambio gratis')).toBeTruthy()
    expect(box.getByText('Se guarda como versión 3. Las anteriores siguen disponibles.')).toBeTruthy()
  })

  it('state 3: no free changes left says so, keeps the versions, and links to a new video', async () => {
    serve(project({ currentVersionId: 'v3', versions: [ver(1), ver(2), ver(3)], video: video({ revisionsLeft: 0 }) }))
    show()
    const box = within(await screen.findByRole('region', { name: 'Rehacer' }))
    expect(box.getByText('Sin cambios gratis')).toBeTruthy()
    expect(box.getByText('Ya usaste los 2 cambios gratis de este video. Tus versiones siguen disponibles.')).toBeTruthy()
    expect(box.queryByRole('textbox')).toBeNull()
    expect(box.getByRole('link', { name: 'Crear un video nuevo' }).getAttribute('href')).toBe('/app/estudio')
  })

  it('a failed re-edit: the count and the video stay, and INTENTAR DE NUEVO sends the change again', async () => {
    serve(project({ versions: [ver(1), ver(2, 'failed')], video: video({ revisionsLeft: 2 }) }))
    h.revise.mockResolvedValue({ ok: true, jobId: 'j' })
    show()
    const box = within(await screen.findByRole('region', { name: 'Rehacer' }))
    expect(box.getByText('2 cambios gratis')).toBeTruthy()
    expect(box.getByRole('alert').textContent).toContain('No pudimos rehacer tu video. Tu cambio gratis no se usó y tu video sigue igual.')
    expect(screen.getByLabelText('Video de Casa en Los Ejidos')).toBeTruthy()
    fireEvent.click(box.getByRole('button', { name: 'Intentar de nuevo' }))
    await waitFor(() => expect(h.revise).toHaveBeenCalled())
    expect(h.revise.mock.calls[0]![1]).toMatchObject({ parentVersionId: 'v1' })
  })

  it('a project that is not an automatic video has no Rehacer panel and no «Lo que elegiste»', async () => {
    serve(project({ video: null }))
    show()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('region', { name: 'Rehacer' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Lo que elegiste' })).toBeNull()
  })
})

describe('the failure page', () => {
  const failed = () => project({ status: 'failed', currentVersionId: null, versions: [ver(1, 'failed')], video: null, via: 'chatgpt' })

  it('says «No pudimos completar tu proyecto.» with the credits returned, the chip and both actions', async () => {
    serve(failed())
    show()
    expect(await screen.findByRole('heading', { level: 2, name: 'No pudimos completar tu proyecto.' })).toBeTruthy()
    expect(screen.getByText(/NO SE COMPLETÓ/i)).toBeTruthy()
    expect(screen.getByText('Tus créditos han sido liberados automáticamente. Puedes intentarlo nuevamente cuando quieras.')).toBeTruthy()
    expect(screen.getByText('Intentar nuevamente abre la confirmación, con su costo. Tus fotos originales no cambian.')).toBeTruthy()
    expect(screen.getByText(/Video · ayer · ChatGPT/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Volver a mis proyectos' }).getAttribute('href')).toBe('/app/estudio/proyectos')
    expect(screen.getByRole('link', { name: 'Ver movimientos' }).getAttribute('href')).toBe('/app/estudio/movimientos')
    expect(document.body.textContent).not.toMatch(/cobr/i)
  })

  it('INTENTAR NUEVAMENTE leads to the create flow', async () => {
    serve(failed())
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Intentar nuevamente' }))
    expect(await screen.findByText('CREAR')).toBeTruthy()
    expect(screen.getByTestId('where').textContent).toContain('/app/estudio?propiedad=L1')
  })
})

describe('other states', () => {
  it('a first video being made: a waiting page that updates by itself', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    serve(project({ status: 'running', currentVersionId: null, versions: [ver(1, 'running')], video: null }))
    show()
    expect(await screen.findByRole('heading', { name: 'Creando tu video' })).toBeTruthy()
    h.read.mockResolvedValue({ ok: true, project: project() })
    await act(async () => { await vi.advanceTimersByTimeAsync(8100) })
    expect(await screen.findByLabelText('Video de Casa en Los Ejidos')).toBeTruthy()
    vi.useRealTimers()
  })

  it('a refresh that fails keeps the page she is looking at', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    serve(project({ video: video({ revising: true }) }))
    show()
    await screen.findByText('Rehaciendo tu video…')
    h.read.mockResolvedValue({ ok: false, code: 'error', message: 'x' })
    await act(async () => { await vi.advanceTimersByTimeAsync(8100) })
    expect(screen.getByText('Rehaciendo tu video…')).toBeTruthy()
    vi.useRealTimers()
  })

  it('a project that is not hers or not there: our words and the way back', async () => {
    h.read.mockResolvedValue({ ok: false, code: 'not_found', message: 'x' })
    show()
    expect(await screen.findByText('No encontramos este proyecto. Puede que lo hayan eliminado.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mis proyectos' }))
    expect(await screen.findByText('MIS PROYECTOS')).toBeTruthy()
  })

  it('a read that fails offers Reintentar', async () => {
    h.read.mockResolvedValueOnce({ ok: false, code: 'error', message: 'x' })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Casa en Los Ejidos' })).toBeTruthy()
  })
})

describe('STU-UX-NAV: one progress screen, drafts resume, titles name the property', () => {
  it('a first video being made opens «Creando tu video» for its job (the screen she saw after GENERAR), replacing this address', async () => {
    serve(project({ status: 'running', currentVersionId: null, versions: [ver(1, 'running')], video: null, request: { requestId: 'vr_1', jobId: 'job_1', jobState: 'working' } }))
    show()
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/creando/pj1/job_1?pedido=vr_1 REPLACE')
  })
  it('a draft opens its request where it stopped (never «No pudimos abrir este proyecto»)', async () => {
    serve(project({ status: 'draft', currentVersionId: null, versions: [], video: null, request: { requestId: 'vr_1', jobId: null, jobState: null } }))
    show()
    expect((await screen.findByTestId('where')).textContent).toBe('/app/estudio/video/vr_1 REPLACE')
    expect(screen.queryByText(/No pudimos abrir este proyecto/)).toBeNull()
  })
  it('the title names the property, not «Video de la propiedad»', async () => {
    li.title = 'Casa en Castilla'
    serve(project({ title: 'Video de la propiedad' }))
    show()
    expect(await screen.findByRole('heading', { level: 1, name: 'Casa en Castilla' })).toBeTruthy()
  })
  it('«Intentar nuevamente» after a failure opens Crear with the property attached', async () => {
    serve(project({ status: 'failed', currentVersionId: null, versions: [ver(1, 'failed')] }))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Intentar nuevamente' }))
    expect(await screen.findByText('CREAR')).toBeTruthy()
    expect(screen.getByTestId('where').textContent).toContain('/app/estudio?propiedad=L1')
  })
})

// STU-SHAPE-WEB — decision of 2026-12-25 (ADR-121, app repo): the video's shape, «Lo que elegiste» with format and presenter, and no
// promise about what AI never changes and no label of its own.
describe('STU-SHAPE-WEB: the finished page', () => {
  it('a horizontal video plays 16:9 and the line says «Video horizontal»', async () => {
    serve(project({ shape: 'landscape', video: video({ options: { ...OPTS, shape: 'landscape', presenter: 'woman' } }) }))
    show()
    const v = (await screen.findByLabelText('Video de Casa en Los Ejidos')) as HTMLVideoElement
    expect(v.className).toContain('aspect-video')
    expect(v.className).not.toContain('aspect-[9/16]')
    expect(screen.getByText(/Video horizontal · versión 1/)).toBeTruthy()
  })
  it('a vertical video keeps 9:16', async () => {
    serve(project({ shape: 'vertical' }))
    show()
    const v = (await screen.findByLabelText('Video de Casa en Los Ejidos')) as HTMLVideoElement
    expect(v.className).toContain('aspect-[9/16]')
    expect(screen.getByText(/Video vertical · versión 1/)).toBeTruthy()
  })
  it('«Lo que elegiste» lists the format and who presents instead of «Voz en off»', async () => {
    serve(project({ shape: 'landscape', video: video({ options: { ...OPTS, shape: 'landscape', presenter: 'man' } }) }))
    show()
    const box = within(await screen.findByRole('region', { name: 'Lo que elegiste' }))
    expect(box.getByText('Formato horizontal 16:9').parentElement?.textContent).toContain('Sí')
    expect(box.getByText('Presenta un hombre')).toBeTruthy()
    expect(box.queryByText('Voz en off')).toBeNull()
    cleanup(); serve(project({ video: video({ options: { ...OPTS, shape: 'vertical', presenter: 'woman' } }) })); show()
    const again = within(await screen.findByRole('region', { name: 'Lo que elegiste' }))
    expect(again.getByText('Formato vertical 9:16')).toBeTruthy()
    expect(again.getByText('Presenta una mujer')).toBeTruthy()
  })
  it('the note about AI is gone from the page (the phone one too)', async () => {
    serve(project())
    show()
    await screen.findByLabelText('Video de Casa en Los Ejidos')
    expect(document.body.textContent).not.toMatch(/etiqueta|La IA nunca|Nunca cambia/)
    expect(screen.queryByRole('link', { name: 'Términos' })).toBeNull()
  })
  it('the pill «Muebles agregados con IA» is not on the page unless the label box was ticked', async () => {
    serve(project({ video: video({ options: { ...OPTS, aiLabelWholeVideo: false } }) }))
    show()
    await screen.findByLabelText('Video de Casa en Los Ejidos')
    expect(screen.queryByText('Muebles agregados con IA')).toBeNull()
  })
})

describe('STU-QUESTION: «Lo mejor: …» in «Lo que elegiste»', () => {
  it('shows what she said was best, on one line; nothing when empty; the old line for older projects', async () => {
    serve(project({ video: video({ bestOf: 'El sol entra a la cocina toda la mañana y el mercado está a dos cuadras.', userLine: '' }) })); show()
    const box = within(await screen.findByRole('region', { name: 'Lo que elegiste' }))
    const row = box.getByText(/^Lo mejor: El sol entra a la cocina/)
    expect(row.className).toContain('truncate')
    expect(box.queryByText(/Destaca/)).toBeNull()
    cleanup(); serve(project({ video: video({ bestOf: '', userLine: '' }) })); show()
    const none = within(await screen.findByRole('region', { name: 'Lo que elegiste' }))
    expect(none.queryByText(/Lo mejor/)).toBeNull()
    cleanup(); serve(project()); show() // an older project: its old line, as it was
    expect(within(await screen.findByRole('region', { name: 'Lo que elegiste' })).getByText('«Destaca la piscina»')).toBeTruthy()
  })
})
