import { describe, it, expect, vi, beforeEach } from 'vitest'

/** PRO-11 — the asesor's own rating count as last published (RATE-01, rules: his own doc only). */

const fs = vi.hoisted(() => ({ getDoc: vi.fn(), doc: vi.fn((_db: unknown, ...p: string[]) => p.join('/')) }))
vi.mock('firebase/firestore', () => ({
  getDoc: fs.getDoc, doc: fs.doc, addDoc: vi.fn(), collection: vi.fn(), getDocs: vi.fn(), limit: vi.fn(), query: vi.fn(),
  serverTimestamp: vi.fn(), where: vi.fn(),
}))
vi.mock('@/lib/firebase', () => ({ auth: { currentUser: null }, db: {} }))
vi.mock('@/services/firestoreService', () => ({ listingFromDoc: vi.fn(), propertyFromDoc: vi.fn() }))

import { publicPagesService } from '../publicPagesService'

const snap = (data: unknown) => ({ exists: () => data !== undefined, data: () => data })

beforeEach(() => { vi.clearAllMocks() })

describe('getMyRatingCount', () => {
  it('reads asesorRatingPublished/<uid> and gives its count', async () => {
    fs.getDoc.mockResolvedValue(snap({ count: 3, at: {} }))
    expect(await publicPagesService.getMyRatingCount('miguel')).toBe(3)
    expect(fs.doc).toHaveBeenCalledWith({}, 'asesorRatingPublished', 'miguel')
  })

  it('never published yet: 0', async () => {
    fs.getDoc.mockResolvedValue(snap(undefined))
    expect(await publicPagesService.getMyRatingCount('miguel')).toBe(0)
  })

  it('a broken count reads as 0', async () => {
    fs.getDoc.mockResolvedValue(snap({ count: 'tres' }))
    expect(await publicPagesService.getMyRatingCount('miguel')).toBe(0)
  })

  it('refused by the rules (ratings switched off, or not his): null', async () => {
    fs.getDoc.mockRejectedValue(Object.assign(new Error('x'), { code: 'permission-denied' }))
    expect(await publicPagesService.getMyRatingCount('miguel')).toBeNull()
  })

  it('a bad uid reads nothing', async () => {
    expect(await publicPagesService.getMyRatingCount('../x')).toBeNull()
    expect(fs.getDoc).not.toHaveBeenCalled()
  })

  it('any other failure: null (the card just stays hidden)', async () => {
    fs.getDoc.mockRejectedValue(new Error('offline'))
    expect(await publicPagesService.getMyRatingCount('miguel')).toBeNull()
  })
})
