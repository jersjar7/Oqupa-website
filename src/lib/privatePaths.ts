// NEG-05 — addresses that are keys. An owner report lives at
// oqupa.com/informe/<reportId>, and that id is all anyone needs to read it
// (platform spec 04 §4.1). So the address must never leave the browser: not to
// Google Analytics or Meta (both record the page address), and not into the
// attribution a later published listing carries.

const PRIVATE = /^\/informe\/[^/]+/

/** True on a page whose address is a key. */
export function isPrivatePath(pathname: string): boolean {
  return PRIVATE.test(pathname)
}

/** The address with the key taken out: '/informe/<id>' → '/informe'. */
export function redactPrivatePath(pathname: string): string {
  return isPrivatePath(pathname) ? '/informe' : pathname
}
