// STU-WEB-REQ — «Comprar créditos» opened from «Revisa tu video» and the way back (concept w-sb2-comprar, w-sb2-v-comprado).
// The page is opened as /app/estudio/comprar?pedido=<requestId>&faltan=<n>. Stripe returns to /app/estudio/comprar?compra=…&pago=…
// (fixed on the server), so the request id is kept for the trip in sessionStorage; with it, the return goes straight back to the
// video's options with the same strip. Storage may be blocked: then the person simply lands on Comprar créditos as before.
const KEY = 'oqupa.estudio.pedido'
export const REQUEST_ID = /^[A-Za-z0-9_-]{1,200}$/

export const optionsPath = (requestId: string): string => `/app/estudio/video/${requestId}/opciones`
export const buyPath = (requestId: string, missing: number | null): string => `/app/estudio/comprar?pedido=${requestId}${missing && missing > 0 ? `&faltan=${missing}` : ''}`

export function rememberRequest(requestId: string): void {
  try { sessionStorage.setItem(KEY, requestId) } catch { /* the return then lands on Comprar créditos */ }
}
export function rememberedRequest(): string | null {
  try { const v = sessionStorage.getItem(KEY); return v && REQUEST_ID.test(v) ? v : null } catch { return null }
}
export function forgetRequest(): void {
  try { sessionStorage.removeItem(KEY) } catch { /* nothing to forget */ }
}

/** The smallest package that covers what is missing; none covering it -> the biggest; nothing missing -> null (the page's own default). */
export function packageFor<P extends { id: string; credits: number }>(packages: P[], missing: number | null): P | null {
  if (!missing || missing <= 0 || packages.length === 0) return null
  const sorted = [...packages].sort((a, b) => a.credits - b.credits)
  return sorted.find((p) => p.credits >= missing) ?? sorted[sorted.length - 1]!
}

// What she ticked on «Revisa tu video», kept for the trip to Comprar créditos and back (per request, this tab only).
const PICKS = (requestId: string) => `oqupa.estudio.picks.${requestId}`
export function savePicks(requestId: string, picks: unknown): void {
  try { sessionStorage.setItem(PICKS(requestId), JSON.stringify(picks)) } catch { /* the server keeps them too, once quoted */ }
}
export function loadPicks(requestId: string): unknown {
  try { const v = sessionStorage.getItem(PICKS(requestId)); return v ? JSON.parse(v) : null } catch { return null }
}
