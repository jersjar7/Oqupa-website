// @vitest-environment jsdom
// ASI-13 — Conversaciones on oqupa.com. Gate, website half: his own chats
// only (no teammate switch); the website has no place to type a reply; Abrir
// en WhatsApp opens his WhatsApp at that chat; «Respondes tú» with SÍ, QUE
// SIGA (5 seconds of Deshacer); past 24 hours only ENVIAR POR WHATSAPP;
// Bloquear número with Deshacer; Reportar esta respuesta on her replies only.
// The server is mocked here: block and report reach staging at the next push.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const st = vi.hoisted(() => ({ on: true as boolean | 'loading', asesor: true, wide: true }))
const setup = vi.hoisted(() => ({ readSettings: vi.fn() }))
const mine = vi.hoisted(() => ({ readUsage: vi.fn() }))
const svc = vi.hoisted(() => ({
  readChats: vi.fn(), readLatestMessages: vi.fn(), readChat: vi.fn(), readMessages: vi.fn(), readLeftNotices: vi.fn(),
  handback: vi.fn(), setBlocked: vi.fn(), reportReply: vi.fn(), replyWindow: vi.fn(),
  readAiDraft: vi.fn(), claimAiDraft: vi.fn(), discardAiDraft: vi.fn(),
}))

vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (n: string) => (n === 'asistente' ? st.on : false) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true, useMediaQuery: () => st.wide }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' }, user: { isVerifiedRealtor: st.asesor, name: 'Jorge Morales' } }),
}))
vi.mock('@/app/features/asistenteSetup/setupService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/asistenteSetup/setupService')>()),
  readSettings: (...a: unknown[]) => setup.readSettings(...a),
}))
vi.mock('@/app/features/asistenteMine/mineService', () => ({ readUsage: (...a: unknown[]) => mine.readUsage(...a) }))
vi.mock('../conversationsService', () => Object.fromEntries(Object.keys(svc).map((k) => [k, (...a: unknown[]) => (svc as Record<string, (...x: unknown[]) => unknown>)[k]!(...a)])))

import ConversacionesPage from '../ConversacionesPage'
import { parseSettings, type AsistenteSettings } from '@/app/features/asistenteSetup/setupService'
import { usageOf } from '@/app/features/asistenteMine/mineWords'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const NOW = Date.parse('2026-12-14T15:00:00Z')
const H = 3_600_000
const ago = (h: number) => NOW - h * H

function settings(over: Record<string, unknown> = {}): AsistenteSettings {
  return parseSettings({ settings: {
    state: 'on', setupCompleted: true, consent: { current: true }, introduceAs: 'la', version: 7,
    preferences: { quietHours: null, morningReport: { enabled: false, time: null }, quietBuyerFollowUp: { enabled: false } },
    terms: { version: 'v1', textHash: 'b'.repeat(64), marker: '', title: 'T', intro: [], sections: [] },
    ...over,
  } })!
}

