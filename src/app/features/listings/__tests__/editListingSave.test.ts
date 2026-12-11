// PUB-03/PUB-04 (website half) — the edit form's description goes through the
// command gateway when the server's `commandGateway` switch is on, and the old
// direct write stays exactly as it was when it is off (production).
import { describe, it, expect, vi } from 'vitest'
import {
  COMMAND_GATEWAY_SWITCH,
  EDIT_SAVE_FAILED,
  descriptionToSend,
  directListingFields,
  editFingerprint,
  expectedFromListing,
  sendDescriptionFirst,
} from '../editListingSave'

const fields = {
  operationType: 'venta',
  description: 'Casa amplia con jardín y cochera, cerca del centro.',
  price: { amount: 1000, currency: 'PEN' },
  role: 'owner',
  media: { propertyPhotoUrls: ['a'], photoKeys: ['a'], photoBlurHashes: [''] },
  contactInfo: { whatsappPhoneNumber: '+51999', countryCode: 'peru', preferredContactTimeSlot: 'anytime', additionalContactNotes: '' },
  showExactLocation: true,
}
const expected = { version: 4, description: 'Casa amplia con jardín, cerca del centro.', contactNotes: null }

describe('the switch', () => {
  it('is the server switch the gateway itself reads', () => {
    expect(COMMAND_GATEWAY_SWITCH).toBe('commandGateway')
  })
})

describe('expectedFromListing — what the person was looking at', () => {
  it('with the property: a fingerprint of everything else the form writes, blind to key order and to counters', () => {
    const a = expectedFromListing({ version: 3, description: 'x', price: { amount: 1, currency: 'PEN' }, viewCount: 5 } as never, { specs: { a: 1, b: 2 } })
    const b = expectedFromListing({ version: 4, description: 'x', price: { currency: 'PEN', amount: 1 }, viewCount: 9 } as never, { specs: { b: 2, a: 1 } })
    const c = expectedFromListing({ version: 4, description: 'x', price: { currency: 'PEN', amount: 2 } } as never, { specs: { b: 2, a: 1 } })
    expect(a.fingerprint).toBeDefined()
    expect(a.fingerprint).toBe(b.fingerprint)
    expect(c.fingerprint).not.toBe(a.fingerprint)
  })
  it('a listing with no version is version 0, as on the server', () => {
    expect(expectedFromListing({ description: 'x' })).toEqual({ version: 0, description: 'x', contactNotes: null })
  })
  it('keeps the version, the description and the saved contact note', () => {
    expect(expectedFromListing({ version: 7, description: 'Hola', contactNotes: 'Solo tardes' }))
      .toEqual({ version: 7, description: 'Hola', contactNotes: 'Solo tardes' })
  })
  it('a description that is not text reads as empty, like the server', () => {
    expect(expectedFromListing({ version: 2, description: undefined }).description).toBe('')
  })
  it('a version that is not a whole number reads as 0', () => {
    expect(expectedFromListing({ version: 2.5 as number, description: '' }).version).toBe(0)
  })
})

describe('descriptionToSend', () => {
  it('switch off: nothing goes to the gateway', () => {
    expect(descriptionToSend('Otra descripción distinta, bastante larga.', expected, false)).toBeNull()
  })
  it('no record of what was loaded: nothing goes to the gateway', () => {
    expect(descriptionToSend('Otra descripción distinta, bastante larga.', null, true)).toBeNull()
  })
  it('switch on and the description changed: it is sent', () => {
    expect(descriptionToSend(fields.description, expected, true)).toBe(fields.description)
  })
  it('switch on and unchanged: nothing is sent (the server would refuse "No hay cambios")', () => {
    expect(descriptionToSend(expected.description, expected, true)).toBeNull()
  })
  it('spaces at the ends only are not a change (the server trims)', () => {
    expect(descriptionToSend(`  ${expected.description}  `, expected, true)).toBeNull()
  })
  it('an older text stored with a trailing space, left untouched, is not a change either', () => {
    const stored = { ...expected, description: `${expected.description} ` }
    expect(descriptionToSend(stored.description, stored, true)).toBeNull()
  })
})

