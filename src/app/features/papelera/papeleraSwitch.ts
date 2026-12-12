// F-06 — the server switch (config/capabilities.switches) the gateway's
// listing.delete / listing.restore read too (oqupa/functions/lib/gateway/
// commands/papelera.js PAPELERA_CAPABILITY). Off (or missing, as on
// production): Mis propiedades keeps today's Eliminar, and Papelera is hidden.
export const PAPELERA_SWITCH = 'papelera'

/** React Query key prefix for the person's Papelera list. */
export const PAPELERA_QUERY_KEY = ['papelera'] as const
