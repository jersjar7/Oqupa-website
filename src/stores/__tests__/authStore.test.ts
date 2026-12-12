import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'
import { act } from '@testing-library/react'

// ── Firebase mocks ──────────────────────────────────────────────────────────

let authStateCallback: ((user: unknown) => void) | null = null
let authStateReadyResolve: (() => void) | null = null

const mockAuth = {
  currentUser: null as unknown,
  authStateReady: vi.fn(() => new Promise<void>((resolve) => {
    authStateReadyResolve = resolve
  })),
}

const mockOnAuthStateChanged = vi.fn((_auth: unknown, cb: (user: unknown) => void) => {
  authStateCallback = cb
  return vi.fn() // unsubscribe
})

const mockSignOut = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (...args: unknown[]) => mockOnAuthStateChanged(...args as [unknown, (user: unknown) => void]),
  signOut: (...args: unknown[]) => mockSignOut(...(args as [])),
}))

vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: unknown, _collection: string, id: string) => ({ path: `users/${id}` })),
  getDoc: vi.fn(),
  updateDoc: vi.fn(() => Promise.resolve()),
  serverTimestamp: vi.fn(() => ({ _isServerTimestamp: true })),
}))

vi.mock('@/lib/firebase', () => ({
  auth: mockAuth,
  db: {},
}))

// The repair path (hostile review 2026-11-02, item 1b).
const mockRepair = vi.hoisted(() => vi.fn())
vi.mock('@/lib/profileRepair', () => ({ repairMissingProfile: mockRepair }))

// ── BroadcastChannel mock ───────────────────────────────────────────────────

const channelMessages: { type: string }[] = []
let channelMessageHandler: ((event: { data: unknown }) => void) | null = null

class MockBroadcastChannel {
  name: string
  constructor(name: string) {
    this.name = name
  }
  postMessage(data: unknown) {
    channelMessages.push(data as { type: string })
  }
  addEventListener(_event: string, handler: (event: { data: unknown }) => void) {
    channelMessageHandler = handler
  }
  removeEventListener() {}
  close() {}
}

// Must be set before importing the store
vi.stubGlobal('BroadcastChannel', MockBroadcastChannel)

// ── Import store after mocks ────────────────────────────────────────────────

// Dynamic import so mocks are in place first
const { useAuthStore } = await import('../authStore')
const { getDoc, updateDoc } = await import('firebase/firestore')
const { accountCreation } = await import('@/lib/accountCreation')

// ── Helpers ─────────────────────────────────────────────────────────────────

function makeFirebaseUser(uid: string) {
  return { uid, email: `${uid}@test.com` }
}

function makeFirestoreDoc(exists: boolean, data?: Record<string, unknown>) {
  return {
    exists: () => exists,
    data: () => data ?? {},
  }
}

// Resolves authStateReady and flushes microtasks
async function resolveAuthStateReady() {
  await act(async () => {
    authStateReadyResolve?.()
    await new Promise((r) => setTimeout(r, 0))
  })
}

// Fires the onAuthStateChanged callback and flushes microtasks
async function fireAuthStateChanged(user: unknown) {
  await act(async () => {
    authStateCallback?.(user)
    await new Promise((r) => setTimeout(r, 0))
  })
}

// ── Tests ───────────────────────────────────────────────────────────────────

