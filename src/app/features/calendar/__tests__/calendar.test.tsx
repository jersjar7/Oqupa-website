// @vitest-environment jsdom
// LEAD-05 — Google Calendar on the website (platform spec 04 §3.7): the
// service's envelopes and answers, the /app/calendario return page (sends
// Google's answer once, wipes it from the address), and Mi perfil's card in
// its four states — and no card at all when the server says it does not apply.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: vi.fn(() => call),
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'u1' } }) }))

import {
  getCalendarStatus, readCalendarStatus, startCalendarConnect, completeCalendarConnect, disconnectCalendar, GENERIC_ERROR,
} from '../calendarService'
import CalendarReturnPage from '../CalendarReturnPage'
import { rememberCalendarReturn, takeCalendarReturnTo } from '../calendarReturnTo'
import GoogleCalendarCard, { CALENDAR_NAME_LINE } from '../GoogleCalendarCard'

const answer = (data: object) => call.mockResolvedValueOnce({ data })
/** The envelope of the n-th call. */
const sent = (n: number) => call.mock.calls[n]![0]
const status = (s: object) => answer({ status: 'ok', email: null, missing: null, canConnect: true, ...s })

// jsdom has no <dialog>.showModal / close.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

beforeEach(() => {
  call.mockReset()
})

