import { forgetAllInviteLinks } from '@/app/features/inmobiliaria/lib/teamWords'
import { confirmAppleBeforeDeletion } from '@/app/features/ajustes/appleRevoke'
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  signInWithEmailLink,
  isSignInWithEmailLink,
  fetchSignInMethodsForEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  applyActionCode,
  checkActionCode,
  RecaptchaVerifier,
  PhoneAuthProvider,
  signInWithCredential,
  linkWithCredential,
  updatePassword,
  OAuthProvider,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  browserPopupRedirectResolver,
  updatePhoneNumber,
  getAdditionalUserInfo,
  verifyBeforeUpdateEmail,
  reauthenticateWithCredential,
  EmailAuthProvider,
  type UserCredential,
  type User,
  updateProfile,
} from 'firebase/auth'
import {
  doc,
  setDoc,
  updateDoc,
  serverTimestamp,
  getDoc,
  getDocFromServer,
} from 'firebase/firestore'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { auth, db } from '@/lib/firebase'
import { AnalyticsLogger } from '@/lib/analytics'
import { signupAttribution, type SignupDoor } from '@/lib/attribution'
import { createProfileIfAbsent } from '@/lib/profileRepair'
import { releaseCollidedPhone } from '@/lib/phoneRelease'
import { clearPendingEmailChange } from '@/lib/emailChange'
import { requestServerAccountEmail } from '@/lib/accountEmails'
import { normalizePersonName } from '@/lib/personName'
import { TermsRequiredError, termsAcceptanceFields } from '@/lib/termsAcceptance'
import { accountCreation } from '@/lib/accountCreation'
import { clearRedirectMarker, markRedirectStarted, redirectMarked } from '@/lib/redirectSignIn'
import { getDraftAccount, setDraftAccount, useListingFormStore } from '@/stores/listingFormStore'
import { noteDeliberateSignOut, noteSignedInAccount } from '@/lib/returnPath'

/**
 * Creates a new account's user document. If the security rules refuse it, the
 * one part a visitor can influence — the signupAttribution block, built from
 * URL campaign labels — is dropped and the write tried once more: a crafted
 * link must never cost someone their account (A12b hostile review). Any other
 * failure propagates unchanged.
 */
/**
 * ADR-060: the Firebase sign-in profile carries a copy of the name, filled by
 * Google or Apple as the provider holds it ("pedro guerrero"). It follows the
 * saved, capitalized name. Best effort — never fails a sign-in or a save.
 */
async function syncAuthDisplayName(user: User, saved: string) {
  if (!saved || user.displayName === saved) return
  try {
    await updateProfile(user, { displayName: saved })
  } catch {
    // The account record is the name that counts; the server copies it on.
  }
}

async function createUserDocument(uid: string, data: Record<string, unknown>) {
  try {
    await setDoc(doc(db, 'users', uid), data)
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code
    if (code !== 'permission-denied' || !('signupAttribution' in data)) throw error
    const { signupAttribution: _dropped, ...rest } = data
    await setDoc(doc(db, 'users', uid), rest)
  }
}

/**
 * The attribution block, only for a sign-in Firebase reports as brand new. A
 * missing profile on an older account (an app user's first web sign-in) is
 * not a sign-up and must not be counted as one (A12b review round 2).
 */
function newAccountAttribution(credential: UserCredential, door: SignupDoor) {
  return getAdditionalUserInfo(credential)?.isNewUser
    ? { signupAttribution: signupAttribution(door) }
    : {}
}

function newEmailProfile(email: string | null, attribution?: ReturnType<typeof signupAttribution>) {
  const now = new Date()
  const claimMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  return {
    email,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    isActive: true,
    isPhoneVerified: false,
    isIdentityVerified: false,
    isVerifiedRealtor: false,
    claimsThisMonth: 0,
    claimMonth,
    authProvider: 'password',
    // Where this account came from — write-once in the rules (A12b).
    ...(attribution ? { signupAttribution: attribution } : {}),
  }
}

// Store for phone verification flow
let recaptchaVerifier: RecaptchaVerifier | null = null

/**
 * Clickwrap (2026-12-12): a Google/Apple sign-in that found no account, held
 * until the person accepts the terms (finishNewSocialAccount) or does not
 * (abandonNewSocialAccount). One at a time; a new sign-in replaces it.
 */
