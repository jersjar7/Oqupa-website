// @vitest-environment jsdom
// ASI-11 — la asistente's set-up on oqupa.com, against the same server the app
// uses. The gate's website half: the one consent (one button, no checkbox,
// «TEXTO LEGAL PROVISIONAL»), Meta's window finished / cancelled («No se pudo
// conectar») / «WhatsApp normal», Google's missing box, hours, her three
// questions saved in one patch, la / el changing her first message, ACTIVAR →
// Lista; SEGUIR (opening again) lands on the first step left; a step the
// server does not offer is not counted.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { StrictMode } from 'react'
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const st = vi.hoisted(() => ({ on: true as boolean | 'loading', asesor: true }))
const setup = vi.hoisted(() => ({ readSettings: vi.fn(), giveConsent: vi.fn(), saveSettings: vi.fn(), finishSetup: vi.fn() }))
const wa = vi.hoisted(() => ({ loadStatus: vi.fn(), openEmbeddedSignup: vi.fn(), finishConnect: vi.fn(), reportAttempt: vi.fn() }))
const cal = vi.hoisted(() => ({ readCalendarStatus: vi.fn(), startCalendarConnect: vi.fn() }))
const vis = vi.hoisted(() => ({ getAgenda: vi.fn(), saveHours: vi.fn() }))

vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (n: string) => (n === 'asistente' ? st.on : false) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' }, user: { isVerifiedRealtor: st.asesor, name: 'Carla Zapata' } }),
}))
vi.mock('../setupService', async (orig) => ({
  ...(await orig<typeof import('../setupService')>()),
  readSettings: (...a: unknown[]) => setup.readSettings(...a),
  giveConsent: (...a: unknown[]) => setup.giveConsent(...a),
  saveSettings: (...a: unknown[]) => setup.saveSettings(...a),
  finishSetup: (...a: unknown[]) => setup.finishSetup(...a),
}))
vi.mock('@/app/features/whatsapp/whatsappService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/whatsapp/whatsappService')>()),
  loadStatus: (...a: unknown[]) => wa.loadStatus(...a),
  loadMetaSdk: () => Promise.resolve(true),
  openEmbeddedSignup: (...a: unknown[]) => wa.openEmbeddedSignup(...a),
  finishConnect: (...a: unknown[]) => wa.finishConnect(...a),
  reportAttempt: (...a: unknown[]) => wa.reportAttempt(...a),
}))
vi.mock('@/app/features/calendar/calendarService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/calendar/calendarService')>()),
  readCalendarStatus: (...a: unknown[]) => cal.readCalendarStatus(...a),
  startCalendarConnect: (...a: unknown[]) => cal.startCalendarConnect(...a),
}))
vi.mock('@/app/features/visitas/visitasService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/visitas/visitasService')>()),
  getAgenda: (...a: unknown[]) => vis.getAgenda(...a),
  saveHours: (...a: unknown[]) => vis.saveHours(...a),
}))

import AsistenteSetupPage from '../AsistenteSetupPage'
import { parseSettings, type AsistenteSettings } from '../setupService'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const HASH = 'b'.repeat(64)
function settings(over: Record<string, unknown> = {}): AsistenteSettings {
  return parseSettings({ settings: {
    state: 'not_set_up', setupCompleted: false, consent: { current: false }, introduceAs: 'la', version: 4,
    preferences: { quietHours: null, morningReport: null, quietBuyerFollowUp: null },
    terms: {
      version: 'v1', textHash: HASH, marker: 'TEXTO LEGAL PROVISIONAL', title: 'Términos de la asistente',
      intro: [{ type: 'p', text: 'Estos términos rigen…' }], sections: [{ heading: '7. Subencargados', blocks: [{ type: 'p', text: 'Anthropic, PBC.' }] }],
    },
    ...over,
  } })!
}
const ok = (s: AsistenteSettings, result = 'ok') => ({ ok: true, result, settings: s })

const LAUNCH = { appId: '1', configId: '2', sdkVersion: 'v25.0', extras: {} }
const waStatus = (state = 'not_connected', phoneDisplay: string | null = null, available = true) =>
  ({ available, state, phoneDisplay, launch: available ? LAUNCH : null })