const buyer = (n: number, name: string) => ({ waId: `5190000000${n}`, phone: `+5190000000${n}`, profileName: name })
const base = (n: number, name: string, h: number, over: Record<string, unknown> = {}) => ({
  asesorUid: 'me', responder: 'asistente', buyer: buyer(n, name), lastMessageAt: ago(h), lastBuyerMessageAt: ago(h), lastBuyerWroteAt: ago(h), ...over,
})
const CHATS: Record<string, Record<string, unknown>> = {
  rosa: base(1, 'Rosa Díaz', 0.1),
  patricia: base(2, 'Patricia León', 0.3, { responder: 'asesor', handback: { id: 'h2', kind: 'handoff', pendingSince: ago(0.3), seq: 1 } }),
  martin: base(3, 'Martín Cruz', 0.8, { responder: 'asesor', asesorSeenSeq: 1, handback: { id: 'h3', kind: 'handback', pendingSince: ago(0.8), seq: 2 } }),
  lucia: base(4, 'Lucía Paredes', 2, { responder: 'asesor', lastAsesorEchoAt: ago(1.8) }),
  diego: base(5, 'Diego Ramos', 30),
  nn: base(6, 'Número desconocido', 5, { responder: 'asesor', blocked: { at: ago(4), meta: 'blocked' } }),
}
const MSGS: Record<string, [string, Record<string, unknown>][]> = {
  rosa: [
    ['b1', { author: 'buyer', type: 'text', text: 'Hola, vi la casa en Los Ejidos. ¿Sigue disponible?', at: ago(0.2) }],
    ['a1', { author: 'asistente', type: 'text', text: 'Hola, Rosa. Sí, sigue disponible.', at: ago(0.15), sendState: 'sent' }],
    ['a2', { author: 'asistente', type: 'text', text: 'Una respuesta que no salió', at: ago(0.12), sendState: 'cancelled' }],
  ],
  lucia: [
    ['b1', { author: 'buyer', type: 'text', text: '¿Tiene título de propiedad?', at: ago(2.1) }],
    ['a1', { author: 'asistente', type: 'text', text: 'Sí, está inscrita.', at: ago(2.05), sendState: 'sent' }],
    ['e1', { author: 'asesor_echo', type: 'text', text: 'Lucía, te llamo en 10 minutos.', at: ago(1.8) }],
  ],
  diego: [['b1', { author: 'buyer', type: 'text', text: '¿Me puede mandar la ubicación exacta?', at: ago(30) }]],
}

