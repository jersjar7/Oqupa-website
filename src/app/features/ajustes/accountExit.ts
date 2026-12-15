// DISC-11: a deliberate exit (Cerrar sesión, Eliminar la cuenta) is on its
// way to its own page. While it is, a signed-in-only page must not send the
// person to the sign-in page as the session ends under it. The router may
// draw the old page once more after the session ends and before the new
// address takes over, so the mark lasts a few seconds rather than until a
// call returns; a failed exit clears it at once.
const HOLD_MS = 5000
let since = 0

export const accountExit = {
  start: () => { since = Date.now() },
  failed: () => { since = 0 },
  active: () => since > 0 && Date.now() - since < HOLD_MS,
}