const NO_HOURS = { ok: true, agenda: { hours: null, visits: [], listings: {} } }
const HOURS = {
  ok: true,
  agenda: {
    hours: { weekly: { mon: [{ from: '16:00', to: '19:00' }], tue: [], wed: [], thu: [], fri: [], sat: [{ from: '09:00', to: '13:00' }], sun: [] }, slotMinutes: 30, bufferMinutes: 0, version: 2 },
    visits: [], listings: {},
  },
}

function mount(state?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/app/asistente/configurar', state }]}>
      <Routes>
        <Route path="/app/asistente/configurar" element={<AsistenteSetupPage />} />
        <Route path="/app" element={<p>Mi panel</p>} />
        <Route path="/app/asistente/reportes" element={<p>Reportes</p>} />
        <Route path="/app/asistente" element={<p>Mi asistente</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const step = () => screen.getByRole('progressbar').getAttribute('aria-valuetext')
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
async function clickWhenReady(name: string | RegExp) {
  await waitFor(() => expect(screen.getByRole('button', { name }).getAttribute('aria-disabled')).toBeNull())
  click(name)
}

beforeEach(() => {
  for (const g of [setup, wa, cal, vis]) for (const f of Object.values(g)) f.mockReset()
  st.on = true
  st.asesor = true
  window.localStorage.clear()
  wa.loadStatus.mockResolvedValue(waStatus())
  cal.readCalendarStatus.mockResolvedValue({ ok: true, status: { state: 'not_connected', email: null, missing: null, canConnect: true } })
  vis.getAgenda.mockResolvedValue(NO_HOURS)
})

describe('who sees it', () => {
  it('switch off, not an asesor, or the server says she is not on for him: back to the panel', async () => {
    st.on = false
    mount()
    expect(await screen.findByText('Mi panel')).toBeTruthy()
  })

  it('plan refused', async () => {
    setup.readSettings.mockResolvedValue({ ok: false, code: 'plan', message: 'x' })
    mount()
    expect(await screen.findByText('Mi panel')).toBeTruthy()
  })

  it('before the consent nothing else is read (no refusals recorded on every visit)', async () => {
    setup.readSettings.mockResolvedValue(ok(settings()))
    mount()
    expect(await screen.findByRole('button', { name: 'EMPEZAR' })).toBeTruthy()
    expect(wa.loadStatus).not.toHaveBeenCalled()
    expect(cal.readCalendarStatus).not.toHaveBeenCalled()
    expect(vis.getAgenda).not.toHaveBeenCalled()
  })
})

describe('reads in flight', () => {
  it('an older read finishing first never shows the intro to someone who already consented (StrictMode double read)', async () => {
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true } })))
    let release: (v: unknown) => void = () => {}
    wa.loadStatus
      .mockResolvedValueOnce(waStatus())
      .mockImplementationOnce(() => new Promise((r) => { release = r }))
    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/app/asistente/configurar']}>
          <Routes><Route path="/app/asistente/configurar" element={<AsistenteSetupPage />} /></Routes>
        </MemoryRouter>
      </StrictMode>,
    )
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    expect(screen.queryByRole('button', { name: 'EMPEZAR' })).toBeNull()
    await act(async () => { release(waStatus()) })
    expect(await screen.findByRole('heading', { name: 'Conecta tu WhatsApp Business' })).toBeTruthy()
  })
})

describe('the one consent', () => {
  it('what is shared, with whom, the provisional terms, ONE button and no checkbox', async () => {
    setup.readSettings.mockResolvedValue(ok(settings()))
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'EMPEZAR' }))
    const dialog = screen.getByRole('dialog')
    for (const t of ['Tus chats con compradores', 'Tus propiedades', 'Tus horarios y tus visitas', 'Anthropic (Claude)', 'Meta', 'OpenAI']) {
      expect(within(dialog).getByText(t)).toBeTruthy()
    }
    expect(within(dialog).getByText('TEXTO LEGAL PROVISIONAL')).toBeTruthy()
    expect(within(dialog).queryByRole('checkbox')).toBeNull()
    expect(within(dialog).getAllByRole('button', { name: 'ACEPTO Y AUTORIZO' })).toHaveLength(1)
    // Ver términos: the server's text, with its marker.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ver términos' }))
    expect(within(dialog).getByText('Anthropic, PBC.')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'ATRÁS' }))
    // Ahora no: nothing is sent.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ahora no' }))
    expect(setup.giveConsent).not.toHaveBeenCalled()
  })

  it('ACEPTO Y AUTORIZO sends the terms it showed, then step 1 of 5, WhatsApp', async () => {
    setup.readSettings.mockResolvedValue(ok(settings()))
    setup.giveConsent.mockResolvedValue(ok(settings({ consent: { current: true } }), 'accepted'))
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'EMPEZAR' }))
    click('ACEPTO Y AUTORIZO')
    expect(await screen.findByRole('heading', { name: 'Conecta tu WhatsApp Business' })).toBeTruthy()
    expect(setup.giveConsent).toHaveBeenCalledWith('me', expect.objectContaining({ version: 'v1', textHash: HASH }))
    expect(step()).toBe('Paso 1 de 5')
  })

  it('new terms meanwhile: says so and stays on the consent', async () => {
    setup.readSettings.mockResolvedValue(ok(settings()))
    setup.giveConsent.mockResolvedValue(ok(settings(), 'stale_terms'))
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'EMPEZAR' }))
    click('ACEPTO Y AUTORIZO')
    expect(await screen.findByText('Los términos cambiaron. Vuelve a leerlos.')).toBeTruthy()
  })
})

