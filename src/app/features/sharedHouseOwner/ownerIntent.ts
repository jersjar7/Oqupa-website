// PUB-41 — what she chose on D13 «Confirma que eres tú», kept in memory for this tab until Publicada reads it:
// CONTINUAR (check right after publishing) or AHORA NO (the offer waits; she confirms later from Mis propiedades).
// Keyed by the new listing's id.
const intents = new Map<string, boolean>()

export function rememberOwnerDniIntent(listingId: string, checkNow: boolean): void {
  if (listingId) intents.set(listingId, checkNow)
}

/** True when CONTINUAR was pressed for this listing. */
export function ownerDniIntentFor(listingId: string): boolean {
  return intents.get(listingId) === true
}
