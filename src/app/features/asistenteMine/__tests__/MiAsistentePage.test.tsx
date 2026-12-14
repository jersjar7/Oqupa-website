// @vitest-environment jsdom
// ASI-12 — Mi asistente on oqupa.com (boards w-ai-mine, w-ai-cap-700/900/
// paused, b-ai-capw, w-ai-cal-off). Gate, website half: the counter equals the
// app's (the same four counters, the larger month), the orange state at 900,
// En pausa until the 1st at 950, and «Calendario desconectado» when Google's
// access was revoked (she keeps answering, offers no visits). Cómo te ayudo
// has the phone's rows and saves through the same command.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const st = vi.hoisted(() => ({ on: true as boolean | 'loading', asesor: true }))
const setup = vi.hoisted(() => ({ readSettings: vi.fn(), saveSettings: vi.fn() }))
const mine = vi.hoisted(() => ({ readUsage: vi.fn(), pauseAsistente: vi.fn(), resumeAsistente: vi.fn() }))
const wa = vi.hoisted(() => ({ loadStatus: vi.fn() }))
const cal = vi.hoisted(() => ({ readCalendarStatus: vi.fn(), startCalendarConnect: vi.fn(), remember: vi.fn() }))
const vis = vi.hoisted(() => ({ getAgenda: vi.fn() }))

vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (n: string) => (n === 'asistente' ? st.on : false) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/app/features/asistenteTeam/teamAccess', () => ({ useTeamAccess: () => null }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true, useMediaQuery: () => true }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' }, user: { isVerifiedRealtor: st.asesor, name: 'Carla Zapata' } }),
}))
vi.mock('@/app/features/asistenteSetup/setupService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/asistenteSetup/setupService')>()),
  readSettings: (...a: unknown[]) => setup.readSettings(...a),
  saveSettings: (...a: unknown[]) => setup.saveSettings(...a),
}))
vi.mock('../mineService', () => ({
  readUsage: (...a: unknown[]) => mine.readUsage(...a),
  pauseAsistente: (...a: unknown[]) => mine.pauseAsistente(...a),
  resumeAsistente: (...a: unknown[]) => mine.resumeAsistente(...a),
}))
vi.mock('@/app/features/whatsapp/whatsappService', () => ({ loadStatus: (...a: unknown[]) => wa.loadStatus(...a) }))
vi.mock('@/app/features/calendar/calendarService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/calendar/calendarService')>()),
  readCalendarStatus: (...a: unknown[]) => cal.readCalendarStatus(...a),
  startCalendarConnect: (...a: unknown[]) => cal.startCalendarConnect(...a),
}))
vi.mock('@/app/features/calendar/calendarReturnTo', async (orig) => ({
  ...(await orig<typeof import('@/app/features/calendar/calendarReturnTo')>()),
  rememberCalendarReturn: (...a: unknown[]) => cal.remember(...a),
}))
vi.mock('@/app/features/visitas/visitasService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/visitas/visitasService')>()),
  getAgenda: (...a: unknown[]) => vis.getAgenda(...a),
}))

import MiAsistentePage from '../MiAsistentePage'
import { parseSettings, type AsistenteSettings } from '@/app/features/asistenteSetup/setupService'
import { usageOf } from '../mineWords'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const NBSP = ' '
// Monday 14 dic 2026, 10:00 in Lima.
const NOW = Date.parse('2026-12-14T15:00:00Z')

