// The Negocio price list, one place. US$ cents, every total with IGV inside
// (ADR-077), from the PAY-01 catalogue (docs/vendors/stripe-catalogue-2026-12-21.md).
// /planes (NEG-27) and the locked Negocio pages (PRO-15) both read it, so the
// price a Gratis inmobiliaria sees there is the one on /planes. Display only:
// Stripe charges what the catalogue says.
export const NEGOCIO_CENTS = 999
export const EXTRA_ASESOR_CENTS = 299
export const ASISTENTE_CENTS = 599

/** 999 -> «US$ 9.99». */
export const usd = (cents: number): string => `US$ ${(cents / 100).toFixed(2)}`
