// LST-05 / batch 4 (concept w-props-partial F38, inventory-partial I68) — what
// Propiedades says when an action on several listings went through for some
// only: how many went through, and that the rest stay ticked, each with its
// reason on its row. «Cambió mientras tanto» when the listing changed after
// the page read it (the server's 'stale'); the server's own words otherwise.
import { fmt } from '@/app/features/analytics/words'
import type { ItemResult } from '../services/groupsService'

export const CHANGED_NOTE = 'Cambió mientras tanto'
export const FAILED = 'No pudimos completar esto. Vuelve a intentarlo.'
/** A listing whose part of a long batch got no answer: it stays ticked, to send again. */
export const LOST_NOTE = 'No se completó. Vuelve a intentarlo.'

/** The note under a listing that stayed ticked. */
export function rowNote(item: ItemResult): string {
  return item.code === 'stale' ? CHANGED_NOTE : item.message ?? FAILED
}

/** The toast's second sentence: «1 cambió y sigue marcada.» */
export function leftWords(refused: ItemResult[]): string {
  const n = refused.length
  const changed = refused.every((r) => r.code === 'stale')
  if (n === 1) return changed ? '1 cambió y sigue marcada.' : '1 no se pudo y sigue marcada.'
  return changed ? `${fmt(n)} cambiaron y siguen marcadas.` : `${fmt(n)} no se pudieron y siguen marcadas.`
}

/** «5 pausadas. 1 cambió y sigue marcada.» — the done words, then what is left, if anything. */
export function partialWords(done: string, refused: ItemResult[]): string {
  return refused.length === 0 ? done : `${done}. ${leftWords(refused)}`
}
