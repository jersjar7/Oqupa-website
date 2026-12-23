// PUB-03/PUB-04 (website half) — saving an edit with the command gateway.
//
// When the server's `commandGateway` switch is on (config/capabilities, the
// same document the gateway reads), the description goes through `runCommand`
// (`listing.update`, oqupa/functions/lib/gateway/commands/listing-update.js),
// so Actividad records it "desde la web" and it can be undone. The gateway
// accepts only the description today; every other field keeps the direct
// write. Switch off (production) — the save is exactly what it was.
//
// Order matters: the gateway goes FIRST, before any photo upload or direct
// write. A refusal ("Alguien cambió esto…", too short, too many requests)
// then leaves the listing exactly as it was. And the direct write never
// carries the description when the gateway is in use: one change, one way.

/** The server switch (config/capabilities.switches) the gateway itself reads. */
export const COMMAND_GATEWAY_SWITCH = 'commandGateway'

/** A save whose answer was lost, or one the server did not explain. */
export const EDIT_SAVE_FAILED = 'Error al guardar. Intenta de nuevo.'

/** The description was saved through the gateway, then the rest of the save failed. */
export const EDIT_PARTLY_SAVED = 'La descripción se guardó, pero el resto no.'

/** What the person was looking at when they opened the edit: the gateway's stale-edit check. */
export interface EditExpected {
  /** The listing's `version` (missing = 0, as on the server). */
  version: number
  /** The description as stored (not text = '', as on the server). */
  description: string
  /** The contact note already on the listing (`contactNotes`), if any. */
  contactNotes: string | null
  /**
   * Everything else this form writes, as loaded (listing + property). Present
   * only when both documents were read. A version-only `stale` is resent
   * only when this still matches: then the bump was the server's own
   * bookkeeping, not someone else's change the direct write would undo.
   */
  fingerprint?: string
  /**
   * The inmobiliaria the listing belongs to (FIX-COMPANY-EDIT). Such a listing
   * and its property take no direct write: the whole edit goes through the
   * gateway (`listing.editDetails`).
   */
  inmId?: string
}

const LISTING_CONTENT = ['description', 'price', 'operationType', 'role', 'media', 'showExactLocation', 'contactNotes'] as const
const PROPERTY_CONTENT = ['propertyType', 'operationType', 'rentalDurationType', 'specs', 'location', 'currentPrice', 'media', 'normalizedAddress'] as const

/** JSON with object keys sorted and undefined dropped, so equal content compares equal. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v instanceof Date) return JSON.stringify(v.toISOString())
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(',')}}`
  }
  return JSON.stringify(v === undefined ? null : v)
}

function pick(doc: object, keys: readonly string[]): Record<string, unknown> {
  const d = doc as Record<string, unknown>
  return Object.fromEntries(keys.map((k) => [k, d[k]]))
}

export function editFingerprint(listing: object, property: object): string {
  return stable({ listing: pick(listing, LISTING_CONTENT), property: pick(property, PROPERTY_CONTENT) })
}

export function expectedFromListing(
  listing: { version?: unknown; description?: unknown; contactNotes?: unknown; inmId?: unknown },
  property?: object | null,
): EditExpected {
  const out: EditExpected = {
    version: Number.isInteger(listing.version) ? (listing.version as number) : 0,
    description: typeof listing.description === 'string' ? listing.description : '',
    contactNotes: typeof listing.contactNotes === 'string' ? listing.contactNotes : null,
  }
  if (property) out.fingerprint = editFingerprint(listing, property)
  if (typeof listing.inmId === 'string' && listing.inmId) out.inmId = listing.inmId
  return out
}

/**
 * The description to send through the gateway, or null: the switch is off,
 * nothing is known about the loaded listing, or the text did not change.
 * Spaces at the ends do not count, on either side: the server trims what it
 * is sent, so an older text saved with a trailing space, left untouched, must
 * not turn into a "change" that only trims it.
 */
export function descriptionToSend(description: string, expected: EditExpected | null, gatewayOn: boolean): string | null {
  if (!gatewayOn || !expected) return null
  return description.trim() === expected.description.trim() ? null : description
}

type ContactLike = { additionalContactNotes?: unknown } | null | undefined

