// NEG-11 — how many listings the creator has, for the one line that says
// they move to the inmobiliaria with her in charge (ADR-083). Drafts were
// never published and do not count. A failed read answers null.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const getUserListings = vi.fn()
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getUserListings: (uid: string) => getUserListings(uid) } }))

import { countMyListings } from '../myListingsCount'

beforeEach(() => { getUserListings.mockReset() })

describe('countMyListings', () => {
  it('counts her listings in every status but draft', async () => {
    getUserListings.mockResolvedValue([
      { status: 'active' }, { status: 'sold' }, { status: 'deactivated' }, { status: 'draft' }, { status: 'rented' },
    ])
    expect(await countMyListings('me')).toBe(4)
    expect(getUserListings).toHaveBeenCalledWith('me')
  })

  it('none: 0', async () => {
    getUserListings.mockResolvedValue([])
    expect(await countMyListings('me')).toBe(0)
  })

  it('a failed read: null', async () => {
    getUserListings.mockRejectedValue(new Error('permission-denied'))
    expect(await countMyListings('me')).toBeNull()
  })
})
