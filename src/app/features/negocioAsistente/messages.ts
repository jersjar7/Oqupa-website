// NEG-29 — what the screen says when the server refuses (manageNegocioAsistente, spec 03 §6.10). The words are fixed
// HERE; nothing the server or Stripe says is ever shown. Unknown reasons read as the generic line.
export const GENERIC_ASISTENTE_ERROR = 'No pudimos cambiar la asistente. Vuelve a intentarlo.'

const LINES: Record<string, string> = {
  not_a_member: 'Esa persona ya no tiene un lugar en tu equipo. Revisa la lista.',
  payment_failed: 'No pudimos cobrar tu tarjeta. No te cobramos nada y la asistente no se agregó.',
  plan_ending: 'Tu plan Negocio termina pronto. Renuévalo para agregar la asistente.',
  payment_pending: 'Tu último pago sigue pendiente. Inténtalo cuando se confirme.',
  no_subscription: 'Primero activa Oqupa Negocio.',
  busy: 'Estamos aplicando otro cambio. Inténtalo en un momento.',
  unavailable: 'Esta opción todavía no está disponible.',
}

export const asistenteRefusal = (reason: string): string =>
  Object.prototype.hasOwnProperty.call(LINES, reason) ? LINES[reason]! : GENERIC_ASISTENTE_ERROR
