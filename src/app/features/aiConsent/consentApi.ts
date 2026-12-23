// IA-20 — the three calls the consent pages make to the AI server (spec 07
// §8.4). The address is fixed per Firebase project (mcpSpikeBaseUrl), never
// taken from the page's own URL, so a link cannot point the person's ID token
// at another server. Every call answers with a small tagged result; the page
// never reads an error out of a response it does not recognise.

import type { AccountInfo, Grant, OptionsAnswer } from './consentModel'

export interface RequestInfo { clientName: string; provider: string; redirectHost: string }

export type Failure = 'expired' | 'error'

async function json(r: Response): Promise<Record<string, unknown>> {
  try {
    const v = await r.json()
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Who is asking. No sign-in needed; the server shows only the name and where the answer goes. */
export async function fetchRequestInfo(base: string, req: string): Promise<{ ok: true; info: RequestInfo } | { ok: false; why: Failure }> {
  try {
    const r = await fetch(`${base}/oauth/request?req=${encodeURIComponent(req)}`)
    if (r.status === 404) return { ok: false, why: 'expired' }
    if (!r.ok) return { ok: false, why: 'error' }
    const b = await json(r)
    if (typeof b.provider !== 'string' || typeof b.redirectHost !== 'string') return { ok: false, why: 'error' }
    return { ok: true, info: { clientName: typeof b.clientName === 'string' ? b.clientName : '', provider: b.provider, redirectHost: b.redirectHost } }
  } catch {
    return { ok: false, why: 'error' }
  }
}

/** What she can choose, from the server: her accounts and, for one, the groups, modes and properties. */
export async function fetchOptions(
  base: string, req: string, idToken: string, accountKey?: string,
): Promise<{ ok: true; options: OptionsAnswer } | { ok: false; why: Failure | 'not_verified' | 'reauth' }> {
  try {
    const r = await fetch(`${base}/oauth/options`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
      body: JSON.stringify(accountKey ? { req, accountKey } : { req }),
    })
    const b = await json(r)
    if (r.ok && Array.isArray(b.accounts)) return { ok: true, options: b as unknown as OptionsAnswer }
    if (r.status === 404) return { ok: false, why: 'expired' }
    if (b.error === 'not_verified') return { ok: false, why: 'not_verified' }
    if (b.error === 'invalid_id_token') return { ok: false, why: 'reauth' }
    return { ok: false, why: 'error' }
  } catch {
    return { ok: false, why: 'error' }
  }
}

export type ConsentResult =
  | { ok: true; redirectTo: unknown }
  | { ok: false; code: 'not_verified' | 'reauth_required' | 'request_not_found' | 'acceptance_required' | 'options_changed' | 'grant' | 'error' }

export async function postConsent(
  base: string,
  body: { req: string; decision: 'allow' | 'deny'; accountKey?: string; accepted?: boolean; grant?: Grant; reconsentOf?: { id: string; grantVersion: number } },
  idToken: string,
): Promise<ConsentResult> {
  try {
    const r = await fetch(`${base}/oauth/consent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
      body: JSON.stringify(body),
    })
    const b = await json(r)
    if (r.ok) return { ok: true, redirectTo: b.redirectTo }
    switch (b.error) {
      case 'not_verified': case 'reauth_required': case 'request_not_found': case 'acceptance_required': case 'options_changed':
        return { ok: false, code: b.error }
      case 'invalid_grant': case 'grant_not_allowed': case 'grant_empty': case 'wrong_account':
        return { ok: false, code: 'grant' }
      default:
        return { ok: false, code: 'error' }
    }
  } catch {
    return { ok: false, code: 'error' }
  }
}

export type { AccountInfo }
