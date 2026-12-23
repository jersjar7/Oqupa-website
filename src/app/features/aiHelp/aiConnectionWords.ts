// AI-07 — the ten states of an outside-AI connection and the provider names, in
// the words of the drawn board (concept b-ia-states, w-ia-role, w-ia-agency).
// The server sends `status`, `label`, `line` and `providerName` already worded
// (functions/lib/ai-connection-life.js in the app repo); this is the website's
// copy for IA-22 / IA-24 and for anything that shows a state without a server
// row. Change both together, and the app's ai_connection_words.dart.
//
// The provider LOGO slot is `providerLogo()`: null for every provider until the
// written permission to show the Claude and ChatGPT logos arrives (V-05). Then
// put the bundled image path in PROVIDER_LOGOS and the screens pick it up; no
// logo image may ship before that.

export type AiConnectionState =
  | 'requested'
  | 'denied'
  | 'active'
  | 'paused'
  | 'expired'
  | 'revoked'
  | 'provider_unavailable'
  | 'reauth_needed'
  | 'role_changed'
  | 'suspended'

export const AI_CONNECTION_STATES: Record<AiConnectionState, { label: string; line: string }> = {
  requested: { label: 'Solicitada', line: 'La IA pidió conectarse y no terminaste.' },
  denied: { label: 'Rechazada', line: 'Dijiste que no; no se compartió nada.' },
  active: { label: 'Activa', line: 'Funciona dentro de lo que se concedió.' },
  paused: { label: 'En pausa', line: 'Nada pasa hasta que se reanude.' },
  expired: { label: 'Vencida', line: 'Pasó la fecha de fin: autoriza otra vez.' },
  revoked: { label: 'Revocada', line: 'Se desconectó; para usarla otra vez, conéctala de nuevo.' },
  provider_unavailable: {
    label: 'Proveedor no disponible',
    line: 'Oqupa no puede confirmar el proveedor ahora. Los permisos no cambian y, mientras tanto, nada se ejecuta.',
  },
  reauth_needed: { label: 'Volver a autorizar', line: 'Cambiaron los permisos: hace falta un consentimiento nuevo.' },
  role_changed: { label: 'Cambió tu rol', line: 'El acceso a la inmobiliaria terminó de inmediato.' },
  suspended: { label: 'Cuenta suspendida', line: 'Ninguna IA puede usar la cuenta mientras esté suspendida.' },
}

export function isAiConnectionState(value: unknown): value is AiConnectionState {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(AI_CONNECTION_STATES, value)
}

export type AiProvider = 'claude' | 'chatgpt' | 'other'

const PROVIDER_NAMES: Record<AiProvider, string> = {
  claude: 'Claude',
  chatgpt: 'ChatGPT',
  other: 'Otra IA compatible',
}

// V-05: no logo images until the permission is in writing.
const PROVIDER_LOGOS: Record<AiProvider, string | null> = {
  claude: null,
  chatgpt: null,
  other: null,
}

function providerKey(provider: unknown): AiProvider {
  return provider === 'claude' || provider === 'chatgpt' ? provider : 'other'
}

/** Plain-text provider name; anything unknown is «Otra IA compatible». */
export function providerName(provider: unknown): string {
  return PROVIDER_NAMES[providerKey(provider)]
}

/** The logo slot: an image path once V-05 allows it, otherwise null (show the name only). */
export function providerLogo(provider: unknown): string | null {
  return PROVIDER_LOGOS[providerKey(provider)]
}

/**
 * The administradora sees what the person sees as «Cambió tu rol» as «Revocada»:
 * the same event from each side (w-ia-agency).
 */
export function teamStateOf(state: AiConnectionState): AiConnectionState {
  return state === 'role_changed' ? 'revoked' : state
}