let pendingSocial: { credential: UserCredential; door: SignupDoor; providerId: 'google.com' | 'apple.com' } | null = null

function socialProfile(credential: UserCredential, door: SignupDoor, providerId: string) {
  const user = credential.user
  const now = new Date()
  const claimMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  return {
    email: user.email,
    // The provider already knows the name — the pipeline then skips the
    // name step, as the approved path says (hostile review, 2026-08-26).
    // Saved capitalized (ADR-060).
    ...(normalizePersonName(user.displayName) ? { name: normalizePersonName(user.displayName) } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    isActive: true,
    isPhoneVerified: false,
    isIdentityVerified: false,
    isVerifiedRealtor: false,
    claimsThisMonth: 0,
    claimMonth,
    authProvider: providerId,
    // Where this account came from — write-once in the rules (A12b).
    ...newAccountAttribution(credential, door),
    ...termsAcceptanceFields(),
  }
}

/**
 * True only when the server says there is no profile. While the terms sheet
 * was open another tab or device may have finished this same sign-up, or a
 * failed save may have landed after all: then the sign-in belongs to a real
 * account and must never be deleted (hostile review 2026-12-12, round 2). A
 * read that fails counts as "may exist".
 */
async function profileSurelyAbsent(uid: string): Promise<boolean> {
  try {
    return !(await getDocFromServer(doc(db, 'users', uid))).exists()
  } catch {
    return false
  }
}

/**
 * Signs in with Google or Apple. An existing account signs in as always. No
 * account yet: with the terms accepted it is created; without, nothing is
 * written, the sign-in is held, and TermsRequiredError is thrown so the page
 * can ask (the "Iniciar sesión" door's terms sheet).
 */
async function socialSignIn(
  provider: GoogleAuthProvider | OAuthProvider,
  door: 'google' | 'apple',
  providerId: 'google.com' | 'apple.com',
  termsAccepted: boolean,
) {
  pendingSocial = null
  const credential = await signInWithPopup(auth, provider, browserPopupRedirectResolver)
  return finishSocialCredential(credential, door, providerId, termsAccepted)
}

/**
 * What follows a Google/Apple sign-in, whether it came back from the popup or
 * from the redirect (VAR-04): an existing account signs in, a new one is
 * created only with the terms accepted, otherwise it is held.
 */
async function finishSocialCredential(
  credential: UserCredential,
  door: 'google' | 'apple',
  providerId: 'google.com' | 'apple.com',
  termsAccepted: boolean,
) {
  const user = credential.user
  const existingDoc = await getDoc(doc(db, 'users', user.uid))
  if (!existingDoc.exists()) {
    if (!termsAccepted) {
      pendingSocial = { credential, door, providerId }
      throw new TermsRequiredError(door, user.email)
    }
    await createUserDocument(user.uid, socialProfile(credential, door, providerId))
    await syncAuthDisplayName(user, normalizePersonName(user.displayName))
  }
  AnalyticsLogger.loginCompleted(door)
  return user
}

export const authService = {
  async registerWithEmailAndPassword(
    email: string,
    password: string,
    { termsAccepted = false }: { termsAccepted?: boolean } = {},
  ) {
    // Clickwrap (2026-12-12): no account without the ticked box — refused
    // before anything is created.
    if (!termsAccepted) throw new TermsRequiredError('email', email)
    const credential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    )
    const user = credential.user

    // Create Firestore user document. A failure here leaves an account with
    // no profile; it is marked so the page can stay and retry
    // (saveNewEmailProfile), hostile review 2026-11-02 item 1a.
    const attribution = signupAttribution('email')
    try {
      await createUserDocument(user.uid, { ...newEmailProfile(user.email, attribution), ...termsAcceptanceFields() })
    } catch (error) {
      throw Object.assign(error as object, { profileSaveFailed: true })
    }

    AnalyticsLogger.registrationCompleted({
      campaign: attribution.lastCampaign ?? attribution.firstCampaign ?? null,
      refListingId: attribution.refListingId ?? null,
    })
    return user
  },

  async loginWithEmailAndPassword(email: string, password: string) {
    const credential = await signInWithEmailAndPassword(auth, email, password)
    AnalyticsLogger.loginCompleted('email')
    return credential.user
  },

  async logout() {
    // A change of email waiting for its link belongs to this session only
    // (hostile review 2026-10-24, finding 5).
    clearPendingEmailChange()
    // NEG-17: invitation links an admin kept for COPIAR ENLACE leave with her.
    forgetAllInviteLinks()
    // A deliberate sign-out (Salir, "Usar otra cuenta") drops the publishing
    // draft: the next person on this computer must not inherit its photos,
    // address or ids (hostile review of the wizard fixes, #1). A session that
    // ends by itself does not come through here, so it keeps the draft for
    // the same account.
    const account = getDraftAccount()
    useListingFormStore.getState().discardDraft()
    // Nor is the page they left a place to send the next sign-in back to.
    noteDeliberateSignOut()
    try {
      await signOut(auth)
    } catch (err) {
      // Still signed in: what they type next is still theirs (third review #5).
      setDraftAccount(account)
      noteSignedInAccount(account)
      throw err
    }
  },

  /**
   * Ends a session that has already stopped working (the publish was refused
   * because the sign-in ended), WITHOUT dropping the draft: the same account
   * signs back in and finds it (draftOwnerWatch drops it for anyone else).
   */
  async endStaleSession() {
    clearPendingEmailChange()
    await signOut(auth)
  },

  // Sends Firebase's verifyEmail action link to the currently signed-in user.
  // The action handler lives at /app/auth/set-password (mode=verifyEmail);
  // SetPasswordPage applies the code and shows the success screen.
  // PUB-11: our server sends it first ("Confirma tu correo en Oqupa", link on
  // /confirmar, same page); when it does not take the request (its switch is
  // off), Firebase's email goes out exactly as before.
  async sendEmailVerificationToCurrentUser() {
    const user = auth.currentUser
    if (!user) throw new Error('No authenticated user')
    if (await requestServerAccountEmail('verifyEmail')) return
    // DEV is always true in vitest; production URL branch is unreachable in tests
    /* v8 ignore start */
    const url = import.meta.env.DEV
      ? 'http://localhost:5173/app/verify'
      : 'https://oqupa.com/app/verify'
    /* v8 ignore stop */
    await sendEmailVerification(user, { url, handleCodeInApp: false })
  },

  // After the email link is clicked the browser keeps its previous ID token —
  // with email_verified:false — for up to an hour, and the security rules
  // read that claim. Forcing a refresh makes the new state effective at once.
  async refreshSession() {
    const user = auth.currentUser
    if (!user) return
    await user.getIdToken(true)
  },

  // Re-fetches the auth user from the server so a freshly verified email
  // (verified in another tab/device) flips emailVerified locally without
  // requiring a sign-out/sign-in.
  async reloadCurrentFirebaseUser() {
    const user = auth.currentUser
    if (!user) return null
    await user.reload()
    return auth.currentUser
  },

  // "¿No es tu correo? Cámbialo" (email sign-up fix, step 2). The link goes to
  // the NEW address; opening it switches and confirms the email and signs this
  // session out (measured on staging 2026-10-24). Firebase may want a recent
  // sign-in first — then the caller asks for the password and passes it here.
  async requestEmailChange(newEmail: string, password?: string) {
    const user = auth.currentUser
    if (!user) throw new Error('No authenticated user')
    if (password) {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', password))
      // PUB-11: the server checks how recent the sign-in is from the ID token.
      await user.getIdToken(true)
    }
    // PUB-11: our server sends "Confirma tu nuevo correo" when its switch is on.
    if (await requestServerAccountEmail('emailChange', { newEmail: newEmail.trim() })) return
    /* v8 ignore start */
    const url = import.meta.env.DEV
      ? 'http://localhost:5173/app/login?correo=1'
      : `${window.location.origin}/app/login?correo=1`
    /* v8 ignore stop */
    await verifyBeforeUpdateEmail(user, newEmail.trim(), { url, handleCodeInApp: false })
  },

  // The link page's half. An account still signed in on this browser under the
  // old address has just been revoked by the change; signing it out here keeps
  // this tab from acting on a dead session.
  async applyEmailChangeCode(oobCode: string): Promise<{ newEmail: string; previousEmail: string }> {
    const info = await checkActionCode(auth, oobCode)
    // PUB-11 review r3 #1: only an email-change code. An undo code sent to the
    // old (maybe mistyped, maybe a stranger's) address must never be applied
    // by editing it into this mode.
    if (info.operation && info.operation !== 'VERIFY_AND_CHANGE_EMAIL') {
      throw Object.assign(new Error('auth/invalid-action-code'), { code: 'auth/invalid-action-code' })
    }
    const newEmail = info.data.email ?? ''
    const previousEmail = info.data.previousEmail ?? ''
    await applyActionCode(auth, oobCode)
    const current = auth.currentUser?.email?.toLowerCase()
    if (current && (current === previousEmail.toLowerCase() || current === newEmail.toLowerCase())) {
      try {
        await signOut(auth)
      } catch {
        // The session is already dead; nothing more to do.
      }
    }
    return { newEmail, previousEmail }
  },

  // PUB-11: our server sends "Restablece tu contraseña" when its switch is on
  // (and, like Firebase, says nothing about whether the address has an account).
  async requestPasswordReset(email: string) {
    if (await requestServerAccountEmail('passwordReset', { email })) return
    await sendPasswordResetEmail(auth, email)
  },

  // Auth migration helpers (magic-link → password). See AUTH-MIGRATION-PLAN.md.

  async getSignInMethods(email: string): Promise<string[]> {
    return fetchSignInMethodsForEmail(auth, email)
  },

  async sendPasswordSetupEmail(email: string) {
    // DEV is always true in vitest; production URL branch is unreachable in tests
    /* v8 ignore start */
    const url = import.meta.env.DEV
      ? 'http://localhost:5173/app/auth/set-password'
      : 'https://oqupa.com/app/auth/set-password'
    /* v8 ignore stop */
    await sendPasswordResetEmail(auth, email, {
      url,
      handleCodeInApp: true,
    })
  },

  async verifySetPasswordCode(oobCode: string): Promise<string> {
    return verifyPasswordResetCode(auth, oobCode)
  },

  // Email verification — invoked when the action link arrives with
  // mode=verifyEmail (sent by Firebase Auth's sendEmailVerification()).
  // checkActionCode resolves the email and confirms the code is for the
  // verifyEmail operation; applyActionCode actually flips the
  // emailVerified flag on the Firebase Auth user.
  async checkEmailVerificationCode(oobCode: string): Promise<string> {
    const info = await checkActionCode(auth, oobCode)
    // PUB-11 review r2 #4: only an email-confirmation code is applied here.
    // An undo-email-change code sent to the old (maybe mistyped) address must
    // never come in through /confirmar or mode=verifyEmail.
    if (info.operation && info.operation !== 'VERIFY_EMAIL') {
      throw Object.assign(new Error('auth/invalid-action-code'), { code: 'auth/invalid-action-code' })
    }
    return info.data.email ?? ''
  },

  async applyEmailVerificationCode(oobCode: string): Promise<void> {
    await applyActionCode(auth, oobCode)
  },

  async confirmSetPassword(oobCode: string, newPassword: string, email: string) {
    await confirmPasswordReset(auth, oobCode, newPassword)
    const credential = await signInWithEmailAndPassword(auth, email, newPassword)
    const user = credential.user
    // Use dot-path to stamp only passwordSetAt without clobbering server-side
    // stamps (announcedAt, reminderSentAt, finalNoticeSentAt).
    // ONB-02 hostile review #2: the password is changed and she is signed in
    // by now; a profile that cannot take the stamp (never saved at sign-up)
    // must not turn that into a failure — her steps save the profile.
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        authProvider: 'password',
        'migrationState.passwordSetAt': serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    } catch {
      // Stamp only; nothing reads it to let her in.
    }
    AnalyticsLogger.loginCompleted('passwordMigration')
    return user
  },

  /** Saves the name capitalized (ADR-060) and returns it as saved. */
  async updateUserName(uid: string, name: string): Promise<string> {
    const saved = normalizePersonName(name)
    await updateDoc(doc(db, 'users', uid), {
      name: saved,
      updatedAt: serverTimestamp(),
    })
    const current = auth.currentUser
    if (current && current.uid === uid) await syncAuthDisplayName(current, saved)
    return saved
  },

  async updateUserContactInfo(
    uid: string,
    contactInfo: {
      whatsappPhoneNumber: string
      countryCode: string
      preferredContactTimeSlot: string
      additionalContactNotes?: string
    }
  ) {
    await updateDoc(doc(db, 'users', uid), {
      contactInfo,
      updatedAt: serverTimestamp(),
    })
  },

  /**
   * Retries saving the profile of the account just created (see above).
   * Create-only: if the first save landed after all, it is done — never
   * rewritten (second review 2026-11-02, item 4).
   */
  async saveNewEmailProfile() {
    const user = auth.currentUser
    if (!user) throw new Error('No authenticated user')
    // Only ever after registerWithEmailAndPassword, which required the
    // ticked box: the retry records the same acceptance.
    await createProfileIfAbsent(
      user.uid,
      { ...newEmailProfile(user.email), ...termsAcceptanceFields() },
      signupAttribution('email'),
    )
  },

  async changePassword(newPassword: string) {
    const user = auth.currentUser
    if (!user) throw new Error('No authenticated user')
    await updatePassword(user, newPassword)
  },

  /**
   * "Cambiar contraseña" in Mi perfil (ADR-046 #13), as the app does it: the
   * current password is proved first, so a session left open on a shared
   * computer cannot be used to take the account, and Firebase never answers
   * requires-recent-login.
   */
  async changePasswordWithCurrent(currentPassword: string, newPassword: string) {
    const user = auth.currentUser
    if (!user) throw new Error('No authenticated user')
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', currentPassword))
    await updatePassword(user, newPassword)
  },

  // Phone verification flow
  initializeRecaptcha(containerId: string) {
    if (recaptchaVerifier) {
      recaptchaVerifier.clear()
    }
    recaptchaVerifier = new RecaptchaVerifier(auth, containerId, {
      size: 'invisible',
    })
    return recaptchaVerifier
  },

  async sendPhoneVerificationCode(phoneNumber: string) {
    if (!recaptchaVerifier) {
      throw new Error('Recaptcha not initialized')
    }

    const provider = new PhoneAuthProvider(auth)
    const verificationId = await provider.verifyPhoneNumber(
      phoneNumber,
      recaptchaVerifier
    )
    return verificationId
  },

  async verifyPhoneCode(verificationId: string, code: string) {
    const credential = PhoneAuthProvider.credential(verificationId, code)
    const currentUser = auth.currentUser

    if (currentUser) {
      const hasPhone = currentUser.providerData.some(
        (p) => p.providerId === 'phone'
      )
      try {
        if (hasPhone) {
          // Phone already linked — update to new number (atomic, no unlink needed)
          await updatePhoneNumber(currentUser, credential)
        } else {
          // First time linking phone to this account
          await linkWithCredential(currentUser, credential)
        }
      } catch (err) {
        // The number sits on another account. If that account is an abandoned
        // email sign-up, the server moves it here; otherwise this throws the
        // usual "already in use". docs/email-signup-fix-plan.md, step 4.
        await releaseCollidedPhone(err, {
          callRelease: (proof) =>
            httpsCallable(getFunctions(undefined, 'southamerica-east1'), 'releasePhoneFromUnfinishedAccount')(proof),
          refreshSession: async () => {
            await currentUser.getIdToken(true)
            await currentUser.reload()
          },
        })
      }
    } else {
      // Sign in with phone (standalone)
      await signInWithCredential(auth, credential)
    }

    // Mint a token that carries the phone.
    //
    // Linking updates the ACCOUNT at once, but the browser keeps the token it
    // already holds — without the phone_number claim — for up to an hour, and
    // security rules can read only the claim, never the account. Without this
    // refresh, someone who verifies their number and immediately publishes is
    // refused by a rule that cannot yet see the phone they just linked. The
    // email step has done the same since 6a, for the same reason.
    //
    // Swallowed on failure: the phone IS linked, and throwing here would send
    // a verified person back to the SMS step. The claim catches up on its own.
    try {
      await auth.currentUser?.getIdToken(true)
    } catch {
      // Intentionally ignored — see above.
    }

    // Update Firestore
    await authService.markPhoneVerified()
  },

  /**
   * The profile's half of a confirmed phone: its flag, and the account turned
   * on. Its own step so a failure here, after the number is already linked,
   * can be finished without a new SMS code (DISC-11 review round 2).
   */
  async markPhoneVerified() {
    if (!auth.currentUser) return
    await updateDoc(doc(db, 'users', auth.currentUser.uid), {
      isPhoneVerified: true,
      // The app creates email accounts inactive until this step and treats
      // inactive as unable to publish or contact; finishing here must turn
      // it on too (app hostile review 2026-10-24, finding 1).
      isActive: true,
      updatedAt: serverTimestamp(),
    })
  },

  /** The number Firebase holds on the signed-in account, if any. */
  linkedPhone(): string | null {
    return auth.currentUser?.phoneNumber ?? null
  },

  /**
   * Whether the signed-in account no longer exists on the server — asked
   * when a deletion's answer never arrived (DISC-11 review round 2). Only a
   * definite answer counts; a network failure is "not gone".
   */
  async accountGone(): Promise<boolean> {
    const user = auth.currentUser
    if (!user) return false
    try {
      await user.reload()
      return false
    } catch (err) {
      const code = (err as { code?: unknown } | null)?.code
      // Only "no such account": an expired session or a disabled account still
      // exists (review round 3, #4).
      return code === 'auth/user-not-found'
    }
  },

  // Magic-link send was retired as part of the password-first migration.
  // `isSignInLink` + `completeMagicLinkSignIn` remain so inbox-aged magic
  // links can still complete until the cleanup PR at T+35.

  isSignInLink(url: string) {
    return isSignInWithEmailLink(auth, url)
  },

  async completeMagicLinkSignIn(email: string, url: string) {
    // Held, in every tab, so the store's profile repair cannot give a brand
    // new link sign-in a profile (with no acceptance) while it is being
    // undone below (clickwrap hostile review 2026-12-12, item 3).
    accountCreation.begin()
    try {
      const credential = await signInWithEmailLink(auth, email, url)
      const user = credential.user

      // Clickwrap (2026-12-12): an old sign-in link never creates an account
      // — that needs the ticked box on "Crea tu cuenta". A brand-new sign-in
      // is undone; an existing account with no profile is left to the repair
      // paths, as before this link existed.
      const existingDoc = await getDoc(doc(db, 'users', user.uid))
      if (!existingDoc.exists() && getAdditionalUserInfo(credential)?.isNewUser) {
        try {
          await user.delete()
        } catch {
          // Signing out below still leaves no account in use.
        }
        await signOut(auth)
        localStorage.removeItem('oqupa_signInEmail')
        throw new TermsRequiredError('email', user.email)
      }

      localStorage.removeItem('oqupa_signInEmail')
      AnalyticsLogger.loginCompleted('emailLink')
      return user
    } finally {
      accountCreation.end()
    }
  },

  async signInWithApple({ termsAccepted = false }: { termsAccepted?: boolean } = {}) {
    const provider = new OAuthProvider('apple.com')
    provider.addScope('email')
    provider.addScope('name')
    return socialSignIn(provider, 'apple', 'apple.com', termsAccepted)
  },

  async signInWithGoogle({ termsAccepted = false }: { termsAccepted?: boolean } = {}) {
    const provider = new GoogleAuthProvider()
    // Always let the person pick: signing out of Oqupa leaves the browser
    // signed in to Google, and without the chooser "Usar otra cuenta" would
    // return them to the account they were leaving (review 2026-10-24).
    provider.setCustomParameters({ prompt: 'select_account' })
    return socialSignIn(provider, 'google', 'google.com', termsAccepted)
  },

  /**
   * VAR-04: Google by redirect (the phone page's way: popups are blocked or
   * lost on phones). The page leaves for Google and comes back; the marker
   * tells the returning page to finish (completeGoogleRedirect). Resolves only
   * if the redirect could not start.
   */
  async startGoogleRedirect() {
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })
    pendingSocial = null
    markRedirectStarted()
    await signInWithRedirect(auth, provider, browserPopupRedirectResolver)
  },

  /**
   * VAR-04: finishes a Google redirect on the page it returned to. Null when
   * nothing came back (a page opened normally). Throws what the popup would:
   * TermsRequiredError for a new account that has not accepted the terms yet.
   */
  async completeGoogleRedirect({ termsAccepted = false }: { termsAccepted?: boolean } = {}) {
    try {
      const credential = await getRedirectResult(auth, browserPopupRedirectResolver)
      if (!credential) return null
      return await finishSocialCredential(credential, 'google', 'google.com', termsAccepted)
    } finally {
      clearRedirectMarker()
    }
  },

  /** Whether this page was opened by coming back from a sign-in redirect. */
  redirectReturning() {
    return redirectMarked()
  },

  /** Whether a Google/Apple sign-in is held, waiting for the terms. */
  hasPendingSocialAccount() {
    return pendingSocial !== null && auth.currentUser?.uid === pendingSocial.credential.user.uid
  },

  /**
   * The person ticked the box in the terms sheet: create the held account,
   * recording the acceptance. Refuses if nothing is held, or the browser is
   * now signed in as someone else (another tab).
   */
  async finishNewSocialAccount() {
    const held = pendingSocial
    const user = held?.credential.user
    if (!held || !user || auth.currentUser?.uid !== user.uid) {
      // Not ours any more (another tab changed the sign-in): nothing to undo.
      pendingSocial = null
      throw new Error('Tu inicio de sesión terminó. Inténtalo de nuevo.')
    }
    // Kept held until the profile is saved: if saving fails the page calls
    // abandonNewSocialAccount(), which undoes the sign-in (hostile review
    // 2026-12-12, item 4).
    // Create-only (never over a profile another tab saved meanwhile); a
    // refused attribution block is dropped, as at every sign-up.
    const { signupAttribution: attribution, ...profile } = socialProfile(held.credential, held.door, held.providerId) as Record<string, unknown>
    await createProfileIfAbsent(user.uid, profile, attribution as Record<string, string> | undefined)
    pendingSocial = null
    await syncAuthDisplayName(user, normalizePersonName(user.displayName))
    AnalyticsLogger.loginCompleted(held.door)
    return user
  },

  /**
   * The person closed the terms sheet: nothing is created. A sign-in that
   * Firebase created just now is deleted; an older one is only signed out.
   */
  async abandonNewSocialAccount() {
    const held = pendingSocial
    pendingSocial = null
    if (!held) return
    const user = held.credential.user
    if (auth.currentUser?.uid !== user.uid) return
    if (getAdditionalUserInfo(held.credential)?.isNewUser && (await profileSurelyAbsent(user.uid))) {
      try {
        await user.delete()
      } catch {
        // Signed out below either way.
      }
    }
    await signOut(auth)
  },

  /**
   * ACC-17e: an Apple-signed-in account is asked by Apple again and its Apple
   * token revoked, before deleteAccount. Call it straight from the press.
   */
  confirmAppleBeforeDeletion(opts?: { skipApple?: boolean }) {
    return confirmAppleBeforeDeletion(opts)
  },

  /**
   * ACC-12: `inmobiliariaExit` is the titular's choice ({heirUid} or
   * {close: true}). A hand-over to someone who is not an administrador waits
   * up to 7 days: then nothing is deleted yet, she stays signed in, and the
   * answer is `{status: 'scheduled', deleteAt}`.
   */
  async deleteAccount(inmobiliariaExit?: { heirUid: string } | { close: true }): Promise<{ status: 'deleted' } | { status: 'scheduled'; deleteAt: number }> {
    const functions = getFunctions(undefined, 'southamerica-east1')
    // The function may run up to 120 s; the default 70 s wait would report a
    // deletion that then finishes (DISC-11 review round 2).
    const deleteUserAccount = httpsCallable<Record<string, unknown>, Record<string, unknown> | null>(functions, 'deleteUserAccount', { timeout: 130_000 })
    // An older server answers nothing at all: that is a finished deletion.
    const data = (await deleteUserAccount(inmobiliariaExit ? { inmobiliariaExit } : {}))?.data
    if (data?.status === 'scheduled' && typeof data.deleteAt === 'number') {
      return { status: 'scheduled', deleteAt: data.deleteAt }
    }
    clearPendingEmailChange()
    // A deleted account's publishing draft goes with it, and no tab keeps a
    // way back for it (second hostile review #4).
    useListingFormStore.getState().discardDraft()
    noteDeliberateSignOut()
    await signOut(auth)
    return { status: 'deleted' }
  },

  cleanupRecaptcha() {
    if (recaptchaVerifier) {
      recaptchaVerifier.clear()
      recaptchaVerifier = null
    }
  },
}
