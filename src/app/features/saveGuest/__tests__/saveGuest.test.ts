// @vitest-environment jsdom
// ONB-02b (ADR-099 #2, concept C61 · w-saveguest) — the pure rules behind a
// guest's heart: what is remembered while the Entrar window is up, what each
// way of closing it means, and the one save that runs after sign-in.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  SAVE_GUEST_SWITCH,
  SAVE_GATE,
  PENDING_SAVE_KEY,
  PENDING_SAVE_TTL_MS,
  rememberPendingSave,
  readPendingSave,
  armPendingSave,
  clearPendingSave,
  outcomeOfClose,
  runPendingSave,
  isSignInPath,
} from '../saveGuest'

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})

describe('the switch and the words', () => {
  it('has one name, read from config/capabilities', () => {
    expect(SAVE_GUEST_SWITCH).toBe('webSaveGuest')
  })
  it('uses the approved words of w-saveguest', () => {
    expect(SAVE_GATE.title).toBe('Entra para guardar')
    expect(SAVE_GATE.body).toBe('Así tus guardados te esperan en la web y en la app.')
  })
})

describe('the remembered save', () => {
  it('is kept for this tab only, not armed until the window closes', () => {
    rememberPendingSave('L1', '/explorar?op=venta')
    expect(readPendingSave()).toMatchObject({ listingId: 'L1', returnTo: '/explorar?op=venta', armed: null })
    expect(localStorage.getItem(PENDING_SAVE_KEY)).toBeNull()
  })
  it('armed: remembers how the window closed', () => {
    rememberPendingSave('L1', '/property/L1')
    armPendingSave('steps', 'u1')
    expect(readPendingSave()?.armed).toBe('steps')
  })
  it('armed by a sign-in: tied to that account (hostile review r1 #1)', () => {
    rememberPendingSave('L1', '/property/L1')
    armPendingSave('signed-in', 'u1')
    expect(readPendingSave()).toMatchObject({ armed: 'signed-in', uid: 'u1' })
    rememberPendingSave('L2', '/explorar')
    armPendingSave('left', null)
    expect(readPendingSave()).toMatchObject({ armed: 'left', uid: null })
  })
  it('arming with nothing remembered does nothing', () => {
    armPendingSave('signed-in', 'u1')
    expect(readPendingSave()).toBeNull()
  })
  it('a new heart replaces the old one: one house per ask', () => {
    rememberPendingSave('L1', '/explorar')
    rememberPendingSave('L2', '/explorar')
    expect(readPendingSave()?.listingId).toBe('L2')
  })
  it('expires: an old ask never saves by surprise', () => {
    const now = vi.spyOn(Date, 'now')
    now.mockReturnValue(1_000)
    rememberPendingSave('L1', '/explorar')
    armPendingSave('steps', 'u1')
    now.mockReturnValue(1_000 + PENDING_SAVE_TTL_MS + 1)
    expect(readPendingSave()).toBeNull()
    now.mockRestore()
  })
  it('refuses anything that is not a listing id or a page of this site', () => {
    rememberPendingSave('a/b', '/explorar')
    expect(readPendingSave()).toBeNull()
    rememberPendingSave('L1', 'https://evil.example/')
    expect(readPendingSave()).toBeNull()
    rememberPendingSave('L1', '//evil.example/x')
    expect(readPendingSave()).toBeNull()
    // Hostile review r1 #5: a tab or backslash that a browser reads as "//".
    rememberPendingSave('L1', '/\t/evil.example')
    expect(readPendingSave()).toBeNull()
    rememberPendingSave('L1', '/\\evil.example')
    expect(readPendingSave()).toBeNull()
    sessionStorage.setItem(PENDING_SAVE_KEY, '{not json')
    expect(readPendingSave()).toBeNull()
  })
  it('clear forgets it', () => {
    rememberPendingSave('L1', '/explorar')
    clearPendingSave()
    expect(readPendingSave()).toBeNull()
  })
  it('blocked storage: nothing throws, nothing is remembered', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    expect(() => rememberPendingSave('L1', '/explorar')).not.toThrow()
    spy.mockRestore()
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    expect(readPendingSave()).toBeNull()
    get.mockRestore()
  })
})

describe('the sign-in pages (the only places an armed ask survives besides its own page)', () => {
  it('knows them', () => {
    for (const p of ['/app/login', '/app/register', '/app/verify', '/app/forgot-password', '/app/auth/set-password', '/confirmar']) {
      expect(isSignInPath(p)).toBe(true)
    }
    for (const p of ['/explorar', '/property/L1', '/app/lists', '/', '/app/loginx']) expect(isSignInPath(p)).toBe(false)
  })
})

describe('what closing the window means', () => {
  it('closed with the (x), Ahora no or Escape: saves nothing', () => {
    expect(outcomeOfClose('dismissed')).toBe('forget')
    expect(outcomeOfClose(null)).toBe('forget')
  })
  it('signed in (Google, Apple, email or a new account): the save goes ahead', () => {
    expect(outcomeOfClose('signed-in')).toBe('arm')
  })
  it('off to the account steps or the sign-in page: the save waits for the way back', () => {
    expect(outcomeOfClose('steps')).toBe('arm')
    expect(outcomeOfClose('left')).toBe('arm')
  })
})

describe('the save after sign-in', () => {
  const service = () => ({ add: vi.fn(async () => {}) })
  it('saves a house that is not saved yet', async () => {
    const s = service()
    await expect(runPendingSave({ uid: 'u1', listingId: 'L1', savedIds: [], service: s })).resolves.toBe('saved')
    expect(s.add).toHaveBeenCalledWith('u1', 'L1')
  })
  it('a house already saved stays saved: no write, never a toggle off', async () => {
    const s = service()
    await expect(runPendingSave({ uid: 'u1', listingId: 'L1', savedIds: ['L0', 'L1'], service: s })).resolves.toBe('already')
    expect(s.add).not.toHaveBeenCalled()
  })
  it('a failed write says so', async () => {
    const s = { add: vi.fn(async () => { throw new Error('offline') }) }
    await expect(runPendingSave({ uid: 'u1', listingId: 'L1', savedIds: [], service: s })).resolves.toBe('failed')
  })
})
