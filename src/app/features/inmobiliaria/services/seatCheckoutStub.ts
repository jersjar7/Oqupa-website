// WAITS ON PAY-01 (the Stripe catalogue) and PAY-02 (the Negocio subscription).
//
// «AGREGAR 1 LUGAR Y SUMARLO» (a place more on Negocio) and «ACTIVAR NEGOCIO Y
// SUMARLO» (a Gratis inmobiliaria) must open Stripe's secure page and, once
// the payment is confirmed by the webhook, accept the asesor. None of that
// exists on the server yet, so this is the ONE seam the screens call.
//
// It is a stub: it never talks to Stripe and never charges anything. It is
// switched OFF (`seatCheckout`, absent = off). Off, or with this stub still in
// place, it answers a refusal and the page shows the usual «No pudimos
// completar esto». When PAY-02 ships, replace the body with the callable that
// returns Stripe's Checkout URL (success URL: sumarUrl(asesor, '&listo=1')),
// and switch `seatCheckout` on on staging first (Stripe test mode only).
import { FAILED, type Refusal } from './membershipService'

export const SEAT_CHECKOUT_SWITCH = 'seatCheckout'

export type SeatCheckoutKind = 'add-place' | 'activate-negocio'

export type SeatCheckoutResult = { ok: true; url: string } | Refusal

export async function startSeatCheckout(_o: { inmId: string; asesorUid: string; kind: SeatCheckoutKind }): Promise<SeatCheckoutResult> {
  return { ok: false, thrown: false, code: 'unavailable', reason: 'pay_01_missing', message: FAILED, extra: {} }
}
