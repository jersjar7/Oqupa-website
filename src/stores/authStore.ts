import { create } from 'zustand'
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth'
import { applyAnalyticsAccount } from '@/lib/analyticsSuppression'
import { doc, getDoc, updateDoc, serverTimestamp, type Timestamp } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import type { User } from '@/types/user'
import { profileEmailToSync } from '@/lib/emailChange'
import type { ContactTimeSlot, SupportedCountryCode } from '@/types/enums'
import { accountCreation } from '@/lib/accountCreation'
import { repairMissingProfile } from '@/lib/profileRepair'

interface AuthState {
  firebaseUser: FirebaseUser | null
  user: User | null
  isLoading: boolean
  isInitialized: boolean
  _unsubscribe: (() => void) | null
  initialize: () => void
  refreshUser: () => Promise<void>
  refreshFirebaseUser: () => Promise<FirebaseUser | null>
  /** Repairs a signed-in email account with no profile (second review item 2). */
  ensureProfile: () => Promise<void>
  setUser: (user: User | null) => void
  reset: () => void
}

function parseTimestamp(value: unknown): Date {
  if (!value) return new Date()
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    return (value as Timestamp).toDate()
  }
  if (typeof value === 'string') return new Date(value)
  return new Date()
}

function firestoreDocToUser(
  uid: string,
  data: Record<string, unknown>
): User {
  const contactData = data['contactInfo'] as
    | Record<string, unknown>
    | undefined

  return {
    id: uid,
    email: (data['email'] as string) ?? '',
    name: data['name'] as string | undefined,
    contactInfo: contactData
      ? {
          whatsappPhoneNumber: contactData['whatsappPhoneNumber'] as string,
          countryCode:
            (contactData['countryCode'] as SupportedCountryCode) ?? 'peru',
          preferredContactTimeSlot:
            (contactData['preferredContactTimeSlot'] as ContactTimeSlot) ??
            'anytime',
          additionalContactNotes: contactData[
            'additionalContactNotes'
          ] as string | undefined,
        }
      : undefined,
    createdAt: parseTimestamp(data['createdAt']),
    updatedAt: parseTimestamp(data['updatedAt']),
    isActive: (data['isActive'] as boolean) ?? true,
    isPhoneVerified: (data['isPhoneVerified'] as boolean) ?? false,
    isIdentityVerified: (data['isIdentityVerified'] as boolean) ?? false,
    identityVerifiedAt: data['identityVerifiedAt']
      ? parseTimestamp(data['identityVerifiedAt'])
      : undefined,
    photoUrl: data['photoUrl'] as string | undefined,
    photoKey: typeof data['photoKey'] === 'string' && data['photoKey'] ? (data['photoKey'] as string) : undefined,
    authProvider: data['authProvider'] as string | undefined,
    isVerifiedRealtor: (data['isVerifiedRealtor'] as boolean) ?? false,
    realtorApplicationStatus: data['realtorApplicationStatus'] as
      | User['realtorApplicationStatus']
      | undefined,
    realtorApplicationDate: data['realtorApplicationDate']
      ? parseTimestamp(data['realtorApplicationDate'])
      : undefined,
    realtorBusinessName: data['realtorBusinessName'] as string | undefined,
    realtorYearsExperience: data['realtorYearsExperience'] as
      | number
      | undefined,
    realtorServiceZones: data['realtorServiceZones']
      ? (data['realtorServiceZones'] as string[])
      : undefined,
    claimsThisMonth: (data['claimsThisMonth'] as number) ?? 0,
    claimMonth:
      (data['claimMonth'] as string) ??
      `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
  }
}

/**
 * A Google/Apple-only sign-in with no profile that no page is creating: what
 * a reload in the middle of the terms sheet leaves behind.
 */
function heldForTerms(firebaseUser: FirebaseUser): boolean {
  if (accountCreation.isInFlight() || accountCreation.isInFlightElsewhere()) return false
  const providers = (firebaseUser.providerData ?? []).map((p) => p.providerId)
  // Any Google/Apple sign-in with no profile — also one that later got a
  // password through "¿Olvidaste tu contraseña?", which the repair refuses
  // and would otherwise strand on the verify page (hostile review round 3).
  return providers.some((id) => id === 'google.com' || id === 'apple.com')
}

/** Repairs a missing profile when allowed; true if it ran without error. */
async function tryRepair(firebaseUser: FirebaseUser): Promise<boolean> {
  if (accountCreation.isInFlight() || accountCreation.isInFlightElsewhere()) return false
  const providers = (firebaseUser.providerData ?? []).map((p) => p.providerId)
  if (!providers.includes('password')) return false
  // Clickwrap hostile review 2026-12-12: a Google/Apple sign-in that never
  // accepted the terms, given a password later by "¿Olvidaste tu
  // contraseña?", is not a failed email sign-up — no profile without the
  // acceptance. Signing in with Google shows the terms step.
  if (providers.some((id) => id === 'google.com' || id === 'apple.com')) return false
  try {
    await repairMissingProfile(firebaseUser)
    return true
  } catch {
    return false
  }
}

// jsdom always has BroadcastChannel; null branch guards against non-browser environments
/* v8 ignore start */
const authChannel = typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('oqupa-auth')
  : null
/* v8 ignore stop */

export const useAuthStore = create<AuthState>((set, get) => ({
  firebaseUser: null,
  user: null,
  isLoading: true,
  isInitialized: false,
  _unsubscribe: null,

  initialize: () => {
    // Prevent double-initialization
    if (get()._unsubscribe) return

    // Wait for Firebase to resolve persisted session from IndexedDB
    // before listening. This prevents a premature null callback.
    auth.authStateReady().then(() => {
      const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
        // Team accounts never count in analytics (ADR-050). First, before any
        // await, so nothing this sign-in triggers is measured.
        applyAnalyticsAccount(firebaseUser?.email ?? null)
        if (firebaseUser) {
          set({ firebaseUser, isLoading: true })
          try {
            let userDoc = await getDoc(doc(db, 'users', firebaseUser.uid))
            // An email account with no profile (its sign-up could not save
            // one): create the minimal profile now and let the setup steps
            // continue, as Google and Apple sign-in already do. Never while
            // the sign-up itself is still saving it. Hostile review
            // 2026-11-02, item 1b. A refused repair leaves things as before.
            if (!userDoc.exists() && (await tryRepair(firebaseUser))) {
              userDoc = await getDoc(doc(db, 'users', firebaseUser.uid))
            }
            if (userDoc.exists()) {
              let user = firestoreDocToUser(
                firebaseUser.uid,
                userDoc.data() as Record<string, unknown>
              )
              // The sign-in email changed ("Cámbialo"): the profile's copy,
              // where receipts and notices go, follows it. Never blocks.
              const newEmail = profileEmailToSync({
                authEmail: firebaseUser.email,
                emailVerified: Boolean(firebaseUser.emailVerified),
                profileEmail: user.email,
              })
              if (newEmail) {
                user = { ...user, email: newEmail }
                updateDoc(doc(db, 'users', firebaseUser.uid), {
                  email: newEmail,
                  updatedAt: serverTimestamp(),
                }).catch(() => {})
              }
              set({ user, isLoading: false, isInitialized: true })
            } else if (heldForTerms(firebaseUser)) {
              // Clickwrap (2026-12-12): a Google/Apple sign-in with no
              // account, and no terms sheet open for it (the page was
              // reloaded or closed mid-sheet). Nothing was accepted, so no
              // account: back to guest, as the app does. Signing in again
              // shows the terms step.
              await signOut(auth).catch(() => {})
              return
            } else {
              // Firebase Auth user exists but no Firestore doc yet
              // (mid-registration - doc will be created by authService)
              set({
                user: null,
                isLoading: false,
                isInitialized: true,
              })
            }
          } catch {
            set({ user: null, isLoading: false, isInitialized: true })
          }
        } else {
          set({
            firebaseUser: null,
            user: null,
            isLoading: false,
            isInitialized: true,
          })
          authChannel?.postMessage({ type: 'logout' })
        }
      })

      authChannel?.addEventListener('message', (event) => {
        if (event.data?.type === 'logout') {
          auth.authStateReady().then(() => {
            if (!auth.currentUser) {
              set({
                firebaseUser: null,
                user: null,
                isLoading: false,
                isInitialized: true,
              })
            }
          })
        }
      })

      set({ _unsubscribe: unsubscribe })
    })
  },

  ensureProfile: async () => {
    const { firebaseUser, user } = get()
    if (!firebaseUser || user) return
    if (!(await tryRepair(firebaseUser))) return
    const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid))
    if (userDoc.exists()) {
      set({ user: firestoreDocToUser(firebaseUser.uid, userDoc.data() as Record<string, unknown>) })
    }
  },

  refreshUser: async () => {
    const { firebaseUser } = get()
    if (!firebaseUser) return

    const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid))
    if (userDoc.exists()) {
      const user = firestoreDocToUser(
        firebaseUser.uid,
        userDoc.data() as Record<string, unknown>
      )
      set({ user })
    }
  },

  // Re-fetches the Firebase auth user from the server. Needed after the
  // email-verification action link is opened in another tab/device — without
  // the reload, emailVerified stays cached as false in this session.
  refreshFirebaseUser: async () => {
    const current = auth.currentUser
    if (!current) return null
    await current.reload()
    const refreshed = auth.currentUser
    set({ firebaseUser: refreshed })
    return refreshed
  },

  setUser: (user) => set({ user }),

  reset: () => {
    const { _unsubscribe } = get()
    _unsubscribe?.()
    set({
      firebaseUser: null,
      user: null,
      isLoading: false,
      isInitialized: false,
      _unsubscribe: null,
    })
  },
}))
