// LST-04 — the two network steps of the personal declaration: the private
// copy into Firebase Storage (before publishing), and the callable after the
// listing is written. Firebase is imported lazily so the wizard does not pull
// the Storage SDK in for the (many) people who never see the box.
import { authorisationContentType, authorisationPath } from './listingAuthorisation'

/** Each call waits at most this long; the wizard's bar is waiting on it. */
const CALL_TIMEOUT_MS = 15_000

/**
 * Uploads the chosen copy and returns its full Storage path (the `fileKey`).
 * Throws when it could not be stored: the wizard then does not publish.
 */
export async function uploadAuthorisation({ uid, file, now = Date.now }: {
  uid: string
  file: File
  now?: () => number
}): Promise<string> {
  const contentType = authorisationContentType(file)
  if (!contentType) throw new Error('authorisation: not a PDF or a photo')
  const [{ ref, uploadBytes }, { storage }] = await Promise.all([import('firebase/storage'), import('@/lib/firebase')])
  const path = authorisationPath({ uid, name: file.name, now: now() })
  await uploadBytes(ref(storage, path), file, { contentType })
  return path
}

/**
 * Records the declaration on a listing that was just published. The listing
 * is already live, so this never throws: one failure is retried at once, a
 * second is logged (no message to the person). `{already: true}` — an
 * earlier attempt's answer was lost — counts as done.
 */
export async function declareAuthorisationAfterPublish({ listingId, fileKey }: {
  listingId: string
  fileKey?: string
}): Promise<boolean> {
  const data = fileKey ? { listingId, fileKey } : { listingId }
  let lastError: unknown = null
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('@/lib/firebase')])
      const call = httpsCallable<typeof data, { declared?: boolean; already?: boolean }>(
        functions, 'declareListingAuthorisation', { timeout: CALL_TIMEOUT_MS },
      )
      const res = await call(data)
      if (res.data?.declared === true) return true
      lastError = new Error('declareListingAuthorisation: unexpected answer')
    } catch (err) {
      lastError = err
    }
  }
  console.warn('LST-04: the authorisation could not be declared for listing', listingId, lastError)
  return false
}
