import { serverTimestamp } from 'firebase/firestore'

/**
 * Clickwrap (Jerson, 2026-12-12): a new account exists only after the person
 * ticks "Acepto los Términos y la Política de privacidad de Oqupa.". The
 * users doc records when (server time) and which version of the texts. The
 * security rules accept only a published version and the server's own time
 * (Oqupa-Platform firestore.rules, freshTermsAcceptance). The app writes the
 * same two fields (oqupa terms_acceptance.dart).
 */
export const TERMS_VERSION = '2026-12-12'

export function termsAcceptanceFields() {
  return { termsAcceptedAt: serverTimestamp(), termsVersion: TERMS_VERSION }
}

/**
 * Thrown when a sign-in or sign-up would create a new account and the terms
 * were not accepted. Nothing has been created; for Google/Apple the sign-in
 * is held until finishNewSocialAccount() or abandonNewSocialAccount().
 */
export class TermsRequiredError extends Error {
  readonly provider: 'google' | 'apple' | 'email'
  readonly email: string | null
  constructor(provider: 'google' | 'apple' | 'email', email: string | null) {
    super('Para crear tu cuenta, acepta los Términos y la Política de privacidad.')
    this.name = 'TermsRequiredError'
    this.provider = provider
    this.email = email
  }
}

export function isTermsRequired(err: unknown): err is TermsRequiredError {
  return err instanceof TermsRequiredError
}
