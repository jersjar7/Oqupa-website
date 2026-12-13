// @vitest-environment jsdom
//
// DISC-19 — Ajustes de notificaciones (concept w-x-notifset): one choice per
// kind of notice, from the server's own table (notificationPrefs.get), saved
// at once (notificationPrefs.set). Kinds that can never be switched off are
// listed without a control. Behind the `notificationPrefs` switch.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { StrictMode } from 'react'

const auth = vi.hoisted(() => ({ state: { firebaseUser: { uid: 'u1' }, user: { id: 'u1', isVerifiedRealtor: false } as Record<string, unknown> } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(auth.state) : auth.state) }))
const sw = vi.hoisted(() => ({ on: true as boolean | 'loading' }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => sw.on }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: vi.fn() }))
const api = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn(), saveEmail: vi.fn() }))
vi.mock('../notificationPrefsService', async (orig) => ({
  ...(await orig<typeof import('../notificationPrefsService')>()),
  getNotificationPrefs: (...a: unknown[]) => api.get(...a),
  saveKindChoice: (...a: unknown[]) => api.save(...a),
  saveKindEmail: (...a: unknown[]) => api.saveEmail(...a),
}))

import NotificationSettingsPage from '../pages/NotificationSettingsPage'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import type { KindPrefs } from '../notificationPrefsService'

const k = (id: string, label: string, over: Partial<KindPrefs> = {}): KindPrefs => ({
  id, label, hint: `${label} pista`, audience: 'owner', on: true, push: true, frequency: 'now',
  frequencies: ['now', 'daily', 'weekly'], locked: false, keepsRecord: false,
  emailOffered: false, byEmail: false, ...over,
})
const KINDS = [
  k('tusPropiedades', 'Tus propiedades'),
  k('guardados', 'Guardados', { audience: 'buyer', frequency: 'daily' }),
  k('contactos', 'Contactos y visitas', { audience: 'agent', frequencies: ['now', 'daily'] }),
  k('asistente', 'Tu asistente', { audience: 'agent', keepsRecord: true, frequencies: ['now'] }),
  k('pagos', 'Plan y pagos', { audience: 'everyone', locked: true, frequencies: ['now'], hint: 'No se pueden apagar' }),
]
const loaded = (kinds = KINDS, version = 3) => api.get.mockResolvedValueOnce({ ok: true, prefs: { version, kinds } })

const renderPage = () => render(
  <MemoryRouter initialEntries={['/app/notificaciones/ajustes']}>
    <Routes>
      <Route path="/app/notificaciones/ajustes" element={<NotificationSettingsPage />} />
      <Route path="/app/notificaciones" element={<p>LISTA</p>} />
    </Routes>
  </MemoryRouter>,
)
const select = (name: string) => screen.getByRole('combobox', { name }) as HTMLSelectElement

beforeEach(() => {
  vi.clearAllMocks()
  api.get.mockReset()
  api.save.mockReset()
  api.saveEmail.mockReset()
  sw.on = true
  auth.state = { firebaseUser: { uid: 'u1' }, user: { id: 'u1', isVerifiedRealtor: false } }
})
afterEach(cleanup)

