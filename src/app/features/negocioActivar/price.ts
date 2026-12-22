// NEG-28 — the Negocio price on the review step. US$ cents, the whole total with IGV inside (ADR-077):
// US$ 9.99 for the first asesor + US$ 2.99 for each one more (docs/vendors/stripe-catalogue-2026-12-21.md).
// Display only: Stripe charges its own Prices; the callable takes the number of extra asesores.
export const BASE_CENTS = 999
export const EXTRA_CENTS = 299
export const MIN_SEATS = 1
/** The server's ceiling: 200 places, the first asesor included. */
export const MAX_SEATS = 200

export const totalCents = (seats: number): number => BASE_CENTS + (seats - 1) * EXTRA_CENTS

export const usdText = (cents: number): string => `US$ ${(cents / 100).toFixed(2)}`

export const seatsLine = (seats: number): string => `${seats} ${seats === 1 ? 'asesor' : 'asesores'} · oportunidades y analítica`

export const clampSeats = (n: number): number => (Number.isFinite(n) ? Math.min(MAX_SEATS, Math.max(MIN_SEATS, Math.trunc(n))) : MIN_SEATS)