describe('directListingFields', () => {
  it('gateway not used: exactly today\'s write, description and contact included', () => {
    expect(directListingFields(fields, { gatewayUsed: false, expected })).toEqual(fields)
  })

  it('gateway used: the description is never written directly (one change, one way)', () => {
    const out = directListingFields(fields, { gatewayUsed: true, expected })
    expect(out).not.toHaveProperty('description')
    expect(out).toMatchObject({ operationType: 'venta', price: fields.price, role: 'owner', media: fields.media, showExactLocation: true })
  })

  it('gateway used: the contact copy is left out when it would change nothing (the server removes it from the listing)', () => {
    expect(directListingFields(fields, { gatewayUsed: true, expected })).not.toHaveProperty('contactInfo')
  })

  it('gateway used: a new contact note still reaches the listing', () => {
    const withNote = { ...fields, contactInfo: { ...fields.contactInfo, additionalContactNotes: 'Llamar después de las 5' } }
    expect(directListingFields(withNote, { gatewayUsed: true, expected })).toHaveProperty('contactInfo', withNote.contactInfo)
  })

  it('gateway used: the same note as already saved is not sent again', () => {
    const withNote = { ...fields, contactInfo: { ...fields.contactInfo, additionalContactNotes: ' Solo tardes ' } }
    expect(directListingFields(withNote, { gatewayUsed: true, expected: { ...expected, contactNotes: 'Solo tardes' } }))
      .not.toHaveProperty('contactInfo')
  })

  it('does not change the object it was given', () => {
    const copy = structuredClone(fields)
    directListingFields(fields, { gatewayUsed: true, expected })
    expect(fields).toEqual(copy)
  })
})

