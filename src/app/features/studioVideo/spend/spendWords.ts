// STU-SPEND-APPROVAL — the words of the administrator's side of a member's «PEDIR APROBACIÓN» (Ajustes › Conexiones de IA › Aprobaciones).
// Built on the drawn Aprobaciones card and detail (w-sb4-c5-aprobacion, «Así será el video» / «Lo pidió» / Costo, APROBAR Y CREAR VIDEO,
// RECHAZAR), with what that drawing says for ChatGPT said for an asesor of the inmobiliaria. The states and wordings the drawings do not
// have are listed in build-plan/missing-designs.md.
export const SPEND_PATH = (quoteId: string) => `/ajustes/conexiones-ia/aprobaciones/video/${encodeURIComponent(quoteId)}`

export const ROW = {
  title: (name: string | null) => `${name ?? 'Alguien de tu equipo'} quiere crear un video`,
  fallbackName: 'Alguien de tu equipo',
  account: (inm: string | null) => (inm ? `Asesor de ${inm}` : 'Asesor de tu inmobiliaria'),
}

export const DETAIL = {
  heading: (name: string | null) => `${name ?? 'Alguien de tu equipo'} quiere crear un video`,
  looksLike: 'ASÍ SERÁ EL VIDEO',
  askedBy: 'LO PIDIÓ',
  account: (inm: string | null) => (inm ? `Cuenta: ${inm}` : 'Tu inmobiliaria'),
  role: 'Rol',
  roleValue: 'Asesor. Necesita tu aprobación.',
  property: 'Propiedad',
  format: 'Formato',
  formatValue: (shape: 'vertical' | 'landscape') => (shape === 'landscape' ? 'Horizontal 16:9 · hasta 90 segundos' : 'Vertical 9:16 · hasta 90 segundos'),
  photos: 'Fotos',
  photosValue: (n: number, ai: number) => `${n} ${n === 1 ? 'foto' : 'fotos'}${ai > 0 ? ` · ${ai} ${ai === 1 ? 'mejorada' : 'mejoradas'} con IA` : ''}`,
  presents: 'Presenta',
  presenter: { woman: 'Una mujer', man: 'Un hombre' },
  includes: 'Incluye',
  includesValue: (o: { profilePhoto: boolean; agencyLogo: boolean; showPhone: boolean }, inm: string | null) => {
    const l = [o.profilePhoto && 'su foto de perfil', o.agencyLogo && (inm ? `el logo de ${inm}` : 'el logo de la inmobiliaria'), o.showPhone && 'su teléfono'].filter(Boolean) as string[]
    return l.length ? `${l[0]![0]!.toUpperCase()}${l[0]!.slice(1)}${l.length > 1 ? ` y ${l.slice(1).join(' y ')}` : ''}` : 'Nada más'
  },
  label: '«Hecho con IA» en todo el video',
  labelOn: 'Sí',
  labelOff: 'No',
  best: 'Lo mejor',
  bestNone: 'Ninguna',
  oldLine: 'Una línea suya',
  cost: 'COSTO',
  balance: (inm: string | null) => (inm ? `SALDO DE ${inm.toUpperCase()}` : 'SALDO'),
  balanceAfter: 'SALDO DESPUÉS',
  credits: (n: number) => `${n} ${n === 1 ? 'crédito' : 'créditos'}`,
  note: 'Se cobra solo cuando el video esté listo. Incluye 2 cambios gratis después de verlo.',
  notEnough: 'No te alcanzan los créditos para esto.',
  approve: 'APROBAR Y CREAR VIDEO',
  approving: 'APROBANDO…',
  reject: 'RECHAZAR',
  rejecting: 'RECHAZANDO…',
  close: 'CERRAR',
  back: 'Aprobaciones',
  asked: (when: string) => `Pedido ${when}`,
  expiresAt: (when: string) => `Vence ${when}`,
  loadFailed: 'No pudimos cargar esta aprobación.',
  notFound: 'No encontramos esta aprobación.',
  retry: 'Reintentar',
  approveFailed: 'No pudimos aprobarlo. Vuelve a intentarlo.',
  rejectFailed: 'No pudimos rechazarlo. Vuelve a intentarlo.',
  seeVideo: 'VER «CREANDO TU VIDEO»',
}

/** What a request that is no longer waiting says, by how it ended (titles and lines in the drawn banner of Aprobaciones). */
export const ENDED: Record<'approved' | 'rejected' | 'expired' | 'superseded' | 'stale', { tone: 'green' | 'grey' | 'yellow' | 'red'; title: string; line: string }> = {
  approved: { tone: 'green', title: 'Ya se aprobó', line: 'El video ya empezó. Te avisamos a ti y a quien lo pidió cuando esté listo.' },
  rejected: { tone: 'grey', title: 'Se rechazó', line: 'No se gastó ningún crédito. Quien lo pidió puede pedirlo otra vez.' },
  expired: { tone: 'grey', title: 'Este pedido venció', line: 'Pasó el tiempo para aprobarlo, así que no se gastó nada. Quien lo pidió puede pedirlo otra vez.' },
  superseded: { tone: 'grey', title: 'Este pedido se cambió por otro', line: 'Quien lo pidió preparó una versión nueva. No se gastó nada con esta.' },
  stale: { tone: 'yellow', title: 'Ya no se puede aprobar', line: 'Algo cambió desde que se pidió (la propiedad, sus fotos o su lugar en el equipo). No se gastó nada.' },
}

/** Our words for what the server can refuse an approval with. */
export const REFUSED: Record<string, string> = {
  request_rejected: 'Este pedido ya se rechazó. No se gastó nada.',
  request_approved: 'Este pedido ya se aprobó: el video ya empezó.',
  quote_expired: 'Este pedido venció o se cambió por otro. No se gastó nada.',
  stale: 'Este pedido ya no se puede aprobar: algo cambió desde que se pidió. No se gastó nada.',
  insufficient_credits: 'No te alcanzan los créditos para esto.',
  frozen: 'Por ahora no se puede usar el saldo de esta cuenta.',
  consent_required: 'Quien lo pidió todavía no dio su permiso para usar inteligencia artificial.',
  not_available: 'Esto todavía no está disponible.',
  not_found: 'No encontramos esta aprobación.',
}
export const refusedWords = (code: string): string => REFUSED[code] ?? DETAIL.approveFailed

/** The asesor's side, on «Revisa tu video» after PEDIR APROBACIÓN (the states the drawing Z83 does not draw). */
export const ASKED = {
  rejected: 'Tu inmobiliaria no aprobó este video. No se gastó nada. Puedes cambiarlo y pedirlo otra vez.',
  expired: 'El pedido venció sin respuesta. No se gastó nada. Puedes pedirlo otra vez.',
  superseded: 'Este pedido se cambió por otro. Puedes pedirlo otra vez.',
  stale: 'Este pedido ya no es válido. Puedes pedirlo otra vez.',
  again: 'Pedir otra vez',
}
