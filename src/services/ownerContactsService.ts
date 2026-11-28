import { getFunctions, httpsCallable, type FunctionsError } from 'firebase/functions'

/**
 * The Usuarios list in Números (ADR-063): every person with an active listing,
 * with their WhatsApp number, for Branko to phone them.
 *
 * Served ONLY by the listActiveOwnerContacts callable, which checks the caller
 * against the 'contacts' list on the server and logs every opening. Nothing is
 * read from Firestore here: users' records stay owner-only.
 */
export interface OwnerContactRow {
  name: string
  phone: string | null
  activeListings: number
  listingIds: string[]
}

export class OwnerContactsDenied extends Error {
  constructor(public readonly reason: 'no-access' | 'unavailable') {
    super(reason)
  }
}

export async function listActiveOwnerContacts(): Promise<OwnerContactRow[]> {
  const functions = getFunctions(undefined, 'southamerica-east1')
  const callable = httpsCallable<void, { rows: OwnerContactRow[] }>(functions, 'listActiveOwnerContacts')
  try {
    const result = await callable()
    return result.data.rows
  } catch (error) {
    const code = String((error as FunctionsError)?.code ?? '')
    if (code.includes('permission-denied') || code.includes('unauthenticated')) {
      throw new OwnerContactsDenied('no-access')
    }
    throw new OwnerContactsDenied('unavailable')
  }
}
