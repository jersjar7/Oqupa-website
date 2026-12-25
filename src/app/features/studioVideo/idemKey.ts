/**
 * The gateway accepts idempotency keys matching /^[A-Za-z0-9-]{16,100}$/ (functions/lib/gateway/envelope.js). Studio ids carry
 * underscores (vr_…, job_…), so a key built from one was refused as `invalid` on every try (staging 2026-12-24: the weak-photo
 * choice and «Cancelar» always failed). Same input, same key: a retry or double tap stays the same request.
 */
export function stableKey(raw: string): string {
  let k = raw.replace(/[^A-Za-z0-9-]/g, '-').slice(0, 100)
  if (k.length < 16) k = (k + '-' + '0'.repeat(16)).slice(0, 16)
  return k
}