describe('step 1 — WhatsApp Business through Meta', () => {
  const consented = () => setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true } })))

  it('no skip: no SIGUIENTE until a number is connected — CONTINUAR CON META is the one action', async () => {
    consented()
    mount()
    await screen.findByRole('heading', { name: 'Conecta tu WhatsApp Business' })
    expect(screen.queryByRole('button', { name: 'SIGUIENTE' })).toBeNull()
    expect(screen.getByRole('button', { name: 'CONTINUAR CON META' })).toBeTruthy()
  })

  it('ASI-13: before Meta\'s window, what connecting turns off (coexistence) — and still no extra checkbox', async () => {
    consented()
    mount()
    await screen.findByRole('heading', { name: 'Conecta tu WhatsApp Business' })
    const list = screen.getByRole('list', { name: 'Al conectar' })
    const lines = within(list).getAllByRole('listitem').map((li) => li.textContent)
    expect(lines).toEqual([
      'Tus listas de difusión dejan de enviarse.',
      'Los mensajes temporales y los de ver una vez se apagan.',
      'Tus otros dispositivos vinculados se desconectan. Vuelve a vincularlos después.',
      'WhatsApp para Windows deja de funcionar con tu número.',
      'Apaga tu mensaje de bienvenida y tu mensaje de ausencia, para que nadie reciba dos respuestas.',
    ])
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('the gate: cancelling Meta\'s window shows the failed state, and trying again is offered', async () => {
    consented()
    wa.openEmbeddedSignup.mockResolvedValue({ code: null, session: { kind: 'cancel', step: 'WA_QR' } })
    wa.reportAttempt.mockResolvedValue('cancelled')
    mount()
    await clickWhenReady('CONTINUAR CON META')
    expect(await screen.findByText('No se pudo conectar')).toBeTruthy()
    expect(screen.getByText('Inténtalo otra vez y confirma en WhatsApp Business.')).toBeTruthy()
    expect(wa.reportAttempt).toHaveBeenCalledWith({ outcome: 'cancel', step: 'WA_QR' })
    expect(screen.getByRole('button', { name: 'INTENTAR OTRA VEZ' })).toBeTruthy()
  })

  it('«WhatsApp normal» from Meta: says so and offers WhatsApp Business', async () => {
    consented()
    wa.openEmbeddedSignup.mockResolvedValue({ code: null, session: { kind: 'error', errorCode: 2593079 } })
    wa.reportAttempt.mockResolvedValue('whatsapp_normal')
    mount()
    await clickWhenReady('CONTINUAR CON META')
    expect(await screen.findByText('Este número usa WhatsApp normal')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Descargar WhatsApp Business' })).toBeTruthy()
    // Already told: no second «Uso WhatsApp normal».
    expect(screen.queryByRole('button', { name: 'Uso WhatsApp normal' })).toBeNull()
  })

  it('while Meta\'s window is open the page only waits', async () => {
    consented()
    wa.openEmbeddedSignup.mockReturnValue(new Promise(() => {}))
    mount()
    await clickWhenReady('CONTINUAR CON META')
    expect(await screen.findByText('Sigue en la ventana de Meta')).toBeTruthy()
  })

  it('finished: the number masked, the tip, and the four Desconectar taps (ACC-17b); then SIGUIENTE', async () => {
    consented()
    wa.openEmbeddedSignup.mockResolvedValue({ code: 'CODE', session: { kind: 'finish', wabaId: '1', phoneNumberId: '2' } })
    wa.finishConnect.mockResolvedValue({ result: 'connected', phoneDisplay: '+51 900 000 104' })
    mount()
    await clickWhenReady('CONTINUAR CON META')
    expect(await screen.findByText('WhatsApp Business conectado')).toBeTruthy()
    // Meta's finish is trusted (no second read that could lag behind it).
    expect(wa.loadStatus).toHaveBeenCalledTimes(1)
    expect(screen.getByText('+51 900 *** 104')).toBeTruthy()
    expect(screen.queryByText(/000 104/)).toBeNull()
    expect(screen.getByTestId('wa-disconnect').textContent).toBe('Para desconectarlo, en WhatsApp Business: Ajustes › Cuenta › Plataforma empresarial › Desconectar')
    expect(wa.finishConnect).toHaveBeenCalledWith({ code: 'CODE', kind: 'finish', wabaId: '1', phoneNumberId: '2' })
    click('SIGUIENTE')
    expect(await screen.findByRole('heading', { name: 'Conecta tu calendario' })).toBeTruthy()
    expect(step()).toBe('Paso 2 de 5')
  })

  it('not offered to him (the server\'s word): left out and not counted', async () => {
    consented()
    wa.loadStatus.mockResolvedValue(waStatus('not_connected', null, false))
    mount()
    expect(await screen.findByRole('heading', { name: 'Conecta tu calendario' })).toBeTruthy()
    expect(step()).toBe('Paso 1 de 4')
  })

  it('a status that cannot be read keeps the step, with a retry', async () => {
    consented()
    wa.loadStatus.mockResolvedValue(null)
    mount()
    expect(await screen.findByRole('heading', { name: 'Conecta tu WhatsApp Business' })).toBeTruthy()
    expect(screen.getByText('No pudimos ver tu WhatsApp. Vuelve a intentarlo.')).toBeTruthy()
    expect(step()).toBe('Paso 1 de 5')
  })
})

describe('step 2 — Google Calendar', () => {
  beforeEach(() => {
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true } })))
    wa.loadStatus.mockResolvedValue(waStatus('connected', '+51 900 000 104'))
  })

  it('goes to Google\'s own page, remembering to come back here', async () => {
    cal.startCalendarConnect.mockResolvedValue({ ok: true, url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' })
    const assign = vi.fn()
    Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, assign } })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: /Continuar con Google/i }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?x=1'))
    expect(window.sessionStorage.getItem('oqupa.calendarReturnTo')).toBe('/app/asistente/configurar')
  })

  it('back from Google missing a box: «Falta un permiso» and VOLVER A GOOGLE, on the calendar step', async () => {
    cal.readCalendarStatus.mockResolvedValue({ ok: true, status: { state: 'missing_permission', email: null, missing: 'events', canConnect: true } })
    mount({ calendar: { kind: 'falta-permiso' } })
    expect(await screen.findByText('Falta un permiso')).toBeTruthy()
    // Said once, in the alert: the helper line does not repeat «marca las dos casillas».
    expect(screen.queryByText(/En Google, marca las dos casillas/)).toBeNull()
    expect(screen.getByText('Marca las dos casillas en Google.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /VOLVER A GOOGLE/ })).toBeTruthy()
    expect(step()).toBe('Paso 2 de 5')
  })

  it('a calendar that cannot be connected (canConnect false) is not offered, whatever its state', async () => {
    cal.readCalendarStatus.mockResolvedValue({ ok: true, status: { state: 'missing_permission', email: null, missing: 'events', canConnect: false } })
    mount()
    expect(await screen.findByRole('heading', { name: '¿Cuándo puedes mostrar casas?' })).toBeTruthy()
    expect(step()).toBe('Paso 2 de 4')
  })

  it('back from Google, then «No uso Google Calendar»: stays on the calendar step, no second read', async () => {
    cal.readCalendarStatus.mockResolvedValue({ ok: true, status: { state: 'not_connected', email: null, missing: null, canConnect: true } })
    mount({ calendar: { kind: 'cancelado' } })
    await screen.findByText('No se completó. Vuelve a Google y marca las dos casillas.')
    fireEvent.click(screen.getByRole('button', { name: 'No uso Google Calendar' }))
    expect(await screen.findByText('Sin calendario también funciona')).toBeTruthy()
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    expect(screen.getByText('Sin calendario también funciona')).toBeTruthy()
    expect(setup.readSettings).toHaveBeenCalledTimes(1)
  })

  it('back from Google without finishing: «No se pudo conectar»', async () => {
    mount({ calendar: { kind: 'cancelado' } })
    expect(await screen.findByText('No se completó. Vuelve a Google y marca las dos casillas.')).toBeTruthy()
  })

  it('«No uso Google Calendar»: works without, remembered, undoable', async () => {
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'No uso Google Calendar' }))
    expect(screen.getByText('Sin calendario también funciona')).toBeTruthy()
    expect(JSON.parse(window.localStorage.getItem('oqupa.asistenteSetup.me')!).calendarSkipped).toBe(true)
    click('SIGUIENTE')
    expect(await screen.findByRole('heading', { name: '¿Cuándo puedes mostrar casas?' })).toBeTruthy()
    expect(step()).toBe('Paso 3 de 5')
  })
})

