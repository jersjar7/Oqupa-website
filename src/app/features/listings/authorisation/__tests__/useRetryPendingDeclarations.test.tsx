// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({ on: true, uid: 'u1' as string | null, pending: [] as unknown[], retried: [] as string[] }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: { getState: () => ({ user: h.uid ? { id: h.uid } : null }) } }))
vi.mock('@/lib/capabilitySwitches', () => ({
  isSwitchOn: (s: Record<string, boolean>, n: string) => s[n] === true,
  readCapabilitySwitches: async () => ({ listingAuthorisation: h.on }),
}))
vi.mock('../authorisationService', () => ({
  pendingDeclarations: () => h.pending,
  retryPendingDeclarations: async (uid: string) => { h.retried.push(uid) },
}))

import { useRetryPendingDeclarations, retryPendingForSignedInPerson } from '../useRetryPendingDeclarations'

beforeEach(() => {
  Object.assign(h, { on: true, uid: 'u1', pending: [{ listingId: 'L1', at: 1 }] })
  h.retried.length = 0
})

describe('LST-04 — undelivered declarations are sent again, silently', () => {
  it('opening the page with something pending (signed in, switch on): retried for that account', async () => {
    renderHook(() => useRetryPendingDeclarations())
    await waitFor(() => expect(h.retried).toEqual(['u1']))
  })
  it('nothing pending, the switch off, or nobody signed in: nothing is sent', async () => {
    h.pending = []
    await retryPendingForSignedInPerson()
    h.pending = [{ listingId: 'L1', at: 1 }]
    h.on = false
    await retryPendingForSignedInPerson()
    h.on = true
    h.uid = null
    await retryPendingForSignedInPerson()
    expect(h.retried).toEqual([])
  })
})
