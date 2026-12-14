// @vitest-environment jsdom
// AI-00 (hostile review R1-6): the consent request id in /app/conectar-ia?req=…
// is a key for 10 minutes. It leaves the address bar at start-up, before
// analytics (GA, Meta) or the attribution can record the page address, and is
// kept in this tab only.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { stripAiConnectRequest, aiConnectRequest, clearAiConnectRequest } from '@/lib/privatePaths'

function fakeWin(path: string) {
  const u = new URL(path, 'https://oqupa-staging.web.app')
  const calls: string[] = []
  return {
    calls,
    location: { pathname: u.pathname, search: u.search } as Location,
    history: { state: null, replaceState: (_s: unknown, _t: string, url: string) => calls.push(url) } as unknown as History,
  }
}

beforeEach(() => clearAiConnectRequest())

describe('stripAiConnectRequest', () => {
  it('takes req out of the address and keeps it for the page', () => {
    const w = fakeWin('/app/conectar-ia?req=' + 'a'.repeat(43))
    stripAiConnectRequest(w)
    expect(w.calls).toEqual(['/app/conectar-ia'])
    expect(aiConnectRequest()).toBe('a'.repeat(43))
  })

  it('leaves every other page alone', () => {
    const w = fakeWin('/app/listings?req=x')
    stripAiConnectRequest(w)
    expect(w.calls).toEqual([])
    expect(aiConnectRequest()).toBeNull()
  })

  it('survives the sign-in detour in the same tab, and can be cleared', () => {
    stripAiConnectRequest(fakeWin('/app/conectar-ia?req=' + 'b'.repeat(43)))
    expect(aiConnectRequest()).toBe('b'.repeat(43))
    clearAiConnectRequest()
    expect(aiConnectRequest()).toBeNull()
  })
})

describe('R2-3: the e-mail confirmation opens a new tab', () => {
  it('a second tab of the same browser finds the request (the module memory of tab 1 is not there)', async () => {
    stripAiConnectRequest(fakeWin('/app/conectar-ia?req=' + 'c'.repeat(43)))
    // A new tab shares localStorage, not sessionStorage nor module memory.
    sessionStorage.clear()
    vi.resetModules()
    const fresh = await import('@/lib/privatePaths')
    expect(fresh.aiConnectRequest()).toBe('c'.repeat(43))
  })

  it('is forgotten after 30 minutes, the life of the request on the server', async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-12-14T10:00:00Z'))
      stripAiConnectRequest(fakeWin('/app/conectar-ia?req=' + 'd'.repeat(43)))
      vi.setSystemTime(new Date('2026-12-14T10:29:00Z'))
      vi.resetModules()
      expect((await import('@/lib/privatePaths')).aiConnectRequest()).toBe('d'.repeat(43))
      vi.setSystemTime(new Date('2026-12-14T10:31:00Z'))
      vi.resetModules()
      const fresh = await import('@/lib/privatePaths')
      expect(fresh.aiConnectRequest()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})