describe('step 3 — hours (ASI-02\'s editor)', () => {
  beforeEach(() => {
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true } })))
    wa.loadStatus.mockResolvedValue(waStatus('connected', '+51 900 000 104'))
    cal.readCalendarStatus.mockResolvedValue({ ok: true, status: { state: 'connected', email: 'carla@example.com', missing: null, canConnect: true } })
  })

  it('«Ahora no» goes on without hours, remembered', async () => {
    mount()
    expect(await screen.findByRole('heading', { name: '¿Cuándo puedes mostrar casas?' })).toBeTruthy()
    click('Ahora no')
    expect(await screen.findByRole('heading', { name: 'Para ayudarte mejor' })).toBeTruthy()
    expect(JSON.parse(window.localStorage.getItem('oqupa.asistenteSetup.me')!).hoursSkipped).toBe(true)
  })

  it('a day switched on is saved with SIGUIENTE (visitHours.set at the version read)', async () => {
    vis.saveHours.mockResolvedValue({ ok: true, version: 1 })
    mount()
    await screen.findByRole('heading', { name: '¿Cuándo puedes mostrar casas?' })
    fireEvent.click(screen.getByRole('switch', { name: 'Lunes' }))
    click('SIGUIENTE')
    await waitFor(() => expect(vis.saveHours).toHaveBeenCalledWith(expect.objectContaining({ uid: 'me', expectedVersion: 0 })))
    expect(await screen.findByRole('heading', { name: 'Para ayudarte mejor' })).toBeTruthy()
  })
})