describe('Ajustes de notificaciones', () => {
  it('titled as the app’s screen: Qué avisos y cuándo', async () => {
    loaded()
    renderPage()
    await screen.findByRole('combobox', { name: 'Guardados' })
    expect(useSetPageMeta).toHaveBeenCalledWith({ title: 'Qué avisos y cuándo' })
  })
  it('switch off: back to the list, nothing asked of the server', async () => {
    sw.on = false
    renderPage()
    expect(await screen.findByText('LISTA')).toBeTruthy()
    expect(api.get).not.toHaveBeenCalled()
  })
  it('the server says not available: back to the list', async () => {
    api.get.mockResolvedValueOnce({ ok: false, code: 'not_available', message: 'x' })
    renderPage()
    expect(await screen.findByText('LISTA')).toBeTruthy()
  })
  it('an owner sees Para ti and Siempre activas; no agent rows', async () => {
    loaded()
    renderPage()
    await screen.findByRole('combobox', { name: 'Tus propiedades' })
    expect(api.get).toHaveBeenCalledWith('u1')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Para ti', 'Siempre activas'])
    expect(screen.queryByText('Contactos y visitas')).toBeNull()
    expect(select('Guardados').value).toBe('daily')
  })
  it('an agent also sees Como agente', async () => {
    auth.state = { firebaseUser: { uid: 'u1' }, user: { id: 'u1', isVerifiedRealtor: true } }
    loaded()
    renderPage()
    await screen.findByRole('combobox', { name: 'Contactos y visitas' })
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Para ti', 'Como agente', 'Siempre activas'])
  })
  it('each row offers its own choices, in words', async () => {
    auth.state = { firebaseUser: { uid: 'u1' }, user: { id: 'u1', isVerifiedRealtor: true } }
    loaded()
    renderPage()
    const s = await screen.findByRole('combobox', { name: 'Tus propiedades' })
    expect([...(s as HTMLSelectElement).options].map((o) => o.text)).toEqual(
      ['Al momento', '1 vez al día', '1 vez a la semana', 'Sin avisos al celular', 'Apagadas'])
    expect([...select('Tu asistente').options].map((o) => o.text)).toEqual(['Al momento', 'Sin avisos al celular'])
  })
  it('a locked kind has no control and says Siempre', async () => {
    loaded()
    renderPage()
    await screen.findByRole('combobox', { name: 'Tus propiedades' })
    expect(screen.queryByRole('combobox', { name: 'Plan y pagos' })).toBeNull()
    const row = screen.getByText('Plan y pagos').closest('li')!
    expect(within(row).getByText('Siempre')).toBeTruthy()
  })
  it('a change saves at once with the version read; the next save uses the new version', async () => {
    loaded()
    api.save.mockResolvedValueOnce({ ok: true, version: 4 }).mockResolvedValueOnce({ ok: true, version: 5 })
    renderPage()
    await screen.findByRole('combobox', { name: 'Guardados' })
    await act(async () => { fireEvent.change(select('Guardados'), { target: { value: 'off' } }) })
    expect(api.save).toHaveBeenCalledWith('u1', 'guardados', 'off', 3, expect.any(String))
    expect(select('Guardados').value).toBe('off')
    await act(async () => { fireEvent.change(select('Tus propiedades'), { target: { value: 'weekly' } }) })
    expect(api.save).toHaveBeenLastCalledWith('u1', 'tusPropiedades', 'weekly', 4, expect.any(String))
  })
  it('a refused save puts the old choice back and shows the reason', async () => {
    loaded()
    api.save.mockResolvedValueOnce({ ok: false, code: 'invalid', message: 'Estos avisos no se pueden apagar.' })
    renderPage()
    await screen.findByRole('combobox', { name: 'Guardados' })
    await act(async () => { fireEvent.change(select('Guardados'), { target: { value: 'off' } }) })
    expect(select('Guardados').value).toBe('daily')
    expect(screen.getByRole('alert').textContent).toBe('Estos avisos no se pueden apagar.')
  })
  it('someone saved meanwhile (stale): reads again and asks to try once more', async () => {
    loaded()
    api.save.mockResolvedValueOnce({ ok: false, code: 'stale', message: 'x' })
    renderPage()
    await screen.findByRole('combobox', { name: 'Guardados' })
    loaded(KINDS.map((x) => (x.id === 'guardados' ? { ...x, frequency: 'weekly' as const } : x)), 7)
    await act(async () => { fireEvent.change(select('Guardados'), { target: { value: 'off' } }) })
    await waitFor(() => expect(select('Guardados').value).toBe('weekly'))
    expect(screen.getByRole('alert').textContent).toBe('Tus ajustes cambiaron en otro dispositivo. Vuelve a elegir.')
  })
  it('loads under React StrictMode (the dev server mounts twice)', async () => {
    loaded()
    loaded()
    render(<StrictMode><MemoryRouter initialEntries={['/app/notificaciones/ajustes']}><Routes>
      <Route path="/app/notificaciones/ajustes" element={<NotificationSettingsPage />} />
    </Routes></MemoryRouter></StrictMode>)
    expect(await screen.findByRole('combobox', { name: 'Guardados' })).toBeTruthy()
  })
  it('cannot load: the error and Reintentar', async () => {
    api.get.mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos cargar tus ajustes. Vuelve a intentarlo.' })
    renderPage()
    expect(await screen.findByText('No pudimos cargar tus ajustes. Vuelve a intentarlo.')).toBeTruthy()
    loaded()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('combobox', { name: 'Guardados' })).toBeTruthy()
  })

  describe('También por correo', () => {
    const AGENT = () => { auth.state = { firebaseUser: { uid: 'u1' }, user: { id: 'u1', isVerifiedRealtor: true } } }
    const MAIL = [
      k('oportunidades', 'Oportunidades', { audience: 'agent', emailOffered: true, byEmail: true, frequencies: ['now', 'daily'] }),
      k('propiedadesQueAtiendes', 'Propiedades que atiendes', { audience: 'agent', emailOffered: true, byEmail: false, frequencies: ['now', 'daily'] }),
      k('guardados', 'Guardados', { audience: 'buyer' }),
      k('pagos', 'Plan y pagos', { audience: 'everyone', locked: true, frequencies: ['now'] }),
    ]
    const sw = (name = 'También por correo', row = 'Oportunidades') =>
      within(screen.getByText(row).closest('li')!).getByRole('switch', { name }) as HTMLElement
    it('shows the switch only on the kinds that offer it, with the app words', async () => {
      AGENT(); loaded(MAIL)
      renderPage()
      await screen.findByRole('combobox', { name: 'Oportunidades' })
      expect(screen.getAllByRole('switch').length).toBe(2)
      expect(sw().getAttribute('aria-checked')).toBe('true')
      expect(sw('También por correo', 'Propiedades que atiendes').getAttribute('aria-checked')).toBe('false')
      expect(within(screen.getByText('Oportunidades').closest('li')!).getByText('Te escribimos a tu correo.')).toBeTruthy()
      expect(within(screen.getByText('Guardados').closest('li')!).queryByRole('switch')).toBeNull()
    })
    it('a tap saves byEmail alone with the version read', async () => {
      AGENT(); loaded(MAIL, 3)
      api.saveEmail.mockResolvedValueOnce({ ok: true, version: 4 })
      renderPage()
      await screen.findByRole('combobox', { name: 'Oportunidades' })
      await act(async () => { fireEvent.click(sw()) })
      expect(api.saveEmail).toHaveBeenCalledWith('u1', 'oportunidades', false, 3, expect.any(String))
      expect(sw().getAttribute('aria-checked')).toBe('false')
    })
    it('a refused save puts it back and shows the reason', async () => {
      AGENT(); loaded(MAIL)
      api.saveEmail.mockResolvedValueOnce({ ok: false, code: 'invalid', message: 'No pudimos guardar tus avisos. Vuelve a intentarlo.' })
      renderPage()
      await screen.findByRole('combobox', { name: 'Oportunidades' })
      await act(async () => { fireEvent.click(sw()) })
      await waitFor(() => expect(sw().getAttribute('aria-checked')).toBe('true'))
      expect(screen.getByText('No pudimos guardar tus avisos. Vuelve a intentarlo.')).toBeTruthy()
    })
    it('Apagadas: the switch is off, cannot be pressed, and says why', async () => {
      AGENT(); loaded(MAIL.map((x) => (x.id === 'oportunidades' ? { ...x, on: false } : x)))
      renderPage()
      await screen.findByRole('combobox', { name: 'Oportunidades' })
      expect(sw().getAttribute('aria-checked')).toBe('false')
      expect(sw().getAttribute('aria-disabled')).toBe('true')
      expect(screen.getByText('Apagadas: tampoco te escribimos.')).toBeTruthy()
      await act(async () => { fireEvent.click(sw()) })
      expect(api.saveEmail).not.toHaveBeenCalled()
    })
    it('choosing Apagadas turns it off at once; choosing back on restores the saved email choice', async () => {
      AGENT(); loaded(MAIL)
      api.save.mockResolvedValue({ ok: true, version: 4 })
      renderPage()
      await screen.findByRole('combobox', { name: 'Oportunidades' })
      await act(async () => { fireEvent.change(select('Oportunidades'), { target: { value: 'off' } }) })
      expect(sw().getAttribute('aria-checked')).toBe('false')
      await act(async () => { fireEvent.change(select('Oportunidades'), { target: { value: 'now' } }) })
      expect(sw().getAttribute('aria-checked')).toBe('true')
    })
  })
})
