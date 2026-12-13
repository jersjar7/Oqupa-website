// PUB-16 — "Ninguno por ahora" only closes the banner on Mis propiedades: no
// server write, nobody is told, the offers stay. It is remembered in this
// browser, per listing, as the set of offers it was closed on (dismissKey), so
// a new asesor offering opens the banner again. Storage can be missing or
// throw (private window, blocked site data); then the banner simply shows.
const PREFIX = 'oqupa.asesores.ninguno.'

export function readNinguno(listingId: string): string | null {
  try {
    return localStorage.getItem(PREFIX + listingId)
  } catch {
    return null
  }
}

export function writeNinguno(listingId: string, key: string): void {
  try {
    localStorage.setItem(PREFIX + listingId, key)
  } catch {
    /* the banner shows again next time; nothing else depends on it */
  }
}