describe('authStore', () => {
  beforeEach(() => {
    // Reset store to initial state
    useAuthStore.getState().reset()
    authStateCallback = null
    authStateReadyResolve = null
    channelMessages.length = 0
    channelMessageHandler = null
    mockOnAuthStateChanged.mockClear()
    mockAuth.authStateReady.mockClear()
    mockAuth.currentUser = null
    mockAuth.authStateReady.mockImplementation(() => new Promise<void>((resolve) => {
      authStateReadyResolve = resolve
    }))
    ;(getDoc as Mock).mockReset()
  })

  // ── Initialization ──────────────────────────────────────────────────────

  describe('initialize', () => {
    it('starts in uninitialized state after reset', () => {
      const state = useAuthStore.getState()
      // After reset: isLoading=false, isInitialized=false
      // GuestGuard/AuthGuard check !isInitialized to show spinner
      expect(state.isInitialized).toBe(false)
      expect(state.firebaseUser).toBeNull()
      expect(state.user).toBeNull()
    })

    it('waits for authStateReady before subscribing to onAuthStateChanged', () => {
      useAuthStore.getState().initialize()

      // authStateReady called, but onAuthStateChanged NOT yet called
      expect(mockAuth.authStateReady).toHaveBeenCalledOnce()
      expect(mockOnAuthStateChanged).not.toHaveBeenCalled()
    })

    it('subscribes to onAuthStateChanged only after authStateReady resolves', async () => {
      useAuthStore.getState().initialize()

      expect(mockOnAuthStateChanged).not.toHaveBeenCalled()

      await resolveAuthStateReady()

      expect(mockOnAuthStateChanged).toHaveBeenCalledOnce()
    })

    it('prevents double-initialization', async () => {
      useAuthStore.getState().initialize()
      await resolveAuthStateReady()

      // Second call should be a no-op
      useAuthStore.getState().initialize()

      expect(mockOnAuthStateChanged).toHaveBeenCalledOnce()
    })
  })

  // ── authStateReady gate (core fix for cross-tab persistence) ────────────

  describe('authStateReady gate', () => {
    it('does NOT fire onAuthStateChanged with null before IndexedDB loads', async () => {
      useAuthStore.getState().initialize()

      // Before authStateReady resolves, state should still be uninitialized
      const stateBefore = useAuthStore.getState()
      expect(stateBefore.isInitialized).toBe(false)
      expect(stateBefore.firebaseUser).toBeNull()

      // onAuthStateChanged hasn't been called, so no premature null
      expect(authStateCallback).toBeNull()
    })

    it('first callback after authStateReady has the correct persisted user', async () => {
      const mockUser = makeFirebaseUser('persisted-uid')
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, {
          email: 'persisted@test.com',
          isPhoneVerified: true,
          isActive: true,
        })
      )

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()

      // Simulate Firebase calling back with persisted user (not null)
      await fireAuthStateChanged(mockUser)

      const state = useAuthStore.getState()
      expect(state.firebaseUser).toBe(mockUser)
      expect(state.user?.email).toBe('persisted@test.com')
      expect(state.isLoading).toBe(false)
      expect(state.isInitialized).toBe(true)
    })
  })

  // ── Authenticated user flow ─────────────────────────────────────────────

  describe('authenticated user', () => {
    it('loads Firestore user doc when firebase user exists', async () => {
      const fbUser = makeFirebaseUser('uid-123')
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, {
          email: 'user@test.com',
          name: 'Test User',
          isPhoneVerified: true,
          isActive: true,
        })
      )

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)

      const state = useAuthStore.getState()
      expect(state.firebaseUser).toBe(fbUser)
      expect(state.user).not.toBeNull()
      expect(state.user?.id).toBe('uid-123')
      expect(state.user?.name).toBe('Test User')
      expect(state.isLoading).toBe(false)
      expect(state.isInitialized).toBe(true)
    })

    // Email sign-up fix ("Cámbialo"): the sign-in email changed, the profile's
    // copy — where receipts and notices are sent — must follow it.
    it('updates the profile email when the confirmed sign-in email differs', async () => {
      ;(updateDoc as Mock).mockClear()
      const fbUser = { uid: 'uid-chg', email: 'new@x.com', emailVerified: true }
      ;(getDoc as Mock).mockResolvedValueOnce(makeFirestoreDoc(true, { email: 'old@x.com', name: 'A' }))
      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)
      expect(updateDoc).toHaveBeenCalledOnce()
      expect((updateDoc as Mock).mock.calls[0]![1]).toMatchObject({ email: 'new@x.com' })
      expect(useAuthStore.getState().user?.email).toBe('new@x.com')
    })

    it('leaves the profile alone when the emails match or the new one is unconfirmed', async () => {
      ;(updateDoc as Mock).mockClear()
      ;(getDoc as Mock).mockResolvedValueOnce(makeFirestoreDoc(true, { email: 'same@x.com', name: 'A' }))
      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged({ uid: 'u1', email: 'same@x.com', emailVerified: true })
      useAuthStore.getState().reset()
      ;(getDoc as Mock).mockResolvedValueOnce(makeFirestoreDoc(true, { email: 'old@x.com', name: 'A' }))
      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged({ uid: 'u2', email: 'new@x.com', emailVerified: false })
      expect(updateDoc).not.toHaveBeenCalled()
    })

    it('a failed profile email update never blocks the sign-in', async () => {
      ;(updateDoc as Mock).mockClear()
      ;(updateDoc as Mock).mockRejectedValueOnce(new Error('offline'))
      ;(getDoc as Mock).mockResolvedValueOnce(makeFirestoreDoc(true, { email: 'old@x.com', name: 'A' }))
      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged({ uid: 'uid-chg', email: 'new@x.com', emailVerified: true })
      expect(useAuthStore.getState().user?.id).toBe('uid-chg')
      expect(useAuthStore.getState().isLoading).toBe(false)
    })

    it('handles missing Firestore doc (mid-registration)', async () => {
      const fbUser = makeFirebaseUser('new-uid')
      ;(getDoc as Mock).mockResolvedValueOnce(makeFirestoreDoc(false))

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)

      const state = useAuthStore.getState()
      expect(state.firebaseUser).toBe(fbUser)
      expect(state.user).toBeNull()
      expect(state.isLoading).toBe(false)
      expect(state.isInitialized).toBe(true)
    })

    it('handles Firestore fetch error gracefully', async () => {
      const fbUser = makeFirebaseUser('error-uid')
      ;(getDoc as Mock).mockRejectedValueOnce(new Error('Network error'))

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)

      const state = useAuthStore.getState()
      expect(state.user).toBeNull()
      expect(state.isLoading).toBe(false)
      expect(state.isInitialized).toBe(true)
    })
  })

  // ── Unauthenticated user flow ───────────────────────────────────────────

  describe('unauthenticated user', () => {
    it('sets null state when no user is signed in', async () => {
      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(null)

      const state = useAuthStore.getState()
      expect(state.firebaseUser).toBeNull()
      expect(state.user).toBeNull()
      expect(state.isLoading).toBe(false)
      expect(state.isInitialized).toBe(true)
    })
  })

  // ── BroadcastChannel cross-tab sync ─────────────────────────────────────

  describe('BroadcastChannel cross-tab sync', () => {
    it('posts logout message when user signs out', async () => {
      useAuthStore.getState().initialize()
      await resolveAuthStateReady()

      // User signs out -> callback fires with null
      await fireAuthStateChanged(null)

      expect(channelMessages).toContainEqual({ type: 'logout' })
    })

    it('does NOT post logout message when user signs in', async () => {
      const fbUser = makeFirebaseUser('uid-123')
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, { email: 'test@test.com', isActive: true })
      )

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)

      expect(channelMessages).not.toContainEqual({ type: 'logout' })
    })

    it('clears state when receiving logout message from another tab', async () => {
      const fbUser = makeFirebaseUser('uid-123')
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, { email: 'test@test.com', isActive: true })
      )

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)

      // Verify user is signed in
      expect(useAuthStore.getState().firebaseUser).toBe(fbUser)

      // Simulate logout message from another tab
      mockAuth.currentUser = null
      // authStateReady for the channel handler needs to resolve immediately
      mockAuth.authStateReady.mockResolvedValueOnce(undefined)

      await act(async () => {
        channelMessageHandler?.({ data: { type: 'logout' } })
        await new Promise((r) => setTimeout(r, 0))
      })

      const state = useAuthStore.getState()
      expect(state.firebaseUser).toBeNull()
      expect(state.user).toBeNull()
      expect(state.isInitialized).toBe(true)
    })

    it('ignores logout message if user is still signed in locally', async () => {
      const fbUser = makeFirebaseUser('uid-123')
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, { email: 'test@test.com', isActive: true })
      )

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)

      // Simulate logout message, but auth.currentUser still exists
      mockAuth.currentUser = fbUser
      mockAuth.authStateReady.mockResolvedValueOnce(undefined)

      await act(async () => {
        channelMessageHandler?.({ data: { type: 'logout' } })
        await new Promise((r) => setTimeout(r, 0))
      })

      // User should still be signed in
      expect(useAuthStore.getState().firebaseUser).toBe(fbUser)
    })

    it('ignores non-logout messages from BroadcastChannel', async () => {
      useAuthStore.getState().initialize()
      await resolveAuthStateReady()

      // Set up a known state
      await fireAuthStateChanged(null)
      const stateBefore = { ...useAuthStore.getState() }

      await act(async () => {
        channelMessageHandler?.({ data: { type: 'unknown-event' } })
        await new Promise((r) => setTimeout(r, 0))
      })

      const stateAfter = useAuthStore.getState()
      expect(stateAfter.firebaseUser).toBe(stateBefore.firebaseUser)
      expect(stateAfter.isInitialized).toBe(stateBefore.isInitialized)
    })
  })

  // ── refreshUser ─────────────────────────────────────────────────────────

  describe('refreshUser', () => {
    it('does nothing when no firebaseUser is set', async () => {
      // Store is already reset (no firebaseUser), so refreshUser should be a no-op
      await act(async () => {
        await useAuthStore.getState().refreshUser()
      })
      expect(getDoc as Mock).not.toHaveBeenCalled()
    })

    it('refreshes the user from Firestore when firebaseUser is set', async () => {
      const fbUser = makeFirebaseUser('uid-refresh')
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, { email: 'initial@test.com', isActive: true })
      )

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)

      expect(useAuthStore.getState().user?.email).toBe('initial@test.com')

      // Now refresh with updated data
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, { email: 'updated@test.com', isActive: true })
      )

      await act(async () => {
        await useAuthStore.getState().refreshUser()
      })

      expect(useAuthStore.getState().user?.email).toBe('updated@test.com')
    })

    it('does not update user when Firestore doc does not exist', async () => {
      const fbUser = makeFirebaseUser('uid-refresh2')
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, { email: 'keep@test.com', isActive: true })
      )

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)

      const userBefore = useAuthStore.getState().user

      ;(getDoc as Mock).mockResolvedValueOnce(makeFirestoreDoc(false))

      await act(async () => {
        await useAuthStore.getState().refreshUser()
      })

      // User should remain unchanged
      expect(useAuthStore.getState().user?.email).toBe(userBefore?.email)
    })
  })

  // ── refreshFirebaseUser ──────────────────────────────────────────────────

  describe('refreshFirebaseUser', () => {
    it('returns null when no current user', async () => {
      mockAuth.currentUser = null
      let result: unknown
      await act(async () => {
        result = await useAuthStore.getState().refreshFirebaseUser()
      })
      expect(result).toBeNull()
    })

    it('reloads the current user and updates firebaseUser in the store', async () => {
      const mockCurrentUser = {
        uid: 'uid-refresh',
        email: 'test@test.com',
        reload: vi.fn().mockResolvedValue(undefined),
      }
      mockAuth.currentUser = mockCurrentUser

      let result: unknown
      await act(async () => {
        result = await useAuthStore.getState().refreshFirebaseUser()
      })

      expect(mockCurrentUser.reload).toHaveBeenCalledOnce()
      // After reload, auth.currentUser is read again
      expect(result).toBe(mockCurrentUser)
      expect(useAuthStore.getState().firebaseUser).toBe(mockCurrentUser)
    })
  })

  // ── setUser ──────────────────────────────────────────────────────────────

  describe('setUser', () => {
    it('sets user to the provided value', () => {
      const mockUser = {
        id: 'user-1',
        email: 'test@test.com',
        createdAt: new Date(),
        updatedAt: new Date(),
        isActive: true,
        isPhoneVerified: false,
        isIdentityVerified: false,
        isVerifiedRealtor: false,
        claimsThisMonth: 0,
        claimMonth: '2026-09',
      }
      act(() => {
        useAuthStore.getState().setUser(mockUser as import('@/types/user').User)
      })
      expect(useAuthStore.getState().user).toBe(mockUser)
    })

    it('sets user to null', () => {
      act(() => {
        useAuthStore.getState().setUser(null)
      })
      expect(useAuthStore.getState().user).toBeNull()
    })
  })

  // ── parseTimestamp (via firestoreDocToUser) ──────────────────────────────

  describe('parseTimestamp (indirectly tested through initialize)', () => {
    it('parses a string date for createdAt', async () => {
      const fbUser = makeFirebaseUser('uid-ts')
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, {
          email: 'ts@test.com',
          isActive: true,
          createdAt: '2026-01-15T10:00:00Z',
        })
      )

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)

      const state = useAuthStore.getState()
      expect(state.user?.createdAt).toBeInstanceOf(Date)
      expect(state.user?.createdAt.getFullYear()).toBe(2026)
    })

    it('converts Firestore Timestamp object for createdAt', async () => {
      const expectedDate = new Date('2026-03-10T08:00:00Z')
      const fbUser = makeFirebaseUser('uid-ts2')
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, {
          email: 'ts2@test.com',
          isActive: true,
          createdAt: { toDate: () => expectedDate },
        })
      )

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)

      expect(useAuthStore.getState().user?.createdAt).toEqual(expectedDate)
    })

    it('falls back to new Date() when createdAt is an unexpected type (e.g. number)', async () => {
      // Exercises line 27 of authStore.ts: the final `return new Date()` in parseTimestamp
      const fbUser = makeFirebaseUser('uid-ts3')
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, {
          email: 'ts3@test.com',
          isActive: true,
          createdAt: 1234567890, // number — not string, not Timestamp, not null/undefined
        })
      )

      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)

      expect(useAuthStore.getState().user?.createdAt).toBeInstanceOf(Date)
    })
  })

  // ── firestoreDocToUser — optional field branches ─────────────────────────

  describe('firestoreDocToUser optional fields (via initialize)', () => {
    async function loadUserWithData(data: Record<string, unknown>) {
      const fbUser = makeFirebaseUser('uid-opts')
      ;(getDoc as Mock).mockResolvedValueOnce(makeFirestoreDoc(true, data))
      useAuthStore.getState().initialize()
      await resolveAuthStateReady()
      await fireAuthStateChanged(fbUser)
      return useAuthStore.getState().user
    }

    it('defaults email to empty string when absent (line 40 ?? "" branch)', async () => {
      const user = await loadUserWithData({ isActive: true })
      expect(user?.email).toBe('')
    })

    it('defaults isActive to true when absent (line 57 ?? true branch)', async () => {
      const user = await loadUserWithData({ email: 'x@test.com' })
      expect(user?.isActive).toBe(true)
    })

    it('defaults isPhoneVerified to false when absent (line 58 ?? false branch)', async () => {
      const user = await loadUserWithData({ email: 'x@test.com', isActive: true })
      expect(user?.isPhoneVerified).toBe(false)
    })

    it('defaults isIdentityVerified to false when absent (line 59 ?? false branch)', async () => {
      const user = await loadUserWithData({ email: 'x@test.com', isActive: true })
      expect(user?.isIdentityVerified).toBe(false)
    })

    it('parses identityVerifiedAt when present (line 60 true branch)', async () => {
      const expectedDate = new Date('2026-06-01T00:00:00Z')
      const user = await loadUserWithData({
        email: 'x@test.com', isActive: true,
        identityVerifiedAt: { toDate: () => expectedDate },
      })
      expect(user?.identityVerifiedAt).toEqual(expectedDate)
    })

    it('parses realtorApplicationDate when present (line 69 true branch)', async () => {
      const expectedDate = new Date('2026-05-10T00:00:00Z')
      const user = await loadUserWithData({
        email: 'x@test.com', isActive: true,
        realtorApplicationDate: { toDate: () => expectedDate },
      })
      expect(user?.realtorApplicationDate).toEqual(expectedDate)
    })

    it('populates realtorServiceZones when present (line 76 true branch)', async () => {
      const user = await loadUserWithData({
        email: 'x@test.com', isActive: true,
        realtorServiceZones: ['Piura', 'Paita'],
      })
      expect(user?.realtorServiceZones).toEqual(['Piura', 'Paita'])
    })

    it('defaults claimMonth to current year-month when absent (line 80 ?? branch)', async () => {
      const user = await loadUserWithData({ email: 'x@test.com', isActive: true })
      const now = new Date()
      // getMonth() is 0-based — an exact match catches a missing +1
      const expected = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      expect(user?.claimMonth).toBe(expected)
    })

    it('populates contactInfo with defaults when contactInfo present but fields absent (lines 46-49)', async () => {
      const user = await loadUserWithData({
        email: 'x@test.com', isActive: true,
        contactInfo: { whatsappPhoneNumber: '999999999' },
        // countryCode and preferredContactTimeSlot omitted
      })
      expect(user?.contactInfo).not.toBeUndefined()
      expect(user?.contactInfo?.countryCode).toBe('peru')
      expect(user?.contactInfo?.preferredContactTimeSlot).toBe('anytime')
    })
  })

  // ── Reset ───────────────────────────────────────────────────────────────

  describe('reset', () => {
    it('clears all state and unsubscribes', async () => {
      useAuthStore.getState().initialize()
      await resolveAuthStateReady()

      const fbUser = makeFirebaseUser('uid-123')
      ;(getDoc as Mock).mockResolvedValueOnce(
        makeFirestoreDoc(true, { email: 'test@test.com', isActive: true })
      )
      await fireAuthStateChanged(fbUser)

      // Verify user is set
      expect(useAuthStore.getState().firebaseUser).toBe(fbUser)

      useAuthStore.getState().reset()

      const state = useAuthStore.getState()
      expect(state.firebaseUser).toBeNull()
      expect(state.user).toBeNull()
      expect(state.isLoading).toBe(false)
      expect(state.isInitialized).toBe(false)
      expect(state._unsubscribe).toBeNull()
    })
  })
})

