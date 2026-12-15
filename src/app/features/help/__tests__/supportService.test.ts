// DISC-12 — reading DISC-08s's answers; the guest's device id.
import { describe, it, expect, beforeEach } from 'vitest'
import { deviceId, newRequestId, readRefusal } from '../supportService'

describe('supportService', () => {
  beforeEach(() => { try { localStorage.clear() } catch { /* none */ } })

  it('reads sent, a refusal, and anything else as the general line', () => {
    expect(readRefusal({ status: 'sent' })).toEqual({ status: 'sent' })
    expect(readRefusal({ status: 'refused', refusal: { code: 'off', message: 'Este formulario todavía no está disponible. Escríbenos a admin@oqupa.com.' } }))
      .toEqual({ status: 'refused', code: 'off', message: 'Este formulario todavía no está disponible. Escríbenos a admin@oqupa.com.' })
    expect(readRefusal(null)).toMatchObject({ status: 'refused', code: 'internal' })
    expect(readRefusal({ status: 'refused', refusal: { code: 'busy', message: '' } }).status).toBe('refused')
  })

  it('makes ids the server accepts', () => {
    expect(newRequestId()).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    const d = deviceId()
    expect(d).toMatch(/^[A-Za-z0-9._-]{8,128}$/)
    expect(deviceId()).toBe(d)
  })
})