describe('calendarService', () => {
  it('sends the gateway envelope for the person himself, with a fresh key', async () => {
    status({ state: 'not_connected' })
    await getCalendarStatus('u1')
    expect(call).toHaveBeenCalledWith(expect.objectContaining({
      command: 'calendar.status', accountKey: 'u1', target: { kind: 'user', id: 'u1' }, args: {}, client: { app: 'web' },
    }))
    expect(typeof sent(0).idempotencyKey).toBe('string')
  })

  it('ASI-11: readCalendarStatus tells the server\'s refusal from a failure to reach it', async () => {
    answer({ status: 'refused', refusal: { code: 'not_available' } })
    expect(await readCalendarStatus('u1')).toMatchObject({ ok: false, code: 'not_available' })
    call.mockRejectedValueOnce(new Error('network'))
    expect(await readCalendarStatus('u1')).toMatchObject({ ok: false, code: 'error' })
    status({ state: 'missing_permission', missing: 'events' })
    expect(await readCalendarStatus('u1')).toEqual({ ok: true, status: { state: 'missing_permission', email: null, missing: 'events', canConnect: true } })
  })

  it('status: null when refused or failing, so the card stays hidden', async () => {
    answer({ status: 'refused', refusal: { code: 'not_available' } })
    expect(await getCalendarStatus('u1')).toBeNull()
    call.mockRejectedValueOnce(new Error('network'))
    expect(await getCalendarStatus('u1')).toBeNull()
    answer({ status: 'ok', state: 'weird' })
    expect(await getCalendarStatus('u1')).toBeNull()
  })

  it('connect: only ever Google\'s own consent address', async () => {
    answer({ status: 'ok', url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' })
    expect(await startCalendarConnect('u1')).toEqual({ ok: true, url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' })
    answer({ status: 'ok', url: 'https://evil.example/' })
    expect(await startCalendarConnect('u1')).toEqual({ ok: false, code: 'error', message: GENERIC_ERROR })
  })

  it('complete sends state with code, or state with error; the server\'s Spanish refusal is shown', async () => {
    answer({ status: 'applied', result: 'conectado' })
    expect(await completeCalendarConnect('u1', { state: 's', code: 'c' })).toEqual({ ok: true, result: 'conectado' })
    expect(sent(0)).toMatchObject({ command: 'calendar.complete', args: { state: 's', code: 'c' } })
    answer({ status: 'refused', refusal: { code: 'invalid', message: 'Este intento ya se usó o venció.' } })
    expect(await completeCalendarConnect('u1', { state: 's', error: 'access_denied' }))
      .toEqual({ ok: false, code: 'invalid', message: 'Este intento ya se usó o venció.' })
    expect(sent(1).args).toEqual({ state: 's', error: 'access_denied' })
  })

  it('disconnect', async () => {
    answer({ status: 'applied', changed: true })
    expect(await disconnectCalendar('u1')).toEqual({ ok: true })
    expect(sent(0).command).toBe('calendar.disconnect')
  })
})

function ShowState() {
  const loc = useLocation()
  return <p data-testid="where">{`${loc.pathname}${loc.hash}|${JSON.stringify(loc.state)}`}</p>
}

describe('/app/calendario', () => {
  const renderAt = (url: string) => render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/app/calendario" element={<CalendarReturnPage />} />
        <Route path="/app/profile" element={<ShowState />} />
        <Route path="/app/asistente/configurar" element={<ShowState />} />
        <Route path="/app/asistente" element={<ShowState />} />
      </Routes>
    </MemoryRouter>,
  )

  it('ASI-11: begun in la asistente\'s set-up, Google\'s answer opens the set-up again, once', async () => {
    rememberCalendarReturn('/app/asistente/configurar')
    answer({ status: 'applied', result: 'falta-permiso' })
    renderAt('/app/calendario?state=st9&code=abc')
    await waitFor(() => expect(screen.getByTestId('where').textContent)
      .toBe('/app/asistente/configurar|{"calendar":{"kind":"falta-permiso"}}'))
    // Read once: the next return goes to Mi perfil again.
    expect(takeCalendarReturnTo()).toBe('/app/profile#calendario')
  })

  it('ASI-12: «Conectar de nuevo» on Mi asistente comes back to Mi asistente', async () => {
    rememberCalendarReturn('/app/asistente')
    answer({ status: 'applied', result: 'conectado' })
    renderAt('/app/calendario?state=st12&code=abc')
    await waitFor(() => expect(screen.getByTestId('where').textContent)
      .toBe('/app/asistente|{"calendar":{"kind":"conectado"}}'))
  })

  it('ASI-11: only a known place is ever remembered', () => {
    rememberCalendarReturn('https://evil.example/')
    expect(takeCalendarReturnTo()).toBe('/app/profile#calendario')
    window.sessionStorage.setItem('oqupa.calendarReturnTo', '//evil.example')
    expect(takeCalendarReturnTo()).toBe('/app/profile#calendario')
  })

  it('sends Google\'s answer once and opens Mi perfil with the result', async () => {
    answer({ status: 'applied', result: 'conectado' })
    renderAt('/app/calendario?state=st1&code=abc')
    await waitFor(() => expect(screen.getByTestId('where').textContent)
      .toBe('/app/profile#calendario|{"calendar":{"kind":"conectado"}}'))
    expect(call).toHaveBeenCalledTimes(1)
    expect(sent(0).args).toEqual({ state: 'st1', code: 'abc' })
    // The code is wiped from the address at once.
    expect(window.location.search).not.toContain('abc')
  })

  it('a refusal comes back as its message', async () => {
    answer({ status: 'refused', refusal: { code: 'invalid', message: 'Esa cuenta de Google ya está conectada a otra cuenta de Oqupa.' } })
    renderAt('/app/calendario?state=st2&code=abc')
    await waitFor(() => expect(screen.getByTestId('where').textContent).toContain('ya está conectada a otra cuenta'))
  })

  it('a malformed or repeated answer is not sent', async () => {
    renderAt('/app/calendario?state=st3')
    await waitFor(() => expect(screen.getByTestId('where').textContent).toContain('"kind":"error"'))
    expect(call).not.toHaveBeenCalled()
  })
})

describe('Mi perfil: the Google Calendar card', () => {
  const renderCard = (state: object | null = null) => render(
    <MemoryRouter initialEntries={[{ pathname: '/app/profile', hash: '#calendario', state }]}>
      <GoogleCalendarCard uid="u1" />
    </MemoryRouter>,
  )

  it('no card when the server says it does not apply', async () => {
    answer({ status: 'refused', refusal: { code: 'not_available' } })
    const { container } = renderCard()
    await waitFor(() => expect(call).toHaveBeenCalled())
    expect(container.textContent).toBe('')
  })

  // Wrapped onto two lines at 390 and 1280 px (staging proof, 2026-12-12).
  // The brand button size (15 px, as every Button), with less side padding,
  // fits the label on one line from a 375 px phone up.
  it('the Google button uses the brand button size and room for one line', async () => {
    status({ state: 'not_connected' })
    renderCard()
    const btn = await screen.findByRole('button', { name: /Continuar con Google/i })
    const cls = btn.className.split(/\s+/)
    expect(cls).toContain('text-button')
    expect(cls).not.toContain('text-base')
    expect(cls).toContain('px-4')
    expect(cls).toContain('gap-2')
    expect(cls).toContain('h-[52px]')
    // Content-width from desktop up, so it does not outweigh GUARDAR CAMBIOS (design review).
    expect(cls).toContain('lg:inline-flex')
    expect(cls).toContain('lg:w-auto')
  })

  it('not connected: CONTINUAR CON GOOGLE sends the browser to Google', async () => {
    status({ state: 'not_connected' })
    const assign = vi.fn()
    Object.defineProperty(window, 'location', { value: { ...window.location, assign }, writable: true })
    renderCard()
    const btn = await screen.findByRole('button', { name: /Continuar con Google/i })
    expect(screen.getByText('En Google, marca las dos casillas.')).toBeTruthy()
    answer({ status: 'ok', url: 'https://accounts.google.com/o/oauth2/v2/auth?s=1' })
    fireEvent.click(btn)
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?s=1'))
  })

  it('connected: the address, the calendar line, and DESCONECTAR after a confirmation', async () => {
    status({ state: 'connected', email: 'jorge@gmail.com' })
    renderCard({ calendar: { kind: 'conectado' } })
    expect(await screen.findByText('jorge@gmail.com')).toBeTruthy()
    expect(screen.getByText(CALENDAR_NAME_LINE)).toBeTruthy()
    expect(screen.getByText('Google Calendar conectado.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Desconectar' }))
    expect(await screen.findByText(/Borraremos el calendario «Visitas de Oqupa»/)).toBeTruthy()
    answer({ status: 'applied', changed: true })
    status({ state: 'not_connected' })
    const buttons = screen.getAllByRole('button', { name: 'Desconectar' })
    fireEvent.click(buttons[buttons.length - 1]!)
    await waitFor(() => expect(call.mock.calls.some((c) => c[0].command === 'calendar.disconnect')).toBe(true))
    expect(await screen.findByRole('button', { name: /Continuar con Google/i })).toBeTruthy()
  })

  it('Falta un permiso: VOLVER A GOOGLE', async () => {
    status({ state: 'missing_permission', missing: 'events' })
    renderCard()
    expect(await screen.findByText('Falta un permiso')).toBeTruthy()
    expect(screen.getByText('Marca las dos casillas en Google.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Volver a Google/i })).toBeTruthy()
  })

  it('Sin acceso: CONECTAR DE NUEVO', async () => {
    status({ state: 'needs_reconnect', email: 'jorge@gmail.com' })
    renderCard()
    expect(await screen.findByText('Sin acceso')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Conectar de nuevo/i })).toBeTruthy()
    // Nothing can be deleted at Google without access: the dialog says so.
    fireEvent.click(screen.getByRole('button', { name: 'Desconectar' }))
    // W-C94, word for word.
    expect(await screen.findByText('Oqupa ya no tiene acceso a tu Google Calendar. El calendario «Visitas de Oqupa» se queda en tu Google: puedes borrarlo allí. Tus visitas siguen en Oqupa.')).toBeTruthy()
    expect(screen.queryByText(/Borraremos/)).toBeNull()
  })

  it('an error after Google is shown on the card', async () => {
    status({ state: 'not_connected' })
    renderCard({ calendar: { kind: 'error', message: 'Por ahora no podemos conectar más calendarios. Inténtalo más adelante.' } })
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})

describe('start-up strips Google\'s code from the address', () => {
  it('keeps it in memory, once, and leaves /app/calendario bare', async () => {
    const { stripCalendarReturn, takeCalendarReturn } = await import('@/lib/privatePaths')
    const replaced: string[] = []
    stripCalendarReturn({
      location: { pathname: '/app/calendario', search: '?state=s9&code=c9' } as Location,
      history: { state: null, replaceState: (_s: unknown, _t: string, url?: string | URL | null) => { replaced.push(String(url)) } } as unknown as History,
    })
    expect(replaced).toEqual(['/app/calendario'])
    expect(takeCalendarReturn()).toEqual({ state: 's9', code: 'c9' })
    expect(takeCalendarReturn()).toBeNull()
  })

  it('touches no other page', async () => {
    const { stripCalendarReturn, takeCalendarReturn } = await import('@/lib/privatePaths')
    const replaced: string[] = []
    stripCalendarReturn({
      location: { pathname: '/app/profile', search: '?state=s&code=c' } as Location,
      history: { state: null, replaceState: () => { replaced.push('x') } } as unknown as History,
    })
    expect(replaced).toEqual([])
    expect(takeCalendarReturn()).toBeNull()
  })
})