// Hostile review 2026-11-02, item 1b — ADR-035's open follow-up. An email
// account whose profile was never saved (offline at the moment of sign-up)
// was stuck: every name save failed. Signing in now repairs it, the way
// Google and Apple already do, and the setup steps continue.
describe('authStore — a missing profile is repaired at sign-in', () => {
  beforeEach(() => {
    useAuthStore.getState().reset()
    mockRepair.mockReset()
    accountCreation.end()
    mockAuth.authStateReady.mockImplementation(() => new Promise<void>((resolve) => {
      authStateReadyResolve = resolve
    }))
    ;(getDoc as Mock).mockReset()
  })

  const passwordUser = { uid: 'orphan', email: 'o@x.com', providerData: [{ providerId: 'password' }] }

  it('creates the minimal profile and continues with it', async () => {
    ;(getDoc as Mock)
      .mockResolvedValueOnce(makeFirestoreDoc(false))
      .mockResolvedValueOnce(makeFirestoreDoc(true, { email: 'o@x.com', isActive: true }))
    mockRepair.mockResolvedValue(undefined)
    useAuthStore.getState().initialize()
    await resolveAuthStateReady()
    await fireAuthStateChanged(passwordUser)
    expect(mockRepair).toHaveBeenCalledWith(passwordUser)
    expect(useAuthStore.getState().user?.id).toBe('orphan')
    expect(useAuthStore.getState().user?.name).toBeUndefined() // → the name step
  })

  it('never repairs while the sign-up itself is still saving the profile', async () => {
    accountCreation.begin()
    ;(getDoc as Mock).mockResolvedValueOnce(makeFirestoreDoc(false))
    useAuthStore.getState().initialize()
    await resolveAuthStateReady()
    await fireAuthStateChanged(passwordUser)
    expect(mockRepair).not.toHaveBeenCalled()
    expect(useAuthStore.getState().user).toBeNull()
    accountCreation.end()
  })

  it('a failed repair leaves the person signed in without a profile, as before', async () => {
    ;(getDoc as Mock).mockResolvedValueOnce(makeFirestoreDoc(false))
    mockRepair.mockRejectedValue({ code: 'permission-denied' })
    useAuthStore.getState().initialize()
    await resolveAuthStateReady()
    await fireAuthStateChanged(passwordUser)
    expect(useAuthStore.getState().user).toBeNull()
    expect(useAuthStore.getState().isInitialized).toBe(true)
  })
})