describe('sendDescriptionFirst', () => {
  const key = 'k-1234567890abcdef'

  it('nothing to send: no call, and the gateway counts as used only when it is on', async () => {
    const call = vi.fn()
    await expect(sendDescriptionFirst({ send: null, gatewayOn: true, expected, call })).resolves.toEqual({ kind: 'proceed', gatewayUsed: true })
    await expect(sendDescriptionFirst({ send: null, gatewayOn: false, expected, call })).resolves.toEqual({ kind: 'proceed', gatewayUsed: false })
    expect(call).not.toHaveBeenCalled()
  })

  it('sends the version and the value the person saw (the stale-edit check)', async () => {
    const call = vi.fn().mockResolvedValue({ ok: true, version: 5 })
    await sendDescriptionFirst({ send: fields.description, gatewayOn: true, expected, call, idempotencyKey: key })
    expect(call).toHaveBeenCalledTimes(1)
    expect(call).toHaveBeenCalledWith({
      description: fields.description,
      expectedVersion: 4,
      expectedDescription: expected.description,
      idempotencyKey: key,
    })
  })

  it('applied: go on, and remember the new version and text for a retry', async () => {
    const call = vi.fn().mockResolvedValue({ ok: true, version: 5 })
    await expect(sendDescriptionFirst({ send: `  ${fields.description} `, gatewayOn: true, expected, call, idempotencyKey: key })).resolves.toEqual({
      kind: 'proceed',
      gatewayUsed: true,
      applied: { version: 5, description: fields.description, expected },
    })
  })

  describe('stale because only the version moved (the backstop bumps it after a direct write)', () => {
    const STALE = { ok: false as const, code: 'stale', message: 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.' }
    const fp = editFingerprint({ description: expected.description, price: { amount: 1, currency: 'PEN' } }, { specs: { bedroomCount: 2 } })
    const loaded = { ...expected, fingerprint: fp }

    it('same description on the server: sent once more with the fresh version and a NEW key', async () => {
      const call = vi.fn().mockResolvedValueOnce(STALE).mockResolvedValueOnce({ ok: true, version: 7 })
      const fresh = { ...loaded, version: 6 }
      const out = await sendDescriptionFirst({
        send: fields.description, gatewayOn: true, expected: loaded, call, idempotencyKey: key,
        refresh: async () => fresh, newKey: () => 'k-new-1234567890abcd',
      })
      expect(call).toHaveBeenCalledTimes(2)
      expect(call.mock.calls[1]![0]).toEqual({
        description: fields.description, expectedVersion: 6, expectedDescription: expected.description, idempotencyKey: 'k-new-1234567890abcd',
      })
      expect(out).toEqual({ kind: 'proceed', gatewayUsed: true, applied: { version: 7, description: fields.description, expected: fresh } })
    })

    it('someone really changed the description: stays stale, no second send', async () => {
      const call = vi.fn().mockResolvedValue(STALE)
      const out = await sendDescriptionFirst({
        send: fields.description, gatewayOn: true, expected, call, idempotencyKey: key,
        refresh: async () => ({ ...loaded, version: 6, description: 'Otra persona escribió esto.' }), newKey: () => 'k-new-1234567890abcd',
      })
      expect(call).toHaveBeenCalledTimes(1)
      expect(out).toMatchObject({ kind: 'refused', code: 'stale' })
    })

    it('the resend is refused stale again: stale, never a third send', async () => {
      const call = vi.fn().mockResolvedValue(STALE)
      const out = await sendDescriptionFirst({
        send: fields.description, gatewayOn: true, expected: loaded, call, idempotencyKey: key,
        refresh: async () => ({ ...loaded, version: 6 }), newKey: () => 'k-new-1234567890abcd',
      })
      expect(call).toHaveBeenCalledTimes(2)
      expect(out).toMatchObject({ kind: 'refused', code: 'stale' })
    })

    it('someone changed another field (price, specs…): stays stale — the direct write would undo it', async () => {
      const call = vi.fn().mockResolvedValue(STALE)
      const other = editFingerprint({ description: expected.description, price: { amount: 2, currency: 'PEN' } }, { specs: { bedroomCount: 2 } })
      const out = await sendDescriptionFirst({
        send: fields.description, gatewayOn: true, expected: loaded, call, idempotencyKey: key,
        refresh: async () => ({ ...loaded, version: 6, fingerprint: other }), newKey: () => 'k-new-1234567890abcd',
      })
      expect(call).toHaveBeenCalledTimes(1)
      expect(out).toMatchObject({ kind: 'refused', code: 'stale' })
    })

    it('nothing known about the other fields (no fingerprint): stays stale', async () => {
      const call = vi.fn().mockResolvedValue(STALE)
      const out = await sendDescriptionFirst({
        send: fields.description, gatewayOn: true, expected, call, idempotencyKey: key,
        refresh: async () => ({ ...expected, version: 6 }), newKey: () => 'k-new-1234567890abcd',
      })
      expect(call).toHaveBeenCalledTimes(1)
      expect(out).toMatchObject({ kind: 'refused', code: 'stale' })
    })

    it('the resend\'s answer is lost: the refusal names the resend\'s key and fresh values, for the retry', async () => {
      const call = vi.fn().mockResolvedValueOnce(STALE).mockResolvedValueOnce({ ok: false, code: 'error', message: EDIT_SAVE_FAILED })
      const out = await sendDescriptionFirst({
        send: fields.description, gatewayOn: true, expected: loaded, call, idempotencyKey: key,
        refresh: async () => ({ ...loaded, version: 6 }), newKey: () => 'k-new-1234567890abcd',
      })
      expect(out).toEqual({ kind: 'refused', code: 'error', message: EDIT_SAVE_FAILED, sent: { key: 'k-new-1234567890abcd', expected: { ...loaded, version: 6 } } })
    })

    it('the listing cannot be read again: stale', async () => {
      const call = vi.fn().mockResolvedValue(STALE)
      const out = await sendDescriptionFirst({
        send: fields.description, gatewayOn: true, expected: loaded, call, idempotencyKey: key,
        refresh: async () => { throw new Error('offline') }, newKey: () => 'k-new-1234567890abcd',
      })
      expect(call).toHaveBeenCalledTimes(1)
      expect(out).toMatchObject({ kind: 'refused', code: 'stale' })
    })
  })

  it('switched off a moment ago (not_available): nothing was written, so today\'s direct write takes over', async () => {
    const call = vi.fn().mockResolvedValue({ ok: false, code: 'not_available', message: 'Esto todavía no está disponible.' })
    await expect(sendDescriptionFirst({ send: fields.description, gatewayOn: true, expected, call, idempotencyKey: key }))
      .resolves.toEqual({ kind: 'proceed', gatewayUsed: false })
  })

  it('stale: refused with the server\'s sentence, nothing else to write', async () => {
    const message = 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.'
    const call = vi.fn().mockResolvedValue({ ok: false, code: 'stale', message })
    await expect(sendDescriptionFirst({ send: fields.description, gatewayOn: true, expected, call, idempotencyKey: key }))
      .resolves.toMatchObject({ kind: 'refused', code: 'stale', message })
  })

  it('any other refusal carries its sentence', async () => {
    const message = 'Escribe un poco más: la descripción necesita al menos 20 letras.'
    const call = vi.fn().mockResolvedValue({ ok: false, code: 'invalid', message })
    await expect(sendDescriptionFirst({ send: fields.description, gatewayOn: true, expected, call, idempotencyKey: key }))
      .resolves.toMatchObject({ kind: 'refused', code: 'invalid', message })
  })

  it('a lost answer is "try again", never a direct write of the same change', async () => {
    const call = vi.fn().mockResolvedValue({ ok: false, code: 'error', message: EDIT_SAVE_FAILED })
    await expect(sendDescriptionFirst({ send: fields.description, gatewayOn: true, expected, call, idempotencyKey: key }))
      .resolves.toEqual({ kind: 'refused', code: 'error', message: EDIT_SAVE_FAILED, sent: { key, expected } })
  })
})
