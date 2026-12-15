import { getFunctions, httpsCallable, FunctionsError } from 'firebase/functions'

/**
 * The seller's contact details, obtained from the server.
 *
 * WHY THIS EXISTS (ADR-015 Phase 3.4). The number used to be read straight off
 * the listing document, which is world-readable — so all 50 sellers' WhatsApp
 * numbers could be downloaded in one anonymous request, and the contact counter
 * could be bypassed by anyone skipping the app. The button's "must be signed in
 * and phone-verified" rule was decoration, because the DATA was public.
 *
 * The server now decides, resolves the number live from the user record, and
 * records the disclosure. The client no longer holds the number until it asks.
 */
export interface ListingContact {
  phone: string
  displayName: string | null
  contactRole: 'owner' | 'agent'
  counted: boolean
}

export type ContactDenialReason =
  | 'needs-login'
  /** Signed in, but the account has no saved profile. The server answers
   *  `unauthenticated` as for a visitor, with its own words ("Tu perfil no
   *  está completo…"); told apart so the person is not sent to verify a phone
   *  that cannot be saved (feature audit 2026-11-02). */
  | 'profile-incomplete'
  | 'needs-phone-verification'
  /** Our record claims a verified phone; Firebase Auth has none attached.
   *  Distinct because the person is looking at a profile that says they are
   *  verified, so "verify your phone" alone reads as a contradiction. */
  | 'needs-phone-reverification'
  | 'needs-email-verification'
  /** The LISTING has no number — nothing about the caller is wrong. */
  | 'listing-has-no-contact'
  /** LST-12: a Reservada takes no new contacts (the server's `not-found`, "está reservada"). */
  | 'listing-reserved'
  /** The listing is no longer active (sold, rented, deactivated) or gone. */
  | 'listing-not-available'
  | 'rate-limited'
  | 'unavailable'

export class ContactDenied extends Error {
  constructor(
    public readonly reason: ContactDenialReason,
    /** The server's own code without the `functions/` prefix (e.g. `aborted`),
     *  or `unknown` when the failure carried none. For analytics only
     *  (`contact_reveal_failed`, metrics plan A10) — decide on `reason`. */
    public readonly code: string = 'unknown',
  ) {
    super(reason)
    this.name = 'ContactDenied'
  }
}

export const contactService = {
  /**
   * Asks the server for the listing's contact details.
   *
   * Throws {@link ContactDenied} with a reason the UI can act on, rather than a
   * raw error — the caller needs to know whether to open the sign-in modal, the
   * verify-phone modal, or simply say it is unavailable.
   */
  async getListingContact(listingId: string): Promise<ListingContact> {
    const functions = getFunctions(undefined, 'southamerica-east1')
    const callable = httpsCallable<{ listingId: string }, ListingContact>(
      functions,
      'getListingContact',
    )

    try {
      const result = await callable({ listingId })
      return result.data
    } catch (error) {
      const code = (error as FunctionsError)?.code ?? ''
      const raw = code ? code.replace(/^functions\//, '') : 'unknown'
      // A listing that is no longer up. Matched on the server's words rather
      // than a code, so it can never be mistaken for something the caller has
      // to fix (2026-10-31: getListingContact refuses non-active listings).
      const message = String((error as { message?: unknown })?.message ?? '')
      // The server's code for it is `out-of-range` (2026-10-31).
      if (code.includes('out-of-range') || /ya no está disponible|ya no existe/i.test(message)) {
        throw new ContactDenied('listing-not-available', raw)
      }
      if (code.includes('unauthenticated')) {
        // The code alone cannot tell a visitor from an account with no saved
        // profile; the server's words can, as with "ya no existe" above.
        throw new ContactDenied(/perfil/i.test(message) ? 'profile-incomplete' : 'needs-login', raw)
      }
      if (code.includes('failed-precondition')) throw new ContactDenied('needs-phone-verification', raw)
      // The seller has no number on file. Telling the buyer to verify THEIR
      // phone was both false and a dead loop (hostile review, 2026-08-27).
      // LST-12: the same code every installed build shows as a dead end; the
      // server's words tell a Reservada apart.
      if (code.includes('not-found') && /reservad/i.test(message)) throw new ContactDenied('listing-reserved', raw)
      if (code.includes('not-found')) throw new ContactDenied('listing-has-no-contact', raw)
      // The server refuses with its own code when the email link is still
      // unclicked (phone-first pipeline, 2026-08-26).
      if (code.includes('permission-denied')) throw new ContactDenied('needs-email-verification', raw)
      // The server reserves this one for "no phone is actually attached to
      // this account". Seen on staging 2026-08-27 as a bare 409, because the
      // website had never been taught the code and fell through to the
      // generic message — on a page whose profile said "Teléfono verificado".
      if (code.includes('aborted')) throw new ContactDenied('needs-phone-reverification', raw)
      if (code.includes('resource-exhausted')) throw new ContactDenied('rate-limited', raw)
      throw new ContactDenied('unavailable', raw)
    }
  },
}