// Clickwrap (2026-12-12): a Google/Apple sign-in with no account exists only
// while the terms sheet is open. Left behind by a reload or a closed tab, it
// is signed out: nothing was accepted, so there is no account.
describe('authStore — a new Google/Apple sign-in left without the terms', () => {
  // This file runs without a browser; the other-tab note needs storage.
  function memoryStorage() {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
  }
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage())
    vi.stubGlobal('sessionStorage', memoryStorage())
    useAuthStore.getState().reset()
    mockRepair.mockReset()
    mockSignOut.mockClear()
    accountCreation.end()
    mockAuth.authStateReady.mockImplementation(() => new Promise<void>((resolve) => {
      authStateReadyResolve = resolve
    }))
    ;(getDoc as Mock).mockReset()
  })

  const googleUser = { uid: 'g1', email: 'g@x.com', providerData: [{ providerId: 'google.com' }] }

  it('is signed out, and never given a profile', async () => {
    ;(getDoc as Mock).mockResolvedValue(makeFirestoreDoc(false))
    useAuthStore.getState().initialize()
    await resolveAuthStateReady()
    await fireAuthStateChanged(googleUser)
    expect(mockSignOut).toHaveBeenCalledOnce()
    expect(mockRepair).not.toHaveBeenCalled()
  })

  it('is left alone while the terms sheet is open for it', async () => {
    accountCreation.begin()
    ;(getDoc as Mock).mockResolvedValue(makeFirestoreDoc(false))
    useAuthStore.getState().initialize()
    await resolveAuthStateReady()
    await fireAuthStateChanged(googleUser)
    expect(mockSignOut).not.toHaveBeenCalled()
    accountCreation.end()
  })

  it('an email account with no profile is still repaired, not signed out', async () => {
    ;(getDoc as Mock).mockResolvedValue(makeFirestoreDoc(false))
    mockRepair.mockResolvedValue(undefined)
    useAuthStore.getState().initialize()
    await resolveAuthStateReady()
    await fireAuthStateChanged({ uid: 'e1', email: 'e@x.com', providerData: [{ providerId: 'password' }] })
    expect(mockSignOut).not.toHaveBeenCalled()
    expect(mockRepair).toHaveBeenCalled()
  })

  it('is left alone while ANOTHER tab has its terms sheet open (hostile review)', async () => {
    localStorage.setItem('oqupa_account_creation', JSON.stringify({ tab: 'other-tab', at: Date.now() }))
    ;(getDoc as Mock).mockResolvedValue(makeFirestoreDoc(false))
    useAuthStore.getState().initialize()
    await resolveAuthStateReady()
    await fireAuthStateChanged(googleUser)
    expect(mockSignOut).not.toHaveBeenCalled()
    localStorage.removeItem('oqupa_account_creation')
  })

  it('a note from a tab closed long ago does not protect it', async () => {
    localStorage.setItem('oqupa_account_creation', JSON.stringify({ tab: 'other-tab', at: Date.now() - 16 * 60 * 1000 }))
    ;(getDoc as Mock).mockResolvedValue(makeFirestoreDoc(false))
    useAuthStore.getState().initialize()
    await resolveAuthStateReady()
    await fireAuthStateChanged(googleUser)
    expect(mockSignOut).toHaveBeenCalledOnce()
    localStorage.removeItem('oqupa_account_creation')
  })

  it('a Google sign-in given a password later is never "repaired" into an account (hostile review)', async () => {
    ;(getDoc as Mock).mockResolvedValue(makeFirestoreDoc(false))
    useAuthStore.getState().initialize()
    await resolveAuthStateReady()
    await fireAuthStateChanged({ uid: 'g2', email: 'g2@x.com', providerData: [{ providerId: 'google.com' }, { providerId: 'password' }] })
    expect(mockRepair).not.toHaveBeenCalled()
    // Signed out to guest, never stranded on the verify page (round 3).
    expect(mockSignOut).toHaveBeenCalledOnce()
  })

  it('an existing Google account signs in as always', async () => {
    ;(getDoc as Mock).mockResolvedValue(makeFirestoreDoc(true, { email: 'g@x.com', isActive: true }))
    useAuthStore.getState().initialize()
    await resolveAuthStateReady()
    await fireAuthStateChanged(googleUser)
    expect(mockSignOut).not.toHaveBeenCalled()
    expect(useAuthStore.getState().user?.id).toBe('g1')
  })
})

