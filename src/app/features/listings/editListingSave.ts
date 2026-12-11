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
export const EDIT_PARTLY_SAVED = 'La descripción se guardó, pero el resto no. Intenta de nuevo.'

/** What the person was looking at when they opened the edit: the gateway's stale-edit check. */
export interface EditExpected {
  /** The listing's `version` (missing = 0, as on the server). */
  version: number
  /** The description as stored (not text = '', as on the server). */
  description: string
  /** The contact note already on the listing (`contactNotes`), if any. */
  contactNotes: string | null
}

export function expectedFromListing(listing: { version?: unknown; description?: unknown; contactNotes?: unknown }): EditExpected {
  return {
    version: Number.isInteger(listing.version) ? (listing.version as number) : 0,
    description: typeof listing.description === 'string' ? listing.description : '',
    contactNotes: typeof listing.contactNotes === 'string' ? listing.contactNotes : null,
  }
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
  | { kind: 'refused'; code: string; message: string }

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
 * description is still exactly what the person loaded, the request is sent
 * once more with the fresh version and a new key. Anything else stays stale.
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
  let answer = await ask(expected, idempotencyKey)
  if (!answer.ok && answer.code === 'stale' && refresh && newKey) {
    let fresh: EditExpected | null = null
    try {
      fresh = await refresh()
    } catch {
      fresh = null
    }
    if (fresh && fresh.description === expected.description && fresh.version !== expected.version
        && send.trim() !== fresh.description.trim()) {
      used = { ...fresh }
      answer = await ask(used, newKey())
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
  return { kind: 'refused', code: answer.code, message: answer.message || EDIT_SAVE_FAILED }
}
