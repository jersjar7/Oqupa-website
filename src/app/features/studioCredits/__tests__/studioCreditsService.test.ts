// STU-L2 — the calls behind Comprar créditos: our words for every refusal, Stripe addresses only, nothing hard-coded.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ call: vi.fn() }))
vi.mock('firebase/functions', () => ({
  getFunctions: () => ({}),
  httpsCallable: (_f: unknown, name: string) => (data: unknown) => h.call(name, data),
}))

import { readCatalog, readMovements, readPurchase, startStudioCreditsCheckout } from '../studioCreditsService'
import { GENERIC_STUDIO_ERROR, STUDIO_MESSAGES } from '../studioCreditsWords'

const err = (reason: unknown, message = 'RAW SERVER TEXT stripe sk_test') => Object.assign(new Error(message), { details: { reason } })
const args = { packageId: 'p60', accountKey: 'u1', requestId: 'r1' }

describe('startStudioCreditsCheckout', () => {
  beforeEach(() => { h.call.mockReset() })

  it('sends the package, the account, the request id and the web client, and returns the Stripe page', async () => {
    h.call.mockResolvedValue({ data: { url: 'https://checkout.stripe.com/c/pay/cs_1', sessionId: 's', paymentId: 'pay1' } })
    expect(await startStudioCreditsCheckout(args)).toEqual({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_1', paymentId: 'pay1' })
    expect(h.call).toHaveBeenCalledWith('createStudioCreditsCheckoutSession', { ...args, client: { app: 'web' } })
  })
  it.each(['https://evil.example.com/pay', 'http://checkout.stripe.com/x', 'https://stripe.com.evil.io/x', 42, undefined])('refuses an address that is not https Stripe: %s', async (url) => {
    h.call.mockResolvedValue({ data: { url } })
    expect(await startStudioCreditsCheckout(args)).toEqual({ ok: false, reason: 'error', message: GENERIC_STUDIO_ERROR })
  })
  it.each(Object.keys(STUDIO_MESSAGES))('shows our own words for %s, never the server\'s', async (reason) => {
    h.call.mockRejectedValue(err(reason))
    const out = await startStudioCreditsCheckout(args)
    expect(out).toEqual({ ok: false, reason, message: STUDIO_MESSAGES[reason] })
    expect((out as { message: string }).message).not.toMatch(/RAW|stripe|sk_test/i)
  })
  it('says the drawn words for the main refusals', () => {
    expect(STUDIO_MESSAGES.forbidden).toBe('Solo un administrador de la inmobiliaria puede comprar créditos.')
    expect(STUDIO_MESSAGES.velocity).toBe('Por ahora no puedes comprar más créditos hoy.')
    expect(STUDIO_MESSAGES.paymentInProgress).toBe('Ya tienes un pago en proceso. Espera a que termine.')
  })
  it('falls back to the generic sentence for an unknown reason or a plain error', async () => {
    h.call.mockRejectedValue(err('somethingNew'))
    expect((await startStudioCreditsCheckout(args)).ok).toBe(false)
    h.call.mockRejectedValue(new Error('network'))
    expect(await startStudioCreditsCheckout(args)).toEqual({ ok: false, reason: 'error', message: GENERIC_STUDIO_ERROR })
  })
})

describe('reads', () => {
  beforeEach(() => { h.call.mockReset() })

  it('reads the catalog: package sizes and prices come only from the server; a missing price stays null', async () => {
    h.call.mockResolvedValue({ data: { packages: [{ id: 'a', credits: 7, priceUsdCents: null }, { id: 'b', credits: 13, priceUsdCents: 999 }, { bad: true }], balance: { total: 5, included: 3, purchased: 2, renewsAtMs: null } } })
    const out = await readCatalog('u1')
    expect(h.call).toHaveBeenCalledWith('getStudioCredits', { view: 'catalog', accountKey: 'u1', client: { app: 'web' } })
    expect(out).toEqual({ ok: true, packages: [{ id: 'a', credits: 7, priceUsdCents: null }, { id: 'b', credits: 13, priceUsdCents: 999 }], balance: { total: 5, included: 3, purchased: 2, renewsAtMs: null } })
  })
  it('reads the movements and the purchase', async () => {
    h.call.mockResolvedValue({ data: { rows: [{ id: 'm', kind: 'purchase', filter: 'buy', bucket: 'purchased', credits: 20, detail: 'Paquete de 20 créditos', atMs: 5 }], balance: { total: 1, included: 1, purchased: 0, renewsAtMs: 9 } } })
    const m = await readMovements('inm_x')
    expect(h.call).toHaveBeenCalledWith('getStudioCredits', { view: 'movements', accountKey: 'inm_x', client: { app: 'web' } })
    expect(m.ok && m.rows[0]!.credits).toBe(20)
    h.call.mockResolvedValue({ data: { status: 'done', credits: 60 } })
    expect(await readPurchase('u1', 'pay1')).toEqual({ ok: true, purchase: { status: 'done', credits: 60 } })
    expect(h.call).toHaveBeenLastCalledWith('getStudioCredits', { view: 'purchase', accountKey: 'u1', paymentId: 'pay1', client: { app: 'web' } })
  })
  it('never calls an unknown status done', async () => {
    h.call.mockResolvedValue({ data: { status: 'paid', credits: 60 } })
    expect((await readPurchase('u1', 'pay1')).ok).toBe(false)
  })
  it('maps a refused read to our words', async () => {
    h.call.mockRejectedValue(err('forbidden'))
    expect(await readMovements('u1')).toEqual({ ok: false, reason: 'forbidden', message: STUDIO_MESSAGES.forbidden })
  })
})
