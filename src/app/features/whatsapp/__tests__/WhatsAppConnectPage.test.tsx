// @vitest-environment jsdom
// WA-01 — "Conecta tu WhatsApp Business": offered only when the server says
// so, opens Meta's Embedded Signup inside the click with the server's
// launch settings, and shows exactly one of our results: connected, pending,
// cancelled, the "WhatsApp normal" screen, the other errors. Never Meta's text.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: vi.fn(() => call),
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))

import WhatsAppConnectPage, { COPY, RESULT_COPY } from '../WhatsAppConnectPage'
import { _resetSdkForTests } from '../whatsappService'

const LAUNCH = {
  appId: '2113510076068408',
  configId: '2326579091529931',
  sdkVersion: 'v25.0',
  extras: { version: 'v5', featureType: 'whatsapp_business_app_onboarding', sessionInfoVersion: '3', setup: {} },
}
const statusOf = (over: Record<string, unknown> = {}) =>
  ({ data: { available: true, state: 'not_connected', phoneDisplay: null, launch: LAUNCH, ...over } })

type LoginCb = (r: { authResponse?: { code?: string } | null }) => void
let loginImpl: (cb: LoginCb, opts: Record<string, unknown>) => void
const login = vi.fn((cb: LoginCb, opts: Record<string, unknown>) => loginImpl(cb, opts))

/** Meta's SDK script "loads" as soon as the page adds it. */
function sdkLoadsImmediately() {
  const orig = document.head.appendChild.bind(document.head)
  vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
    const out = orig(node)
    if ((node as HTMLScriptElement).src?.includes('connect.facebook.net')) {
      window.FB = { init: vi.fn(), login }
      setTimeout(() => window.fbAsyncInit?.(), 0)
    }
    return out
  })
}

function post(data: unknown) {
  window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data), origin: 'https://www.facebook.com' }))
}

function renderPage() {
  return render(
    <MemoryRouter>
      <WhatsAppConnectPage />
    </MemoryRouter>,
  )
}

async function clickConnect() {
  // The button re-renders when Meta's SDK is ready: click the current one.
  // Concept buttons are aria-disabled (never native-disabled) while busy.
  await waitFor(() => expect(screen.getByRole('button', { name: COPY.connect }).getAttribute('aria-disabled')).toBeNull())
  fireEvent.click(screen.getByRole('button', { name: COPY.connect }))
}

beforeEach(() => {
  call.mockReset()
  login.mockClear()
  vi.restoreAllMocks()
  _resetSdkForTests()
  document.head.innerHTML = ''
  sdkLoadsImmediately()
})

