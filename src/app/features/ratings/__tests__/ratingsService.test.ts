import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ call: vi.fn(), getDoc: vi.fn() }))
vi.mock('firebase/functions', () => ({ getFunctions: () => ({}), httpsCallable: () => h.call }))
vi.mock('firebase/firestore', () => ({ doc: (_d: unknown, c: string, id: string) => ({ c, id }), getDoc: (r: unknown) => h.getDoc(r) }))
vi.mock('@/lib/firebase', () => ({ db: {}, auth: { currentUser: { uid: 'me' } } }))

import { ratingsService } from '../ratingsService'

beforeEach(() => { vi.clearAllMocks() })

describe('commands', () => {
  it('rating.set goes through runCommand in her own account, target the asesor', async () => {
    h.call.mockResolvedValue({ data: { status: 'applied' } })
    const r = await ratingsService.set('lu', 4, 'k1')
    expect(r).toEqual({ ok: true })
    expect(h.call).toHaveBeenCalledWith({
      command: 'rating.set', accountKey: 'me', target: { kind: 'account', id: 'lu' }, args: { stars: 4 }, idempotencyKey: 'k1', client: { app: 'web' },
    })
  })
  it('answer sends no_fui / otra_persona; delete sends no args', async () => {
    h.call.mockResolvedValue({ data: { status: 'applied' } })
    await ratingsService.answer('lu', 'noFui', 'k')
    expect(h.call.mock.calls[0]![0].args).toEqual({ answer: 'no_fui' })
    await ratingsService.answer('lu', 'otraPersona', 'k')
    expect(h.call.mock.calls[1]![0].args).toEqual({ answer: 'otra_persona' })
    await ratingsService.remove('lu', 'k')
    expect(h.call.mock.calls[2]![0]).toMatchObject({ command: 'rating.delete', args: {} })
  })
  it('a refusal keeps the server\'s Spanish line; a lost answer is flagged to resend', async () => {
    h.call.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'x', message: 'Ya calificaste.' } } })
    expect(await ratingsService.set('lu', 3, 'k')).toEqual({ ok: false, message: 'Ya calificaste.', thrown: false })
    h.call.mockRejectedValue(new Error('network'))
    const r = await ratingsService.set('lu', 3, 'k')
    expect(r).toMatchObject({ ok: false, thrown: true })
    expect(JSON.stringify(r)).not.toMatch(/network/)
  })
})

describe('reads', () => {
  it('reads her own invite and rating by id; unreadable is nothing', async () => {
    h.getDoc.mockResolvedValueOnce({ exists: () => true, data: () => ({ raterUid: 'me', asesorUid: 'lu', expiresAt: { toDate: () => new Date('2027-01-01') }, basis: { kind: 'chat' } }) })
    const i = await ratingsService.invite('lu')
    expect(h.getDoc.mock.calls[0]![0]).toEqual({ c: 'ratingInvites', id: 'me_lu' })
    expect(i?.kind).toBe('chat')
    h.getDoc.mockRejectedValueOnce(new Error('denied'))
    expect(await ratingsService.invite('lu')).toBeNull()
    h.getDoc.mockResolvedValueOnce({ exists: () => true, data: () => ({ raterUid: 'me', stars: 5 }) })
    expect(await ratingsService.mine('lu')).toEqual({ stars: 5 })
    expect(h.getDoc.mock.calls[2]![0]).toEqual({ c: 'asesorRatings', id: 'lu_me' })
  })
})