function settings(over: Record<string, unknown> = {}): AsistenteSettings {
  return parseSettings({ settings: {
    state: 'on', setupCompleted: true, consent: { current: true }, introduceAs: 'la', version: 7,
    preferences: { quietHours: { start: '22:00', end: '07:00' }, morningReport: { enabled: true, time: '08:00' }, quietBuyerFollowUp: { enabled: false } },
    terms: { version: 'v1', textHash: 'b'.repeat(64), marker: '', title: 'T', intro: [], sections: [] },
    ...over,
  } })!
}
const ok = (s: AsistenteSettings, result = 'ok') => ({ ok: true, result, settings: s })
const usage = (count: number, extra: Record<string, unknown> = {}) => usageOf({ lima: { count, ...extra } }, NOW)
const HOURS = {
  ok: true,
  agenda: {
    hours: { weekly: { mon: [{ from: '16:00', to: '19:00' }], tue: [], wed: [], thu: [], fri: [], sat: [{ from: '09:00', to: '13:00' }], sun: [] }, slotMinutes: 30, bufferMinutes: 0, version: 2 },
    visits: [], remindersOn: false, truncated: false,
  },
}
const calStatus = (state: string) => ({ ok: true, status: { state, email: 'carla@example.com', missing: null, canConnect: true } })

function mount() {
  return render(
    <MemoryRouter initialEntries={['/app/asistente']}>
      <Routes>
        <Route path="/app/asistente" element={<MiAsistentePage />} />
        <Route path="/app" element={<p>Mi panel</p>} />
        <Route path="/app/asistente/configurar" element={<p>SET-UP PAGE</p>} />
        <Route path="/app/visitas/horario" element={<p>HOURS PAGE</p>} />
        <Route path="/app/whatsapp" element={<p>WHATSAPP PAGE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const counter = () => screen.getByTestId('asistente-counter')
const status = () => screen.getByTestId('asistente-status')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  st.on = true
  st.asesor = true
  for (const m of [setup, mine, wa, cal, vis]) for (const f of Object.values(m)) (f as ReturnType<typeof vi.fn>).mockReset()
  setup.readSettings.mockResolvedValue(ok(settings()))
  mine.readUsage.mockResolvedValue(usage(640))
  wa.loadStatus.mockResolvedValue({ available: true, state: 'connected', phoneDisplay: '+51 900 000 105', launch: null })
  cal.readCalendarStatus.mockResolvedValue(calStatus('connected'))
  vis.getAgenda.mockResolvedValue(HOURS)
})

describe('who sees it', () => {
  it('the switch off or not an asesor: back to Mi panel', async () => {
    st.on = false
    mount()
    expect(await screen.findByText('Mi panel')).toBeTruthy()
  })
  it('she is not his (plan / not_available): back to Mi panel', async () => {
    setup.readSettings.mockResolvedValue({ ok: false, code: 'plan', message: 'x' })
    mount()
    expect(await screen.findByText('Mi panel')).toBeTruthy()
  })
  it('not set up yet: «Primero activa tu asistente» → CONFIGURAR', async () => {
    setup.readSettings.mockResolvedValue(ok(settings({ state: 'not_set_up', setupCompleted: false })))
    mount()
    expect(await screen.findByText('Primero activa tu asistente')).toBeTruthy()
    expect(mine.readUsage).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'CONFIGURAR' }))
    expect(await screen.findByText('SET-UP PAGE')).toBeTruthy()
  })
  it('a failed read says so and retries', async () => {
    setup.readSettings.mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos cargar tu asistente.' })
    mount()
    expect(await screen.findByText('No pudimos cargar tu asistente.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByTestId('asistente-status')).toBeTruthy()
  })
  it('new terms: she has stopped until he reads them', async () => {
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: false } })))
    mount()
    expect(await screen.findByText('Los términos cambiaron. Vuelve a leerlos.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Leer' }))
    expect(await screen.findByText('SET-UP PAGE')).toBeTruthy()
  })
})

