// DISC-11, hostile review round 1, M2: the exit mark lasts as long as the exit.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { accountExit } from '../accountExit'

afterEach(() => { accountExit.failed(); vi.useRealTimers() })

describe('accountExit', () => {
  it('holds for as long as the call takes, however slow', () => {
    vi.useFakeTimers()
    accountExit.start()
    vi.advanceTimersByTime(60_000)
    expect(accountExit.active()).toBe(true)
  })
  it('after the call, holds a few seconds more, then lets go', () => {
    vi.useFakeTimers()
    accountExit.start()
    vi.advanceTimersByTime(30_000)
    accountExit.done()
    vi.advanceTimersByTime(4_000)
    expect(accountExit.active()).toBe(true)
    vi.advanceTimersByTime(2_000)
    expect(accountExit.active()).toBe(false)
  })
  it('a failed exit lets go at once', () => {
    accountExit.start()
    accountExit.failed()
    expect(accountExit.active()).toBe(false)
  })
})