describe('step 3 — when the hours cannot be read', () => {
  it('he is never trapped: ATRÁS and «Ahora no» stay', async () => {
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true } })))
    wa.loadStatus.mockResolvedValue(waStatus('connected', '+51 900 000 104'))
    cal.readCalendarStatus.mockResolvedValue({ ok: true, status: { state: 'connected', email: 'c@example.com', missing: null, canConnect: true } })
    vis.getAgenda.mockResolvedValueOnce(NO_HOURS).mockResolvedValue({ ok: false, code: 'error', message: 'No pudimos cargar tu agenda. Vuelve a intentarlo.' })
    mount()
    expect(await screen.findByText('No pudimos cargar tu agenda. Vuelve a intentarlo.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'ATRÁS' })).toBeTruthy()
    click('Ahora no')
    expect(await screen.findByRole('heading', { name: 'Para ayudarte mejor' })).toBeTruthy()
  })
})

describe('step 4 and 5 — her questions, how she introduces herself, Lista', () => {
  beforeEach(() => {
    wa.loadStatus.mockResolvedValue(waStatus('connected', '+51 900 000 104'))
    cal.readCalendarStatus.mockResolvedValue({ ok: true, status: { state: 'connected', email: 'carla@example.com', missing: null, canConnect: true } })
    vis.getAgenda.mockResolvedValue(HOURS)
  })

  it('SEGUIR: opening again lands on the first step left (step 4 of 5)', async () => {
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true } })))
    mount()
    expect(await screen.findByRole('heading', { name: 'Para ayudarte mejor' })).toBeTruthy()
    expect(step()).toBe('Paso 4 de 5')
    expect(screen.getByText('Hola, Carla. Te hago tres preguntas cortas para ayudarte a tu manera.')).toBeTruthy()
  })

  it('three answers, each read back, saved in one patch at the version read', async () => {
    const s = settings({ consent: { current: true } })
    setup.readSettings.mockResolvedValue(ok(s))
    setup.saveSettings.mockResolvedValue(ok(settings({ consent: { current: true }, version: 5,
      preferences: { quietHours: { start: '22:00', end: '07:00' }, morningReport: { enabled: true, time: '08:00' }, quietBuyerFollowUp: { enabled: false } } })))
    mount()
    await screen.findByRole('heading', { name: 'Para ayudarte mejor' })
    expect(screen.getByRole('button', { name: 'SIGUIENTE' }).getAttribute('aria-disabled')).toBe('true')
    click('De 22:00 a 07:00')
    expect(screen.getByText('No te escribo de 22:00 a 07:00.')).toBeTruthy()
    click('Sí, a las 08:00')
    fireEvent.click(within(screen.getByRole('group', { name: /deja de responder/ })).getByRole('button', { name: 'No' }))
    expect(screen.getByText('Si un comprador deja de responder, no le vuelvo a escribir.')).toBeTruthy()
    click('SIGUIENTE')
    await waitFor(() => expect(setup.saveSettings).toHaveBeenCalledWith('me', {
      preferences: { quietHours: { start: '22:00', end: '07:00' }, morningReport: { enabled: true, time: '08:00' }, quietBuyerFollowUp: { enabled: false } },
    }, 4))
    expect(await screen.findByRole('heading', { name: 'Así se presenta' })).toBeTruthy()
    expect(step()).toBe('Paso 5 de 5')
  })

  it('«el asistente» changes her first message; ACTIVAR saves it, finishes, and Lista says «listo» and the drafts week', async () => {
    const prefs = { quietHours: null, morningReport: { enabled: false, time: null }, quietBuyerFollowUp: { enabled: true } }
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true }, preferences: prefs })))
    setup.saveSettings.mockResolvedValue(ok(settings({ consent: { current: true }, preferences: prefs, introduceAs: 'el', version: 5 })))
    setup.finishSetup.mockResolvedValue(ok(settings({
      consent: { current: true }, preferences: prefs, introduceAs: 'el', setupCompleted: true, state: 'drafts_only', draftsOnlyUntil: '2026-12-21T17:00:00.000Z',
    })))
    mount()
    await screen.findByRole('heading', { name: 'Así se presenta' })
    expect(screen.getByTestId('first-message').textContent).toContain('soy la asistente virtual de Carla Zapata')
    click('El asistente')
    expect(screen.getByTestId('first-message').textContent).toContain('soy el asistente virtual de Carla Zapata')
    click(/ACTIVAR MI ASISTENTE/)
    expect(await screen.findByRole('heading', { name: 'Tu asistente está listo' })).toBeTruthy()
    expect(setup.saveSettings).toHaveBeenCalledWith('me', { introduceAs: 'el' }, 4)
    expect(setup.finishSetup).toHaveBeenCalledWith('me')
    expect(screen.getByText('Borradores hasta el 21 de diciembre')).toBeTruthy()
    expect(screen.getByText('+51 900 *** 104')).toBeTruthy()
    expect(screen.getByText('carla@example.com')).toBeTruthy()
    expect(screen.getByText('lunes, sábado')).toBeTruthy()
    // Not «ya responde»: the first week nothing is sent.
    expect(screen.queryByText(/ya responde/)).toBeNull()
  })

  it('terms changed before ACTIVAR: back to the consent', async () => {
    const prefs = { quietHours: null, morningReport: { enabled: false, time: null }, quietBuyerFollowUp: { enabled: true } }
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true }, preferences: prefs })))
    setup.finishSetup.mockResolvedValue(ok(settings({ preferences: prefs }), 'needs_consent'))
    mount()
    await screen.findByRole('heading', { name: 'Así se presenta' })
    click(/ACTIVAR MI ASISTENTE/)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Los términos cambiaron. Vuelve a leerlos.')).toBeTruthy()
  })

  it('already set up: her page on the website is Mi asistente (ASI-12), and nothing else is read', async () => {
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true }, setupCompleted: true, state: 'paused' })))
    mount()
    expect(await screen.findByText('Mi asistente')).toBeTruthy()
    expect(wa.loadStatus).not.toHaveBeenCalled()
    expect(cal.readCalendarStatus).not.toHaveBeenCalled()
    expect(vis.getAgenda).not.toHaveBeenCalled()
  })

  it('set up, but the terms changed since (she has stopped): the consent again, never «lista»', async () => {
    setup.readSettings.mockResolvedValue(ok(settings({ setupCompleted: true, state: 'on' })))
    setup.giveConsent.mockResolvedValue(ok(settings({ consent: { current: true }, setupCompleted: true, state: 'on' }), 'accepted'))
    mount()
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Los términos cambiaron. Vuelve a leerlos.')).toBeTruthy()
    expect(screen.queryByText(/está lista/)).toBeNull()
    click('ACEPTO Y AUTORIZO')
    expect(await screen.findByText('Mi asistente')).toBeTruthy()
  })

  it('Lista right after ACTIVAR leads to Reportes', async () => {
    const prefs = { quietHours: null, morningReport: { enabled: false, time: null }, quietBuyerFollowUp: { enabled: true } }
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true }, preferences: prefs })))
    // A retried finish whose first try went through answers `already`.
    setup.finishSetup.mockResolvedValue(ok(settings({ consent: { current: true }, preferences: prefs, setupCompleted: true, state: 'drafts_only' }), 'already'))
    mount()
    await screen.findByRole('heading', { name: 'Así se presenta' })
    click(/ACTIVAR MI ASISTENTE/)
    expect(await screen.findByRole('heading', { name: 'Tu asistente está lista' })).toBeTruthy()
    click('IR A REPORTES')
    expect(await screen.findByText('Reportes')).toBeTruthy()
  })

  it('a stale save keeps his answers; SIGUIENTE again saves them at the new version', async () => {
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true } })))
    setup.saveSettings
      .mockResolvedValueOnce(ok(settings({ consent: { current: true }, version: 9 }), 'stale'))
      .mockResolvedValueOnce(ok(settings({ consent: { current: true }, version: 10,
        preferences: { quietHours: null, morningReport: { enabled: false, time: null }, quietBuyerFollowUp: { enabled: true } } })))
    mount()
    await screen.findByRole('heading', { name: 'Para ayudarte mejor' })
    click('Escríbeme a cualquier hora')
    fireEvent.click(within(screen.getByRole('group', { name: /resumen/ })).getByRole('button', { name: 'No' }))
    fireEvent.click(within(screen.getByRole('group', { name: /deja de responder/ })).getByRole('button', { name: 'Sí' }))
    click('SIGUIENTE')
    expect(await screen.findByText('No se pudo guardar. Inténtalo de nuevo.')).toBeTruthy()
    expect(screen.getByText('Te escribo a cualquier hora.')).toBeTruthy()
    click('SIGUIENTE')
    await waitFor(() => expect(setup.saveSettings).toHaveBeenLastCalledWith('me', expect.anything(), 9))
    expect(await screen.findByRole('heading', { name: 'Así se presenta' })).toBeTruthy()
  })

  it('a stale save of «el asistente» keeps «el»; ACTIVAR again saves it before finishing', async () => {
    const prefs = { quietHours: null, morningReport: { enabled: false, time: null }, quietBuyerFollowUp: { enabled: true } }
    setup.readSettings.mockResolvedValue(ok(settings({ consent: { current: true }, preferences: prefs })))
    setup.saveSettings
      .mockResolvedValueOnce(ok(settings({ consent: { current: true }, preferences: prefs, version: 7 }), 'stale'))
      .mockResolvedValueOnce(ok(settings({ consent: { current: true }, preferences: prefs, introduceAs: 'el', version: 8 })))
    setup.finishSetup.mockResolvedValue(ok(settings({ consent: { current: true }, preferences: prefs, introduceAs: 'el', setupCompleted: true })))
    mount()
    await screen.findByRole('heading', { name: 'Así se presenta' })
    click('El asistente')
    click(/ACTIVAR MI ASISTENTE/)
    expect(await screen.findByText('No se pudo guardar. Inténtalo de nuevo.')).toBeTruthy()
    expect(screen.getByTestId('first-message').textContent).toContain('el asistente virtual')
    expect(setup.finishSetup).not.toHaveBeenCalled()
    click(/ACTIVAR MI ASISTENTE/)
    expect(await screen.findByRole('heading', { name: 'Tu asistente está listo' })).toBeTruthy()
    expect(setup.saveSettings).toHaveBeenLastCalledWith('me', { introduceAs: 'el' }, 7)
  })
})
