// DISC-11: a deliberate exit (Cerrar sesión, Eliminar la cuenta) is on its
// way to its own page. While it is, a signed-in-only page must not send the
// person to the sign-in page as the session ends under it. The mark holds for
// as long as the call takes, however slow (review round 1, M2), and a few
// seconds after it returns, because the router may draw the old page once
// more before the new address takes over. A failed exit clears it at once.
const HOLD_MS = 5000
let pending = false
let doneAt = 0

export const accountExit = {
  start: () => { pending = true; doneAt = 0 },
  done: () => { pending = false; doneAt = Date.now() },
  failed: () => { pending = false; doneAt = 0 },
  active: () => pending || (doneAt > 0 && Date.now() - doneAt < HOLD_MS),
}
