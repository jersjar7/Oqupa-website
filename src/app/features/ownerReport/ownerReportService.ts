// NEG-05 — the two callables the owner report page uses (oqupa functions
// index.js: ownerReportPage, ownerReportOpen). Neither needs an account; App
// Check is not enforced on them (ADR-019).

import { httpsCallable } from 'firebase/functions'
import { auth, functions } from '@/lib/firebase'
import type { OpenAnswer, OpenRequest, OwnerReportAnswer } from './types'

/** The page's data. Counts nothing. */
export async function fetchOwnerReport(reportId: string): Promise<OwnerReportAnswer> {
  const call = httpsCallable<{ reportId: string }, OwnerReportAnswer>(functions, 'ownerReportPage')
  const res = await call({ reportId })
  return res.data
}

/**
 * One open, which the server may or may not count. Waits until the saved
 * sign-in is restored, so a signed-in sender (or team account) is known to the
 * server and never counted as a stranger.
 */
export async function recordOwnerReportOpen(req: OpenRequest): Promise<OpenAnswer> {
  try {
    await auth?.authStateReady?.()
  } catch {
    /* unknown sign-in: the server treats the call as a guest's */
  }
  const call = httpsCallable<OpenRequest, OpenAnswer>(functions, 'ownerReportOpen')
  const res = await call(req)
  return res.data
}
