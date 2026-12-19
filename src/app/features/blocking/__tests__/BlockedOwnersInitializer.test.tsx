// @vitest-environment jsdom
// BLK-01: the account's blocked list is read while someone is signed in and
// the `accountBlocks` switch is on; signed out or off, nobody is hidden.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'

const h = vi.hoisted(() => ({
  uid: 'ana' as string | null,
  on: true,
  start: vi.fn(),
  stop: vi.fn(),
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (pick: (s: unknown) => unknown) => pick({ firebaseUser: h.uid ? { uid: h.uid } : null }),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => h.on }))
vi.mock('../blockedOwnersStore', async (orig) => ({
  ...(await orig<typeof import('../blockedOwnersStore')>()),
  blockedOwnersStore: { start: h.start, stop: h.stop },
}))

const { default: BlockedOwnersInitializer } = await import('../BlockedOwnersInitializer')

beforeEach(() => {
  h.uid = 'ana'
  h.on = true
  h.start.mockReset()
  h.stop.mockReset()
})
afterEach(cleanup)

describe('BlockedOwnersInitializer', () => {
  it('signed in with the switch on: reads her list', () => {
    render(<BlockedOwnersInitializer />)
    expect(h.start).toHaveBeenCalledWith('ana')
  })
  it('switch off: reads nothing, hides nobody', () => {
    h.on = false
    render(<BlockedOwnersInitializer />)
    expect(h.start).not.toHaveBeenCalled()
    expect(h.stop).toHaveBeenCalled()
  })
  it('a visitor: nobody hidden', () => {
    h.uid = null
    render(<BlockedOwnersInitializer />)
    expect(h.start).not.toHaveBeenCalled()
    expect(h.stop).toHaveBeenCalled()
  })
  it('signing out stops reading', () => {
    const r = render(<BlockedOwnersInitializer />)
    h.uid = null
    r.rerender(<BlockedOwnersInitializer />)
    expect(h.stop).toHaveBeenCalled()
  })
})
