// ALN-05 — built website screens aligned with the concept's batch 2–3
// drawings (w-listing-reserved, w-listing-agent, w-an-general, w-an-listing,
// w-stats). Live screens change only behind this server switch
// (config/capabilities; missing = off), so with it off nothing changes.
// Screens that already sit behind their own switch (Papelera, Ayuda, Ajustes,
// Salir de la inmobiliaria) take the drawn look directly.
import { useCapabilitySwitch } from './capabilitySwitches'

export const CONCEPT_ALIGN_SWITCH = 'webConceptAlign'

/** Whether the ALN-05 alignment is on. False until the document is read. */
export function useConceptAlign(): boolean {
  return useCapabilitySwitch(CONCEPT_ALIGN_SWITCH)
}