describe('WhatsAppConnectPage', () => {
  it('not offered: says so, no button, Meta\'s SDK never loaded', async () => {
    call.mockResolvedValueOnce(statusOf({ available: false, launch: null }))
    renderPage()
    expect(await screen.findByText(COPY.unavailable)).toBeTruthy()
    expect(screen.queryByRole('button', { name: COPY.connect })).toBeNull()
    expect(document.querySelector('script[src*="connect.facebook.net"]')).toBeNull()
  })

  it('server unreachable: our line and a retry', async () => {
    call.mockRejectedValueOnce(new Error('network'))
    renderPage()
    expect(await screen.findByText(COPY.loadError)).toBeTruthy()
  })

  it('offered: what changes, what to have at hand, one button', async () => {
    call.mockResolvedValueOnce(statusOf())
    renderPage()
    expect(await screen.findByRole('heading', { name: COPY.title })).toBeTruthy()
    for (const line of [...COPY.needs, ...COPY.changes]) expect(screen.getByText(line)).toBeTruthy()
    expect(screen.getAllByRole('button').filter((b) => b.textContent === COPY.connect)).toHaveLength(1)
  })

  it('finish: opens Meta with the server\'s config and coexistence extras, sends the code and ids, shows connected', async () => {
    call.mockResolvedValueOnce(statusOf())
    loginImpl = (cb) => {
      post({ type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', data: { waba_id: '111', phone_number_id: '222' } })
      cb({ authResponse: { code: 'CODE' } })
    }
    call.mockResolvedValueOnce({ data: { result: 'connected', phoneDisplay: '+51 945 123 456' } })
    renderPage()
    await clickConnect()
    expect(login).toHaveBeenCalledWith(expect.any(Function), {
      config_id: LAUNCH.configId, response_type: 'code', override_default_response_type: true, extras: LAUNCH.extras,
    })
    expect(await screen.findByText(RESULT_COPY.connected.title)).toBeTruthy()
    expect(screen.getByText(/\+51 945 123 456/)).toBeTruthy()
    expect(call).toHaveBeenLastCalledWith({ action: 'finish', code: 'CODE', wabaId: '111', phoneNumberId: '222' })
  })

  it('closed without finishing: reports the cancel with Meta\'s step, shows cancelled, retry goes back', async () => {
    call.mockResolvedValueOnce(statusOf())
    loginImpl = (cb) => {
      post({ type: 'WA_EMBEDDED_SIGNUP', event: 'CANCEL', data: { current_step: 'PHONE_NUMBER_SETUP' } })
      cb({ authResponse: null })
    }
    call.mockResolvedValueOnce({ data: { result: 'cancelled' } })
    renderPage()
    await clickConnect()
    expect(await screen.findByText(RESULT_COPY.cancelled.title)).toBeTruthy()
    expect(call).toHaveBeenLastCalledWith({ action: 'report', outcome: 'cancel', step: 'PHONE_NUMBER_SETUP' })
    fireEvent.click(screen.getByRole('button', { name: RESULT_COPY.cancelled.action! }))
    expect(await screen.findByRole('heading', { name: COPY.title })).toBeTruthy()
  })

  it('"WhatsApp normal": the number is on WhatsApp, not WhatsApp Business — the steps to move it, never Meta\'s text', async () => {
    call.mockResolvedValueOnce(statusOf())
    loginImpl = (cb) => {
      post({ type: 'WA_EMBEDDED_SIGNUP', event: 'ERROR', data: { error_code: '3441069', error_message: 'This number is already registered on WhatsApp.' } })
      cb({ authResponse: null })
    }
    call.mockResolvedValueOnce({ data: { result: 'whatsapp_normal' } })
    renderPage()
    await clickConnect()
    expect(await screen.findByText(RESULT_COPY.whatsapp_normal.title)).toBeTruthy()
    for (const step of COPY.normalSteps) expect(screen.getByText(step)).toBeTruthy()
    expect(screen.queryByText(/already registered/)).toBeNull()
    expect(call).toHaveBeenLastCalledWith({ action: 'report', outcome: 'error', errorCode: 3441069 })
  })

  it.each([
    ['pending', { result: 'pending', phoneDisplay: '+51 945 123 456' }],
    ['other_account', { result: 'other_account' }],
    ['not_business_app', { result: 'not_business_app' }],
    ['failed', { result: 'failed' }],
  ] as const)('finish answered %s: that screen', async (key, data) => {
    call.mockResolvedValueOnce(statusOf())
    loginImpl = (cb) => cb({ authResponse: { code: 'CODE' } })
    call.mockResolvedValueOnce({ data })
    renderPage()
    await clickConnect()
    expect(await screen.findByText(RESULT_COPY[key].title, {}, { timeout: 4000 })).toBeTruthy()
  })

  it.each(['app_outdated', 'not_eligible', 'in_use', 'failed'] as const)('error answered %s: that screen', async (key) => {
    call.mockResolvedValueOnce(statusOf())
    loginImpl = (cb) => {
      post({ type: 'WA_EMBEDDED_SIGNUP', event: 'ERROR', data: { error_code: 1 } })
      cb({ authResponse: null })
    }
    call.mockResolvedValueOnce({ data: { result: key } })
    renderPage()
    await clickConnect()
    expect(await screen.findByText(RESULT_COPY[key].title)).toBeTruthy()
  })

  it('already connected: shows the number, no button to connect', async () => {
    call.mockResolvedValueOnce(statusOf({ state: 'connected', phoneDisplay: '+51 945 123 456', available: false, launch: null }))
    renderPage()
    expect(await screen.findByText(RESULT_COPY.connected.title)).toBeTruthy()
    expect(screen.getByText(/\+51 945 123 456/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: COPY.connect })).toBeNull()
  })

  it('pending: "VOLVER A REVISAR" asks the server again', async () => {
    call.mockResolvedValueOnce(statusOf({ state: 'pending', phoneDisplay: '+51 945 123 456' }))
    call.mockResolvedValueOnce(statusOf({ state: 'connected', phoneDisplay: '+51 945 123 456' }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: RESULT_COPY.pending.action! }))
    expect(await screen.findByText(RESULT_COPY.connected.title)).toBeTruthy()
  })

  it('Meta\'s SDK blocked: our line, no popup attempt', async () => {
    vi.restoreAllMocks()
    const orig = document.head.appendChild.bind(document.head)
    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
      const out = orig(node)
      setTimeout(() => node.dispatchEvent(new Event('error')), 0)
      return out
    })
    call.mockResolvedValueOnce(statusOf())
    renderPage()
    expect(await screen.findByText(COPY.sdkBlocked)).toBeTruthy()
    await act(async () => {})
    expect(login).not.toHaveBeenCalled()
  })

  it.each(['not_eligible', 'in_use'] as const)('%s: retrying now cannot work — the one action goes back to Oqupa', async (key) => {
    call.mockResolvedValueOnce(statusOf())
    loginImpl = (cb) => {
      post({ type: 'WA_EMBEDDED_SIGNUP', event: 'ERROR', data: { error_code: 1 } })
      cb({ authResponse: null })
    }
    call.mockResolvedValueOnce({ data: { result: key } })
    render(
      <MemoryRouter initialEntries={['/app/whatsapp']}>
        <Routes>
          <Route path="/app/whatsapp" element={<WhatsAppConnectPage />} />
          <Route path="/app" element={<p>INICIO</p>} />
        </Routes>
      </MemoryRouter>,
    )
    await clickConnect()
    fireEvent.click(await screen.findByRole('button', { name: COPY.home }))
    expect(await screen.findByText('INICIO')).toBeTruthy()
  })

  it('every line has its Spanish accents', () => {
    const all = JSON.stringify({ COPY, RESULT_COPY })
    for (const bad of ['numero', 'telefono', 'aqui', 'difusion', 'version', 'conexion', 'todavia', 'esta conectado']) {
      expect(all).not.toMatch(new RegExp(`\\b${bad}\\b`))
    }
  })
})