function mount(path = '/app/asistente/conversaciones') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/asistente/conversaciones/:convId?" element={<ConversacionesPage />} />
        <Route path="/app" element={<p>Mi panel</p>} />
        <Route path="/app/asistente/configurar" element={<p>SET-UP PAGE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const bar = () => screen.getByTestId('conv-bar')
const opened: { url: string | null; closed: boolean; opener?: unknown }[] = []
const okAnswer = (over: Record<string, unknown> = {}) => ({ ok: true, result: 'ok', whatsappUrl: null, windowClosed: false, ...over })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  st.on = true; st.asesor = true; st.wide = true
  for (const f of [...Object.values(svc), setup.readSettings, mine.readUsage]) f.mockReset()
  setup.readSettings.mockResolvedValue({ ok: true, result: 'ok', settings: settings() })
  mine.readUsage.mockResolvedValue(usageOf({ lima: { count: 40 } }, NOW))
  svc.readChats.mockResolvedValue(Object.entries(CHATS))
  svc.readLatestMessages.mockImplementation(async (id: string) => [...(MSGS[id] ?? [])].reverse())
  svc.readChat.mockImplementation(async (id: string) => CHATS[id] ?? null)
  svc.readMessages.mockImplementation(async (id: string) => MSGS[id] ?? [])
  svc.readLeftNotices.mockImplementation(async (id: string) => (id === 'diego'
    ? [['wa1', { at: ago(1), parts: { a: { text: 'Hola, Diego. Está en la calle Los Cocos 245.', turnSeq: 1, pos: 0 } } }]]
    : []))
  for (const f of [svc.handback, svc.setBlocked, svc.reportReply, svc.replyWindow]) f.mockResolvedValue(okAnswer())
  svc.readAiDraft.mockResolvedValue({ ok: true, draft: null })
  opened.length = 0
  vi.spyOn(window, 'open').mockImplementation(((url?: string | URL) => {
    const w = { url: url ? String(url) : null, closed: false, opener: {}, location: { href: '' }, close() { this.closed = true } }
    Object.defineProperty(w.location, 'href', { set(v: string) { w.url = v } })
    opened.push(w)
    return w as unknown as Window
  }) as typeof window.open)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('who sees it', () => {
  it('the switch off or not an asesor: back to Mi panel', async () => {
    st.asesor = false
    mount()
    expect(await screen.findByText('Mi panel')).toBeTruthy()
  })
  it('she is not his: back to Mi panel', async () => {
    setup.readSettings.mockResolvedValue({ ok: false, code: 'plan', message: 'x' })
    mount()
    expect(await screen.findByText('Mi panel')).toBeTruthy()
  })
  it('not set up: «Primero activa tu asistente»', async () => {
    setup.readSettings.mockResolvedValue({ ok: true, result: 'ok', settings: settings({ state: 'not_set_up', setupCompleted: false }) })
    mount()
    expect(await screen.findByText('Primero activa tu asistente')).toBeTruthy()
    expect(svc.readChats).not.toHaveBeenCalled()
  })
})

describe('the list', () => {
  it('his own chats, newest first, with who answers; no teammate switch', async () => {
    mount()
    const list = await screen.findByRole('list', { name: 'Tus conversaciones' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((r) => within(r).getByTestId('conv-name').textContent)).toEqual(
      ['Rosa Díaz', 'Patricia León', 'Martín Cruz', 'Lucía Paredes', 'Número desconocido', 'Diego Ramos'])
    expect(svc.readChats).toHaveBeenCalledWith('me')
    expect(within(rows[0]!).getByText('Atiende tu asistente')).toBeTruthy()
    expect(within(rows[1]!).getByText('Quiere hablar contigo')).toBeTruthy()
    expect(within(rows[2]!).getByText('Te escribió de nuevo')).toBeTruthy()
    expect(within(rows[3]!).getByText('Respondes tú')).toBeTruthy()
    expect(within(rows[4]!).getByText('Número bloqueado')).toBeTruthy()
    expect(within(rows[5]!).getByText('Respondes tú')).toBeTruthy()
    // The line the buyer last read, never her unsent replies.
    await waitFor(() => expect(within(rows[0]!).getByText('Hola, Rosa. Sí, sigue disponible.')).toBeTruthy())
    expect(screen.queryByText(/equipo|compañer/i)).toBeNull()
  })
  it('her drafts week: «Te prepara la respuesta»', async () => {
    setup.readSettings.mockResolvedValue({ ok: true, result: 'ok', settings: settings({ state: 'drafts_only', draftsOnlyUntil: '2026-12-20T05:00:00Z' }) })
    mount()
    const list = await screen.findByRole('list', { name: 'Tus conversaciones' })
    expect(within(within(list).getAllByRole('listitem')[0]!).getByText('Te prepara la respuesta')).toBeTruthy()
  })
  it('filters Te necesitan and Respondes tú, and an empty filter says what will appear', async () => {
    mount()
    await screen.findByRole('list', { name: 'Tus conversaciones' })
    fireEvent.click(screen.getByRole('button', { name: 'Te necesitan 2' }))
    let list = screen.getByRole('list', { name: 'Tus conversaciones' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Respondes tú 2' }))
    list = screen.getByRole('list', { name: 'Tus conversaciones' })
    expect(within(list).getAllByTestId('conv-name').map((n) => n.textContent)).toEqual(['Lucía Paredes', 'Diego Ramos'])
  })
  it('an empty filter: «Nadie te necesita ahora» and Ver todas', async () => {
    svc.readChats.mockResolvedValue([['rosa', CHATS.rosa]])
    mount('/app/asistente/conversaciones?f=needs')
    expect(await screen.findByText('Nadie te necesita ahora')).toBeTruthy()
    expect(screen.getByText('Cuando alguien quiera hablar contigo, aparece aquí.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver todas' }))
    expect(await screen.findByTestId('conv-name')).toBeTruthy()
  })
  it('no chat ever: «Nadie te escribió todavía»', async () => {
    svc.readChats.mockResolvedValue([])
    mount()
    expect(await screen.findByText('Nadie te escribió todavía')).toBeTruthy()
  })
  it('a failed read says so and retries', async () => {
    svc.readChats.mockRejectedValueOnce(new Error('offline'))
    mount()
    expect(await screen.findByText('No pudimos cargar tus conversaciones.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('list', { name: 'Tus conversaciones' })).toBeTruthy()
  })
})

describe("one chat: Oqupa's copy, read only", () => {
  it('there is no place to type a reply, anywhere', async () => {
    for (const id of Object.keys(CHATS)) {
      const { unmount } = mount(`/app/asistente/conversaciones/${id}`)
      await screen.findByTestId('conv-bar')
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(document.querySelector('textarea, input[type="text"], [contenteditable="true"]')).toBeNull()
      expect(screen.queryByText(/Responder yo/i)).toBeNull()
      unmount()
    }
  })
  it('the header, the bubbles and her unsent reply never shown', async () => {
    mount('/app/asistente/conversaciones/rosa')
    const head = await screen.findByTestId('conv-head')
    expect(within(head).getByText('Rosa Díaz')).toBeTruthy()
    expect(within(head).getByText('+51 900 *** 001 · hoy 9:54')).toBeTruthy()
    expect(screen.getByText('Hola, vi la casa en Los Ejidos. ¿Sigue disponible?')).toBeTruthy()
    expect(screen.getAllByText('Tu asistente').length).toBeGreaterThan(0)
    expect(screen.queryByText('Una respuesta que no salió')).toBeNull()
  })
  it('the list on a wide screen opens the newest chat beside it', async () => {
    mount()
    expect(within(await screen.findByTestId('conv-head')).getByText('Rosa Díaz')).toBeTruthy()
  })
  it('on a phone the list and the chat are two screens', async () => {
    st.wide = false
    mount()
    await screen.findByRole('list', { name: 'Tus conversaciones' })
    expect(screen.queryByTestId('conv-bar')).toBeNull()
    fireEvent.click(screen.getByText('Lucía Paredes'))
    expect(await screen.findByTestId('conv-bar')).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Tus conversaciones' })).toBeNull()
    expect(screen.getByRole('link', { name: /Conversaciones/ })).toBeTruthy()
  })
  it('hers: «Atiende tu asistente», Abrir en WhatsApp opens his WhatsApp at that chat', async () => {
    mount('/app/asistente/conversaciones/rosa')
    await screen.findByTestId('conv-bar')
    expect(within(bar()).getByText('Atiende tu asistente')).toBeTruthy()
    expect(within(bar()).getByText('Si escribes tú en WhatsApp, ella se calla aquí')).toBeTruthy()
    const link = within(bar()).getByRole('link', { name: /Abrir en WhatsApp/i })
    expect(link.getAttribute('href')).toBe('https://wa.me/51900000001')
    expect(link.getAttribute('target')).toBe('_blank')
  })
  it('a buyer asks for him: «Quiere hablar contigo» with Abrir en WhatsApp', async () => {
    mount('/app/asistente/conversaciones/patricia')
    await screen.findByTestId('conv-bar')
    expect(within(bar()).getByText('Quiere hablar contigo')).toBeTruthy()
    expect(within(bar()).getByText('Escríbele tú desde tu WhatsApp')).toBeTruthy()
    expect(within(bar()).getByRole('link', { name: /Abrir en WhatsApp/i }).getAttribute('href')).toBe('https://wa.me/51900000002')
  })
  it('«Respondes tú» after he wrote from his WhatsApp: the pill, and SÍ, QUE SIGA with 5 seconds of Deshacer', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(NOW)
    mount('/app/asistente/conversaciones/lucia')
    await vi.waitFor(() => expect(screen.getByTestId('conv-bar')).toBeTruthy())
    expect(screen.getByText('Escribiste tú · tu asistente se calla')).toBeTruthy()
    expect(screen.getByText('Desde tu WhatsApp')).toBeTruthy()
    expect(within(bar()).getByText('Respondes tú')).toBeTruthy()
    expect(within(bar()).getByText('Tu asistente no responde aquí')).toBeTruthy()
    fireEvent.click(within(bar()).getByRole('button', { name: /Sí, que siga/i }))
    expect(within(bar()).getByText('Sigue tu asistente')).toBeTruthy()
    // Deshacer: nothing is sent.
    fireEvent.click(within(bar()).getByRole('button', { name: 'Deshacer' }))
    await act(async () => { vi.advanceTimersByTime(6000) })
    expect(svc.handback).not.toHaveBeenCalled()
    // Again, and let the 5 seconds pass.
    fireEvent.click(within(bar()).getByRole('button', { name: /Sí, que siga/i }))
    await act(async () => { vi.advanceTimersByTime(4900) })
    expect(svc.handback).not.toHaveBeenCalled()
    await act(async () => { vi.advanceTimersByTime(200) })
    expect(svc.handback).toHaveBeenCalledWith('me', 'lucia', true, null)
  })
  it('leaving during the 5 seconds keeps his yes', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(NOW)
    const { unmount } = mount('/app/asistente/conversaciones/lucia')
    await vi.waitFor(() => expect(screen.getByTestId('conv-bar')).toBeTruthy())
    fireEvent.click(within(bar()).getByRole('button', { name: /Sí, que siga/i }))
    unmount()
    expect(svc.handback).toHaveBeenCalledWith('me', 'lucia', true, null)
  })
  it('«Te escribió de nuevo»: RESPONDO YO answers that notice and opens his WhatsApp', async () => {
    svc.handback.mockResolvedValue(okAnswer({ whatsappUrl: 'https://wa.me/51900000003' }))
    mount('/app/asistente/conversaciones/martin')
    await screen.findByTestId('conv-bar')
    expect(within(bar()).getByText('¿Quieres que tu asistente siga?')).toBeTruthy()
    expect(within(bar()).getByRole('button', { name: /Sí, que siga/i })).toBeTruthy()
    fireEvent.click(within(bar()).getByRole('button', { name: /Respondo yo/i }))
    // The window opens inside his click (pop-up blockers), then goes to the chat.
    expect(opened).toHaveLength(1)
    await waitFor(() => expect(svc.handback).toHaveBeenCalledWith('me', 'martin', false, 'h3'))
    await waitFor(() => expect(opened[0]!.url).toBe('https://wa.me/51900000003'))
  })
  it('past 24 hours: her words «Sin enviar» and only ENVIAR POR WHATSAPP', async () => {
    svc.replyWindow.mockResolvedValue(okAnswer({ whatsappUrl: 'https://wa.me/51900000005?text=Hola' }))
    mount('/app/asistente/conversaciones/diego')
    await screen.findByTestId('conv-bar')
    expect(screen.getByText('Sin enviar')).toBeTruthy()
    expect(screen.getByText('Hola, Diego. Está en la calle Los Cocos 245.')).toBeTruthy()
    expect(within(bar()).getByText('Pasaron 24 horas')).toBeTruthy()
    const buttons = within(bar()).getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual(['Enviar por WhatsApp'])
    expect(within(bar()).queryByRole('link')).toBeNull()
    fireEvent.click(buttons[0]!)
    expect(opened).toHaveLength(1)
    await waitFor(() => expect(svc.replyWindow).toHaveBeenCalledWith('me', 'diego', 'wa1'))
    await waitFor(() => expect(opened[0]!.url).toBe('https://wa.me/51900000005?text=Hola'))
  })
  it('past 24 hours with nothing left: «Escríbele tú desde tu WhatsApp»', async () => {
    svc.readLeftNotices.mockResolvedValue([])
    mount('/app/asistente/conversaciones/diego')
    await screen.findByTestId('conv-bar')
    expect(within(bar()).getByText('Tu asistente ya no puede escribirle. Escríbele tú desde tu WhatsApp.')).toBeTruthy()
    expect(within(bar()).getByRole('link', { name: /Abrir en WhatsApp/i })).toBeTruthy()
  })
  it('she is paused: every chat of hers is his', async () => {
    setup.readSettings.mockResolvedValue({ ok: true, result: 'ok', settings: settings({ state: 'paused' }) })
    mount('/app/asistente/conversaciones/rosa')
    await screen.findByTestId('conv-bar')
    expect(within(bar()).getByText('Tu asistente está en pausa')).toBeTruthy()
  })
  it('blocked: «Número bloqueado · Tu asistente no le responde»', async () => {
    mount('/app/asistente/conversaciones/nn')
    await screen.findByTestId('conv-bar')
    expect(within(bar()).getByText('Tu asistente no le responde')).toBeTruthy()
  })
})

describe('hostile review r1', () => {
  it('her state unreadable: the list still shows, read as answering (the app\'s Hoy)', async () => {
    setup.readSettings.mockResolvedValue({ ok: false, code: 'error', message: 'x' })
    mount()
    const list = await screen.findByRole('list', { name: 'Tus conversaciones' })
    expect(within(within(list).getAllByRole('listitem')[0]!).getByText('Atiende tu asistente')).toBeTruthy()
  })
  it('SÍ, QUE SIGA on «Te escribió de nuevo» answers that very notice', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(NOW)
    mount('/app/asistente/conversaciones/martin')
    await vi.waitFor(() => expect(screen.getByTestId('conv-bar')).toBeTruthy())
    fireEvent.click(within(bar()).getByRole('button', { name: /Sí, que siga/i }))
    await act(async () => { vi.advanceTimersByTime(5100) })
    expect(svc.handback).toHaveBeenCalledWith('me', 'martin', true, 'h3')
  })
  it('a yes that fails after the 5 seconds says so', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(NOW)
    svc.handback.mockResolvedValue({ ok: false, code: 'error', message: 'No se pudo. Inténtalo de nuevo.' })
    mount('/app/asistente/conversaciones/lucia')
    await vi.waitFor(() => expect(screen.getByTestId('conv-bar')).toBeTruthy())
    fireEvent.click(within(bar()).getByRole('button', { name: /Sí, que siga/i }))
    await act(async () => { vi.advanceTimersByTime(5100) })
    await vi.waitFor(() => expect(screen.getByText('No se pudo. Inténtalo de nuevo.')).toBeTruthy())
  })
  it('RESPONDO YO when the notice was already answered: «Ese aviso ya se respondió», the tab closed', async () => {
    svc.handback.mockResolvedValue(okAnswer({ result: 'stale' }))
    mount('/app/asistente/conversaciones/martin')
    await screen.findByTestId('conv-bar')
    fireEvent.click(within(bar()).getByRole('button', { name: /Respondo yo/i }))
    expect(await screen.findByText('Ese aviso ya se respondió. Esto es lo de ahora.')).toBeTruthy()
    expect(opened[0]!.closed).toBe(true)
  })
  it('a tab the browser would not open: says so', async () => {
    vi.mocked(window.open).mockReturnValue(null)
    mount('/app/asistente/conversaciones/diego')
    await screen.findByTestId('conv-bar')
    fireEvent.click(within(bar()).getByRole('button', { name: /Enviar por WhatsApp/i }))
    expect(await screen.findByText('No se pudo. Inténtalo de nuevo.')).toBeTruthy()
  })
  it('closing the tab during the 5 seconds asks first', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(NOW)
    mount('/app/asistente/conversaciones/lucia')
    await vi.waitFor(() => expect(screen.getByTestId('conv-bar')).toBeTruthy())
    const before = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(before)
    expect(before.defaultPrevented).toBe(false)
    fireEvent.click(within(bar()).getByRole('button', { name: /Sí, que siga/i }))
    const during = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(during)
    expect(during.defaultPrevented).toBe(true)
  })
  it('the report button of a reply names that reply', async () => {
    mount('/app/asistente/conversaciones/lucia')
    await screen.findByTestId('conv-bar')
    const b = screen.getByRole('button', { name: 'Reportar esta respuesta' })
    expect(document.getElementById(b.getAttribute('aria-describedby')!)!.textContent).toContain('Sí, está inscrita.')
  })
  it('⋯ Abrir en WhatsApp opens his WhatsApp at the chat, without a false «No se pudo»', async () => {
    mount('/app/asistente/conversaciones/rosa')
    await screen.findByTestId('conv-bar')
    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }))
    fireEvent.click(within(screen.getByRole('menu')).getByText('Abrir en WhatsApp'))
    expect(window.open).toHaveBeenCalledWith('https://wa.me/51900000001', '_blank')
    expect(opened[0]!.opener).toBeNull()
    expect(screen.queryByText('No se pudo. Inténtalo de nuevo.')).toBeNull()
  })
  it('clicking the filter already chosen changes nothing', async () => {
    mount('/app/asistente/conversaciones/lucia')
    await screen.findByTestId('conv-bar')
    fireEvent.click(screen.getByRole('button', { name: 'Todas' }))
    expect(within(screen.getByTestId('conv-head')).getByText('Lucía Paredes')).toBeTruthy()
  })
})