describe('the counter (the same number as the app)', () => {
  it('normal: «Llevas 640 de 950 mensajes este mes», answering, Pausar', async () => {
    mount()
    await screen.findByTestId('asistente-counter')
    expect(mine.readUsage).toHaveBeenCalledWith('me', NOW)
    expect(counter().textContent).toContain('Llevas 640 de 950 mensajes este mes')
    expect(counter().getAttribute('data-level')).toBe('normal')
    expect(within(status()).getByText('Respondiendo en tu WhatsApp')).toBeTruthy()
    expect(within(status()).getByRole('button', { name: /Pausar/ })).toBeTruthy()
  })
  it('700: yellow, 250 left, she keeps answering', async () => {
    mine.readUsage.mockResolvedValue(usage(700))
    mount()
    await screen.findByTestId('asistente-counter')
    expect(counter().getAttribute('data-level')).toBe('warn700')
    expect(within(counter()).getByText('Te quedan 250.')).toBeTruthy()
    expect(within(status()).getByText('Respondiendo en tu WhatsApp')).toBeTruthy()
  })
  it('900: orange, 50 left and when she pauses', async () => {
    mine.readUsage.mockResolvedValue(usage(900))
    mount()
    await screen.findByTestId('asistente-counter')
    expect(counter().getAttribute('data-level')).toBe('warn900')
    expect(counter().textContent).toContain(`Te quedan 50. Después se pausa hasta el${NBSP}1${NBSP}de${NBSP}enero.`)
  })
  it('950: En pausa until the 1st; buyers write to his WhatsApp; nothing to pause', async () => {
    mine.readUsage.mockResolvedValue(usage(950))
    mount()
    await screen.findByTestId('asistente-counter')
    expect(counter().getAttribute('data-level')).toBe('paused')
    expect(within(counter()).getByText('Tu asistente se pausó')).toBeTruthy()
    expect(counter().textContent).toContain(`Llegó a 950 mensajes. Vuelve el${NBSP}1${NBSP}de${NBSP}enero.`)
    expect(within(status()).getByText('En pausa')).toBeTruthy()
    expect(within(status()).getByText('Tus compradores te siguen escribiendo en tu WhatsApp Business. Respóndeles tú.')).toBeTruthy()
    expect(within(status()).queryByRole('button', { name: /Pausar/ })).toBeNull()
  })
  it('the simulator’s test counter is marked as such', async () => {
    mine.readUsage.mockResolvedValue(usageOf({ simLima: { count: 900 } }, NOW))
    mount()
    await screen.findByTestId('asistente-counter')
    expect(within(counter()).getByText('Contador de prueba del simulador')).toBeTruthy()
  })
  it('an unreadable counter says so (never a made-up 0)', async () => {
    mine.readUsage.mockResolvedValue(null)
    mount()
    await screen.findByTestId('asistente-counter')
    expect(within(counter()).getByText('No pudimos cargar tus mensajes de este mes.')).toBeTruthy()
    expect(counter().textContent).not.toContain('Llevas')
  })
})

