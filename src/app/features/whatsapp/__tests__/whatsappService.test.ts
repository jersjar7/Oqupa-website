// @vitest-environment jsdom
// WA-01 — the website half's plumbing: Meta's session messages are read only
// from facebook.com, Meta's SDK is loaded once, and every server answer or
// failure becomes one of our own results (never Meta's or the server's text).
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: vi.fn(() => call),
}))

import {
  parseSessionMessage, loadStatus, finishConnect, reportAttempt, loadMetaSdk, _resetSdkForTests, disconnectWhatsapp,
} from '../whatsappService'

const msg = (data: unknown, origin = 'https://www.facebook.com') =>
  new MessageEvent('message', { data: typeof data === 'string' ? data : JSON.stringify(data), origin })

beforeEach(() => {
  call.mockReset()
  _resetSdkForTests()
  document.head.innerHTML = ''
})

describe('parseSessionMessage', () => {
  it('reads the coexistence finish with the ids Meta posts', () => {
    expect(parseSessionMessage(msg({
      type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING',
      data: { waba_id: '111', phone_number_id: '222', business_id: '333' },
    }))).toEqual({ kind: 'finish', wabaId: '111', phoneNumberId: '222', businessId: '333' })
  })

  it('a plain FINISH counts too; missing ids stay undefined', () => {
    expect(parseSessionMessage(msg({ type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH', data: { waba_id: '111' } })))
      .toEqual({ kind: 'finish', wabaId: '111', phoneNumberId: undefined, businessId: undefined })
  })

  it('reads cancel with its step and error with its code', () => {
    expect(parseSessionMessage(msg({ type: 'WA_EMBEDDED_SIGNUP', event: 'CANCEL', data: { current_step: 'PHONE_NUMBER_SETUP' } })))
      .toEqual({ kind: 'cancel', step: 'PHONE_NUMBER_SETUP' })
    expect(parseSessionMessage(msg({
      type: 'WA_EMBEDDED_SIGNUP', event: 'CANCEL',
      data: { error_message: 'This number is already registered', error_code: '3441069', session_id: 's', timestamp: '1' },
    }))).toEqual({ kind: 'error', errorCode: 3441069 })
    expect(parseSessionMessage(msg({ type: 'WA_EMBEDDED_SIGNUP', event: 'ERROR', data: { error_code: 4563015 } })))
      .toEqual({ kind: 'error', errorCode: 4563015 })
  })

  it('ignores anything not from facebook.com over https, or not Embedded Signup', () => {
    const finish = { type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH', data: { waba_id: '1' } }
    expect(parseSessionMessage(msg(finish, 'https://evil.com'))).toBeNull()
    expect(parseSessionMessage(msg(finish, 'https://facebook.com.evil.com'))).toBeNull()
    expect(parseSessionMessage(msg(finish, 'http://www.facebook.com'))).toBeNull()
    expect(parseSessionMessage(msg(finish, 'https://web.facebook.com'))).not.toBeNull()
    expect(parseSessionMessage(msg({ type: 'OTHER', event: 'FINISH' }))).toBeNull()
    expect(parseSessionMessage(msg('not json'))).toBeNull()
  })

  it('ids that are not digits are dropped', () => {
    expect(parseSessionMessage(msg({ type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH', data: { waba_id: '../1', phone_number_id: 5 } })))
      .toEqual({ kind: 'finish', wabaId: undefined, phoneNumberId: undefined, businessId: undefined })
  })
})

describe('the callable', () => {
  it('status passes through; a failure is not available', async () => {
    call.mockResolvedValueOnce({ data: { available: true, state: 'not_connected', phoneDisplay: null, launch: { appId: '1' } } })
    expect(await loadStatus()).toMatchObject({ available: true, state: 'not_connected' })
    expect(call).toHaveBeenCalledWith({ action: 'status' })
    call.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/internal' }))
    expect(await loadStatus()).toBeNull()
  })

  it('finish sends only the code and digit ids; any failure is "failed"', async () => {
    call.mockResolvedValueOnce({ data: { result: 'connected', phoneDisplay: '+51 945 123 456' } })
    expect(await finishConnect({ code: 'c', wabaId: '1', phoneNumberId: undefined }))
      .toEqual({ result: 'connected', phoneDisplay: '+51 945 123 456' })
    expect(call).toHaveBeenCalledWith({ action: 'finish', code: 'c', wabaId: '1' })
    call.mockResolvedValueOnce({ data: { result: 'something new' } })
    expect((await finishConnect({ code: 'c' })).result).toBe('failed')
    call.mockRejectedValueOnce(new Error('network'))
    expect((await finishConnect({ code: 'c' })).result).toBe('failed')
  })

  it('report: the server says what to show; if it cannot be reached, cancel stays cancelled', async () => {
    call.mockResolvedValueOnce({ data: { result: 'whatsapp_normal' } })
    expect(await reportAttempt({ outcome: 'error', errorCode: 3441069 })).toBe('whatsapp_normal')
    expect(call).toHaveBeenCalledWith({ action: 'report', outcome: 'error', errorCode: 3441069 })
    call.mockRejectedValueOnce(new Error('network'))
    expect(await reportAttempt({ outcome: 'cancel', step: 'X' })).toBe('cancelled')
    call.mockRejectedValueOnce(new Error('network'))
    expect(await reportAttempt({ outcome: 'error', errorCode: 3441069 })).toBe('failed')
  })
})

describe('loadMetaSdk', () => {
  it('adds Meta\'s SDK once and initialises it with the app, no cookies, no XFBML, no app events', async () => {
    const init = vi.fn()
    const first = loadMetaSdk('2113510076068408', 'v25.0')
    const again = loadMetaSdk('2113510076068408', 'v25.0')
    const scripts = document.querySelectorAll('script[src="https://connect.facebook.net/en_US/sdk.js"]')
    expect(scripts.length).toBe(1)
    ;(window as unknown as { FB: unknown }).FB = { init, login: vi.fn() }
    ;(window as unknown as { fbAsyncInit: () => void }).fbAsyncInit()
    await expect(first).resolves.toBe(true)
    await expect(again).resolves.toBe(true)
    expect(init).toHaveBeenCalledWith({
      appId: '2113510076068408', version: 'v25.0', cookie: false, xfbml: false, autoLogAppEvents: false,
    })
  })

  it('a blocked script resolves false', async () => {
    const p = loadMetaSdk('1', 'v25.0')
    document.querySelector('script')!.dispatchEvent(new Event('error'))
    await expect(p).resolves.toBe(false)
  })
})

describe('disconnectWhatsapp (IA-12: her own number, from Canales)', () => {
  it('asks only {action: disconnect} — never another person\'s uid — and reads the two answers', async () => {
    call.mockResolvedValueOnce({ data: { result: 'disconnected' } })
    expect(await disconnectWhatsapp()).toBe('disconnected')
    expect(call).toHaveBeenCalledWith({ action: 'disconnect' })
    call.mockResolvedValueOnce({ data: { result: 'already' } })
    expect(await disconnectWhatsapp()).toBe('already')
  })
  it('anything else, or a failure, is failed', async () => {
    call.mockResolvedValueOnce({ data: { result: 'weird' } })
    expect(await disconnectWhatsapp()).toBe('failed')
    call.mockRejectedValueOnce(new Error('internal'))
    expect(await disconnectWhatsapp()).toBe('failed')
  })
})