describe('⋯, blocking and reporting', () => {
  it('Bloquear número, then Deshacer', async () => {
    mount('/app/asistente/conversaciones/rosa')
    await screen.findByTestId('conv-bar')
    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }))
    const menu = screen.getByRole('menu')
    expect(within(menu).getByText('Si le escribes, tu asistente se calla aquí')).toBeTruthy()
    fireEvent.click(within(menu).getByText('Bloquear número'))
    await waitFor(() => expect(svc.setBlocked).toHaveBeenCalledWith('me', 'rosa', true))
    const toast = await screen.findByTestId('toast')
    expect(within(toast).getByText('Número bloqueado')).toBeTruthy()
    fireEvent.click(within(toast).getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(svc.setBlocked).toHaveBeenCalledWith('me', 'rosa', false))
  })
  it('a blocked number offers Desbloquear', async () => {
    mount('/app/asistente/conversaciones/nn')
    await screen.findByTestId('conv-bar')
    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }))
    expect(within(screen.getByRole('menu')).getByText('Desbloquear número')).toBeTruthy()
    expect(within(screen.getByRole('menu')).queryByText('Bloquear número')).toBeNull()
  })
  it('a failed block says so', async () => {
    svc.setBlocked.mockResolvedValue({ ok: false, code: 'error', message: 'No se pudo. Inténtalo de nuevo.' })
    mount('/app/asistente/conversaciones/rosa')
    await screen.findByTestId('conv-bar')
    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }))
    fireEvent.click(within(screen.getByRole('menu')).getByText('Bloquear número'))
    expect(await screen.findByText('No se pudo. Inténtalo de nuevo.')).toBeTruthy()
  })
  it('Reportar esta respuesta: on her replies only, with three reasons', async () => {
    mount('/app/asistente/conversaciones/lucia')
    await screen.findByTestId('conv-bar')
    const reports = screen.getAllByRole('button', { name: 'Reportar esta respuesta' })
    expect(reports).toHaveLength(1)
    fireEvent.click(reports[0]!)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('¿Qué pasa con esta respuesta?')).toBeTruthy()
    expect(within(dialog).getByText('Lo revisa el equipo de Oqupa. La otra persona no se entera.')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ofensiva o inapropiada' }))
    await waitFor(() => expect(svc.reportReply).toHaveBeenCalledWith('me', 'lucia', 'a1', 'offensive'))
    expect(await screen.findByText('Gracias. El equipo de Oqupa la revisará.')).toBeTruthy()
  })
})