describe('Pausar and Reanudar (as Hoy)', () => {
  it('Pausar 3 horas: until three hours from now; then En pausa, until when, and REANUDAR', async () => {
    mine.readUsage.mockResolvedValue(usage(910))
    mine.pauseAsistente.mockResolvedValue(ok(settings({ state: 'paused', pausedUntil: '2026-12-14T18:00:00.000Z', version: 8 }), 'paused'))
    mount()
    fireEvent.click(await within(await screen.findByTestId('asistente-status')).findByRole('button', { name: /Pausar/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Pausar tu asistente' })
    fireEvent.click(within(dialog).getByRole('radio', { name: '3 horas' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pausar 3 horas' }))
    await waitFor(() => expect(mine.pauseAsistente).toHaveBeenCalledWith('me', NOW + 3 * 3_600_000))
    expect(await screen.findByText('Tu asistente está en pausa.')).toBeTruthy()
    expect(within(status()).getByText('En pausa')).toBeTruthy()
    expect(within(status()).getByText('Hasta las 13:00 · Mientras, respondes tú.')).toBeTruthy()
    // While he paused her, the counter shows the count only (no month warning).
    expect(counter().getAttribute('data-level')).toBe('normal')
    expect(within(counter()).queryByText(/Te quedan/)).toBeNull()
    mine.resumeAsistente.mockResolvedValue(ok(settings(), 'resumed'))
    fireEvent.click(within(status()).getByRole('button', { name: /Reanudar/ }))
    expect(await screen.findByText('Tu asistente volvió a responder.')).toBeTruthy()
    expect(within(status()).getByText('Respondiendo en tu WhatsApp')).toBeTruthy()
  })
  it('a refused pause changes nothing and says so', async () => {
    mine.pauseAsistente.mockResolvedValue({ ok: false, code: 'invalid', message: 'No se pudo cambiar. Inténtalo de nuevo.' })
    mount()
    fireEvent.click(await within(await screen.findByTestId('asistente-status')).findByRole('button', { name: /Pausar/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Pausar tu asistente' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pausar 1 hora' }))
    expect(await screen.findByText('No se pudo cambiar. Inténtalo de nuevo.')).toBeTruthy()
    expect(within(status()).getByText('Respondiendo en tu WhatsApp')).toBeTruthy()
  })
  it('Reanudar with new terms opens the set-up for the consent', async () => {
    setup.readSettings.mockResolvedValue(ok(settings({ state: 'paused' })))
    mine.resumeAsistente.mockResolvedValue(ok(settings({ state: 'paused' }), 'needs_consent'))
    mount()
    expect(await within(await screen.findByTestId('asistente-status')).findByText('Hasta que la reanudes · Mientras, respondes tú.')).toBeTruthy()
    fireEvent.click(within(status()).getByRole('button', { name: /Reanudar/ }))
    expect(await screen.findByText('SET-UP PAGE')).toBeTruthy()
  })
  it('her drafts week', async () => {
    setup.readSettings.mockResolvedValue(ok(settings({ state: 'drafts_only', draftsOnlyUntil: '2026-12-21T15:00:00.000Z' })))
    mount()
    expect(await within(await screen.findByTestId('asistente-status')).findByText('Borradores hasta el 21 de diciembre')).toBeTruthy()
  })
})

describe('stopped by his inmobiliaria (AS-11 / ASI-15)', () => {
  it.each([
    ['paused_all', 'En pausa por tu inmobiliaria'],
    ['turned_off', 'Apagada por tu inmobiliaria'],
  ])('%s: says so; his own Pausar stays, no Reanudar (only an admin lifts it)', async (teamStop, title) => {
    setup.readSettings.mockResolvedValue(ok(settings({ teamStop })))
    mount()
    expect(await within(await screen.findByTestId('asistente-status')).findByText(title)).toBeTruthy()
    expect(within(status()).getByText(/^Tus compradores te siguen escribiendo a tu WhatsApp: respóndeles tú\./)).toBeTruthy()
    // Hostile review r1: he can still pause her himself, so she stays paused when the admin lifts it.
    expect(within(status()).getByRole('button', { name: /Pausar/ })).toBeTruthy()
    // UI review r1: Pausar beside «En pausa» says why.
    expect(within(status()).getByText(/Si la pausas tú, sigue en pausa cuando tu inmobiliaria la reanude\./)).toBeTruthy()
    expect(within(status()).queryByRole('button', { name: /Reanudar/ })).toBeNull()
  })
  it('his own pause under it still shows no Reanudar', async () => {
    setup.readSettings.mockResolvedValue(ok(settings({ state: 'paused', teamStop: 'turned_off' })))
    mount()
    await within(await screen.findByTestId('asistente-status')).findByText('Apagada por tu inmobiliaria')
    expect(within(status()).queryByRole('button', { name: /Reanudar/ })).toBeNull()
    expect(within(status()).queryByRole('button', { name: /Pausar/ })).toBeNull()
  })
})

describe('Calendario desconectado (board w-ai-cal-off)', () => {
  it('revoked: she keeps answering but offers no visits; Conectar de nuevo goes to Google and comes back here', async () => {
    cal.readCalendarStatus.mockResolvedValue(calStatus('needs_reconnect'))
    cal.startCalendarConnect.mockResolvedValue({ ok: true, url: 'https://accounts.google.com/o/oauth2/x' })
    const assign = vi.fn()
    Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, assign } })
    mount()
    expect(await screen.findByText('Tu Google Calendar se desconectó')).toBeTruthy()
    expect(screen.getByText('Tu asistente sigue respondiendo, pero no ofrece visitas hasta que lo conectes de nuevo.')).toBeTruthy()
    expect(within(status()).getByText('Responde, sin ofrecer visitas')).toBeTruthy()
    expect(within(screen.getByTestId('asistente-connections')).getByText('Sin acceso')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Conectar de nuevo' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/x'))
    expect(cal.remember).toHaveBeenCalledWith('/app/asistente')
  })
  it('connected: no card, the row says Conectado', async () => {
    mount()
    const conn = await screen.findByTestId('asistente-connections')
    expect(screen.queryByText('Tu Google Calendar se desconectó')).toBeNull()
    expect(within(conn).getAllByText('Conectado')).toHaveLength(2)
    expect(within(conn).getByText('+51 900 *** 105')).toBeTruthy()
  })
})

describe('Cómo te ayudo (the phone’s rows)', () => {
  it('shows the same rows and values', async () => {
    mount()
    const card = await screen.findByTestId('asistente-help')
    expect(within(card).getByText('Se presenta como')).toBeTruthy()
    expect(within(card).getByText('la asistente')).toBeTruthy()
    expect(within(card).getByText('De 22:00 a 07:00')).toBeTruthy()
    expect(within(card).getByText('Sí, a las 08:00')).toBeTruthy()
    expect(within(card).getByText('Vuelve a escribir al comprador que no responde')).toBeTruthy()
    expect(within(card).getByText('Lun · Sáb')).toBeTruthy()
  })
  it('changing quiet hours saves only that, at the version read', async () => {
    setup.saveSettings.mockResolvedValue(ok(settings({ preferences: { quietHours: { start: '21:00', end: '08:00' }, morningReport: { enabled: true, time: '08:00' }, quietBuyerFollowUp: { enabled: false } }, version: 8 })))
    mount()
    const card = await screen.findByTestId('asistente-help')
    fireEvent.click(within(card).getByRole('button', { name: /Horas de silencio/ }))
    const dialog = await screen.findByRole('dialog', { name: '¿Cuándo no quieres que te escriba a ti?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'De 21:00 a 08:00' }))
    await waitFor(() => expect(setup.saveSettings).toHaveBeenCalledWith('me', { preferences: { quietHours: { start: '21:00', end: '08:00' } } }, 7))
    expect(await within(card).findByText('De 21:00 a 08:00')).toBeTruthy()
  })
  it('the follow-up switch saves at once', async () => {
    setup.saveSettings.mockResolvedValue(ok(settings({ preferences: { quietHours: null, morningReport: null, quietBuyerFollowUp: { enabled: true } }, version: 8 })))
    mount()
    const card = await screen.findByTestId('asistente-help')
    fireEvent.click(within(card).getByRole('switch', { name: /Vuelve a escribir/ }))
    await waitFor(() => expect(setup.saveSettings).toHaveBeenCalledWith('me', { preferences: { quietBuyerFollowUp: { enabled: true } } }, 7))
  })
  it('la / el', async () => {
    setup.saveSettings.mockResolvedValue(ok(settings({ introduceAs: 'el', version: 8 })))
    mount()
    const card = await screen.findByTestId('asistente-help')
    fireEvent.click(within(card).getByRole('button', { name: /Se presenta como/ }))
    const dialog = await screen.findByRole('dialog', { name: '¿Cómo se presenta?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'el asistente' }))
    await waitFor(() => expect(setup.saveSettings).toHaveBeenCalledWith('me', { introduceAs: 'el' }, 7))
  })
  it('a stale screen reads again and says so', async () => {
    setup.saveSettings.mockResolvedValue({ ok: false, code: 'stale', message: 'Cambió en otro lugar.' })
    mount()
    const card = await screen.findByTestId('asistente-help')
    fireEvent.click(within(card).getByRole('button', { name: /Resumen de la mañana/ }))
    const dialog = await screen.findByRole('dialog', { name: '¿Te mando un resumen cada mañana?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'No' }))
    expect(await screen.findByText('Cambió en otro lugar.')).toBeTruthy()
    await waitFor(() => expect(setup.readSettings).toHaveBeenCalledTimes(2))
  })
  it('Horario de visitas opens the hours page', async () => {
    mount()
    const card = await screen.findByTestId('asistente-help')
    fireEvent.click(within(card).getByRole('link', { name: /Horario de visitas/ }))
    expect(await screen.findByText('HOURS PAGE')).toBeTruthy()
  })
})

describe('hostile review r1', () => {
  it('a connection read that throws leaves that row out; the page still loads', async () => {
    wa.loadStatus.mockRejectedValue(new Error('boom'))
    mount()
    expect(await screen.findByTestId('asistente-status')).toBeTruthy()
    expect(within(screen.getByTestId('asistente-connections')).queryByText('WhatsApp Business')).toBeNull()
  })
  it('a settings read that throws shows the error, not a skeleton', async () => {
    setup.readSettings.mockRejectedValue(new Error('boom'))
    mount()
    expect(await screen.findByText('No pudimos cargar tu asistente.')).toBeTruthy()
  })
  it('two quick taps save once', async () => {
    let done: (v: unknown) => void = () => {}
    setup.saveSettings.mockReturnValue(new Promise((r) => { done = r }))
    mount()
    const card = await screen.findByTestId('asistente-help')
    fireEvent.click(within(card).getByRole('button', { name: /Horas de silencio/ }))
    const dialog = await screen.findByRole('dialog', { name: '¿Cuándo no quieres que te escriba a ti?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'De 21:00 a 08:00' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Te escribe a cualquier hora' }))
    done(ok(settings({ version: 8 })))
    await waitFor(() => expect(setup.saveSettings).toHaveBeenCalledTimes(1))
  })
  it('a timed pause ends on screen by itself', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(NOW)
    setup.readSettings.mockResolvedValueOnce(ok(settings({ state: 'paused', pausedUntil: new Date(NOW + 60_000).toISOString() })))
    mount()
    await vi.waitFor(() => expect(screen.getByTestId('asistente-status').textContent).toContain('En pausa'))
    vi.setSystemTime(NOW + 62_000)
    await vi.advanceTimersByTimeAsync(62_000)
    await vi.waitFor(() => expect(screen.getByTestId('asistente-status').textContent).toContain('Respondiendo en tu WhatsApp'))
    vi.useRealTimers()
  })
  it('Pausar opens at 1 hora each time', async () => {
    mine.pauseAsistente.mockResolvedValue({ ok: false, code: 'invalid', message: 'No se pudo cambiar. Inténtalo de nuevo.' })
    mount()
    const pauseBtn = await within(await screen.findByTestId('asistente-status')).findByRole('button', { name: /Pausar/ })
    fireEvent.click(pauseBtn)
    let dialog = await screen.findByRole('dialog', { name: 'Pausar tu asistente' })
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Hasta el lunes' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pausar hasta el lunes' }))
    await screen.findByText('No se pudo cambiar. Inténtalo de nuevo.')
    fireEvent.click(within(status()).getByRole('button', { name: /Pausar/ }))
    dialog = await screen.findByRole('dialog', { name: 'Pausar tu asistente' })
    expect(within(dialog).getByRole('button', { name: 'Pausar 1 hora' })).toBeTruthy()
  })
})