/**
 * The listing fields for the direct write.
 *
 * Gateway not used: exactly today's fields. Gateway used: never the
 * description; and the profile's contact block only when it carries a note
 * the listing does not have yet. The server strips that block off every
 * listing at once (ADR-015 Phase 5) and keeps only a non-blank note, so
 * writing it otherwise changes nothing — except that the write then shows up
 * in Actividad as an edit "desde una versión anterior de la app".
 */
export function directListingFields<T extends { description?: unknown; contactInfo?: ContactLike }>(
  fields: T,
  { gatewayUsed, expected }: { gatewayUsed: boolean; expected: EditExpected | null },
): Partial<T> {
  if (!gatewayUsed) return fields
  const { description: _description, contactInfo, ...rest } = fields
  const rawNote = contactInfo?.additionalContactNotes
  const note = typeof rawNote === 'string' ? rawNote.trim() : ''
  const newNote = note !== '' && note !== (expected?.contactNotes ?? '').trim()
  return (newNote ? { ...rest, contactInfo } : rest) as Partial<T>
}

export type GatewayAnswer = { ok: true; version: number } | { ok: false; code: string; message: string }

export type FirstStep =
  | { kind: 'proceed'; gatewayUsed: boolean; applied?: { version: number; description: string; expected: EditExpected } }
  | {
      kind: 'refused'
      code: string
      message: string
      /** The request last sent (key and the values it carried), so a lost answer is retried as itself. */
      sent?: { key: string; expected: EditExpected }
    }

/**
 * Step one of a save: the description through the gateway, when there is one
 * to send. `not_available` means the switch went off a moment ago and the
 * server wrote nothing at all (spec 10 §1), so today's direct write takes
 * over. Every other refusal — and a lost answer — stops the save.
 *
 * `stale` where only the version moved: the listing's version also goes up
 * on its own after a direct write (the server's backstop records it a moment
 * later), so a person who saves price + description and edits again soon can
 * be holding a version that is just behind. When `refresh` shows the
 * description AND everything else this form writes are still exactly what
 * the person loaded (`fingerprint`), the request is sent once more with the
 * fresh version and a new key. Anything else stays stale.
 */
export async function sendDescriptionFirst({
  send, gatewayOn, expected, call, idempotencyKey, refresh, newKey,
}: {
  send: string | null
  gatewayOn: boolean
  expected: EditExpected | null
  call: (req: { description: string; expectedVersion: number; expectedDescription: string; idempotencyKey: string }) => Promise<GatewayAnswer>
  idempotencyKey?: string
  /** Reads the listing again (fresh from the server). */
  refresh?: () => Promise<EditExpected | null>
  /** A new request key, for the one resend after a version-only `stale`. */
  newKey?: () => string
}): Promise<FirstStep> {
  if (send === null || !expected) return { kind: 'proceed', gatewayUsed: gatewayOn && !!expected }
  if (!idempotencyKey) throw new Error('sendDescriptionFirst: a request key is required to send')
  const ask = (exp: EditExpected, key: string) => call({
    description: send,
    expectedVersion: exp.version,
    expectedDescription: exp.description,
    idempotencyKey: key,
  })
  let used = expected
  let usedKey = idempotencyKey
  let answer = await ask(expected, idempotencyKey)
  if (!answer.ok && answer.code === 'stale' && refresh && newKey) {
    let fresh: EditExpected | null = null
    try {
      fresh = await refresh()
    } catch {
      fresh = null
    }
    if (fresh && fresh.description === expected.description && fresh.version !== expected.version
        && expected.fingerprint !== undefined && fresh.fingerprint === expected.fingerprint
        && send.trim() !== fresh.description.trim()) {
      used = { ...fresh }
      usedKey = newKey()
      answer = await ask(used, usedKey)
    }
  }
  if (answer.ok) {
    return {
      kind: 'proceed',
      gatewayUsed: true,
      applied: { version: answer.version, description: send.trim(), expected: used },
    }
  }
  if (answer.code === 'not_available') return { kind: 'proceed', gatewayUsed: false }
  return { kind: 'refused', code: answer.code, message: answer.message || EDIT_SAVE_FAILED, sent: { key: usedKey, expected: used } }
}
