import { describe, it, expect, vi, beforeEach } from 'vitest'

// PUB-31 — the correction's calls: only `correctMvcsNumber`, with nothing but
// the number (the server takes the uid from the sign-in, never from the page).
const callable = vi.hoisted(() => vi.fn())
const names = vi.hoisted(() => [] as string[])
vi.mock('firebase/functions', () => ({
  httpsCallable: (_f: unknown, name: string) => { names.push(name); return callable },
}))
vi.mock('@/lib/firebase', () => ({ functions: {} }))

import { checkCorrection, sendCorrection } from '../mvcsCorrection'

beforeEach(() => {
  callable.mockReset()
  names.length = 0
})

describe('mvcsCorrection', () => {
  it('asks with {check: true} and keeps only a clear answer', async () => {
    callable.mockResolvedValue({ data: { status: 'correctable', state: 'no_figura', number: '00042', extra: 'x' } })
    expect(await checkCorrection()).toEqual({ status: 'correctable', state: 'no_figura', number: '00042' })
    expect(names).toEqual(['correctMvcsNumber'])
    expect(callable).toHaveBeenCalledWith({ check: true })
    callable.mockResolvedValue({ data: { status: 'correctable', state: 'confirmado' } })
    expect(await checkCorrection()).toEqual({ status: 'none' })
    callable.mockRejectedValue(Object.assign(new Error('off'), { code: 'functions/failed-precondition' }))
    expect(await checkCorrection()).toEqual({ status: 'none' })
  })

  it('sends only the number', async () => {
    callable.mockResolvedValue({ data: { status: 'sent', number: '00142' } })
    expect(await sendCorrection('00142')).toEqual({ ok: true, number: '00142' })
    expect(callable).toHaveBeenCalledWith({ number: '00142' })
  })

  it('every refusal in Spanish; an unknown failure says to try again', async () => {
    for (const [code, words] of [
      ['functions/invalid-argument', /de 3 a 12 letras o números/],
      ['functions/failed-precondition', /ya no espera una corrección/],
      ['functions/resource-exhausted', /Inténtalo mañana/],
      ['functions/internal', /No pudimos enviar tu número/],
    ] as const) {
      callable.mockRejectedValueOnce(Object.assign(new Error('Some English text'), { code }))
      const out = await sendCorrection('00142')
      expect(out.ok).toBe(false)
      expect(!out.ok && out.message).toMatch(words)
    }
  })
})