// IA-36 — the draft his own AI left (board w-ch-ai-draft): never sent by Oqupa (DEC-5).
describe('IA-36: the AI draft', () => {
  const POINTER = { id: 'd1', provider: 'chatgpt', at: ago(0.1) }
  const DRAFT = { id: 'd1', text: 'Te confirmo hoy si aplica el crédito Mivivienda.', provider: 'chatgpt', mode: 'preparar' }
  beforeEach(() => {
    CHATS.gustavo = base(7, 'Gustavo Mejía', 0.1, { aiDraft: POINTER })
    MSGS.gustavo = [['b1', { author: 'buyer', type: 'text', text: '¿Aceptan Mivivienda?', at: ago(0.2) }]]
    svc.readAiDraft.mockResolvedValue({ ok: true, draft: DRAFT })
    svc.readChats.mockResolvedValue(Object.entries(CHATS))
  })
  afterEach(() => { delete CHATS.gustavo; delete MSGS.gustavo })
  const path = '/app/asistente/conversaciones/gustavo'

  it('shows the draft card and the permission card, and the who-answers bar gives way', async () => {
    mount(path)
    expect(await screen.findByText('ChatGPT preparó un borrador')).toBeTruthy()
    expect(svc.readAiDraft).toHaveBeenCalledWith('me', 'gustavo')
    expect(screen.getByTestId('ai-draft-text').textContent).toBe(DRAFT.text)
    expect(screen.getByText('Debes revisarlo. ChatGPT no sabe si lo aceptan.')).toBeTruthy()
    expect(screen.getByText('Mensajes y visitas · Preparar')).toBeTruthy()
    expect(screen.getByText('Permiso que le diste a ChatGPT')).toBeTruthy()
    expect(screen.getByText('Responder solo')).toBeTruthy()
    expect(screen.getByText('No disponible. En tus chats responden solo tú o tu asistente')).toBeTruthy()
    expect(screen.queryByTestId('conv-bar')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('no draft, no card; a chat without the pointer is never asked', async () => {
    mount('/app/asistente/conversaciones/rosa')
    await screen.findByTestId('conv-bar')
    expect(screen.queryByTestId('ai-draft')).toBeNull()
    expect(svc.readAiDraft).not.toHaveBeenCalled()
  })

  it('a failed read leaves the page as it was', async () => {
    svc.readAiDraft.mockResolvedValue({ ok: false })
    mount(path)
    await screen.findByTestId('conv-bar')
    expect(screen.queryByTestId('ai-draft')).toBeNull()
  })

  it('USAR BORRADOR opens his own WhatsApp with the text, and calls only the use command', async () => {
    svc.claimAiDraft.mockResolvedValue({ ok: true, stale: false, text: DRAFT.text, whatsappUrl: 'https://wa.me/51900000007?text=Te%20confirmo' })
    mount(path)
    fireEvent.click(await screen.findByRole('button', { name: 'Usar borrador' }))
    await waitFor(() => expect(opened.some((w) => w.url === 'https://wa.me/51900000007?text=Te%20confirmo')).toBe(true))
    expect(svc.claimAiDraft).toHaveBeenCalledWith('me', 'gustavo', 'd1')
    expect(svc.replyWindow).not.toHaveBeenCalled()
    expect(svc.handback).not.toHaveBeenCalled()
  })

  it('USAR on a draft already closed says «Ese borrador ya no está.»', async () => {
    svc.claimAiDraft.mockResolvedValue({ ok: true, stale: true })
    mount(path)
    fireEvent.click(await screen.findByRole('button', { name: 'Usar borrador' }))
    expect(await screen.findByText('Ese borrador ya no está.')).toBeTruthy()
    expect(opened.every((w) => w.closed)).toBe(true)
  })

  it('USAR that fails says one plain line', async () => {
    svc.claimAiDraft.mockResolvedValue({ ok: false })
    mount(path)
    fireEvent.click(await screen.findByRole('button', { name: 'Usar borrador' }))
    expect(await screen.findByText('No se pudo. Inténtalo de nuevo.')).toBeTruthy()
  })

  it('DESCARTAR discards, says so, and reads the chat again', async () => {
    svc.discardAiDraft.mockResolvedValue({ ok: true })
    mount(path)
    const reads = () => svc.readChat.mock.calls.filter((c) => c[0] === 'gustavo').length
    fireEvent.click(await screen.findByRole('button', { name: 'Descartar' }))
    expect(await screen.findByText('Borrador descartado')).toBeTruthy()
    expect(svc.discardAiDraft).toHaveBeenCalledWith('me', 'gustavo', 'd1')
    await waitFor(() => expect(reads()).toBeGreaterThan(1))
  })

  it('the list shows «Borrador de ChatGPT» in place of who answers', async () => {
    mount()
    const chip = await screen.findByTestId('ai-draft-chip')
    expect(chip.textContent).toBe('Borrador de ChatGPT')
  })
})