// Second review 2026-11-02, item 2: someone who leaves the "Reintentar" page
// must not stay unrepaired. ensureProfile() runs the repair on demand.
describe('authStore.ensureProfile', () => {
  beforeEach(() => {
    useAuthStore.getState().reset()
    mockRepair.mockReset()
    accountCreation.end()
    ;(getDoc as Mock).mockReset()
  })

  it('repairs a signed-in email account that has no profile', async () => {
    useAuthStore.setState({ firebaseUser: { uid: 'orphan', email: 'o@x.com', providerData: [{ providerId: 'password' }] } as never, user: null })
    ;(getDoc as Mock).mockResolvedValueOnce(makeFirestoreDoc(true, { email: 'o@x.com' }))
    mockRepair.mockResolvedValue(undefined)
    await useAuthStore.getState().ensureProfile()
    expect(mockRepair).toHaveBeenCalled()
    expect(useAuthStore.getState().user?.id).toBe('orphan')
  })

  it('does nothing while an account creation is still saving', async () => {
    accountCreation.begin()
    useAuthStore.setState({ firebaseUser: { uid: 'orphan', email: 'o@x.com', providerData: [{ providerId: 'password' }] } as never, user: null })
    await useAuthStore.getState().ensureProfile()
    expect(mockRepair).not.toHaveBeenCalled()
    accountCreation.end()
  })
})

// Team accounts never count in analytics (ADR-050, Jerson 2026-11-02).
describe('authStore — team accounts switch analytics off', () => {
  beforeEach(() => {
    useAuthStore.getState().reset()
    authStateCallback = null
    mockAuth.authStateReady.mockImplementation(() => Promise.resolve())
    ;(getDoc as Mock).mockReset()
    ;(getDoc as Mock).mockResolvedValue(makeFirestoreDoc(true, { firstName: 'X' }))
  })

  it('a team account signing in turns analytics off; signing out turns it back on', async () => {
    const { isAnalyticsSuppressed } = await import('@/lib/analyticsSuppression')
    useAuthStore.getState().initialize()
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })

    await fireAuthStateChanged({ uid: 'j', email: 'Admin@Oqupa.com' })
    expect(isAnalyticsSuppressed()).toBe(true)

    await fireAuthStateChanged(null)
    expect(isAnalyticsSuppressed()).toBe(false)

    await fireAuthStateChanged({ uid: 'v', email: 'vecina@gmail.com' })
    expect(isAnalyticsSuppressed()).toBe(false)
  })
})
