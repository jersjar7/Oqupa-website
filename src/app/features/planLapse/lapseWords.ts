// NEG-32 (H2 w-lapsed, H3 w-an-locked, H5 w-renew, H6 w-lapse-member) — every word of a plan that ended, as drawn.
// The plan's own page while a payment is pending (H1 w-plan) keeps its words in plan/planWords.ts.

/** Where RENOVAR NEGOCIO lands: «Renueva tu plan» (H5), the same page as Activar Negocio. */
export const RENEW_PATH = '/negocio/activar'
export const RENEW_BUTTON = 'Renovar Negocio'

export const L = {
  // H2 — Resumen
  endedTitle: 'Tu plan Negocio terminó',
  endedLine: 'Tus propiedades siguen publicadas. Renueva para recuperar las herramientas de tu equipo.',
  propsTitle: 'Propiedades',
  propsLine: (active: number) => `${active} ${active === 1 ? 'activa' : 'activas'} · cada una con sus números`,
  leadsTitle: 'Oportunidades',
  leadsLine: '1 al mes por asesor',
  pageTitle: 'Tu enlace y QR',
  pageLine: 'Lleva a tu perfil',
  teamTitle: 'Equipo',
  teamLine: (n: number) => `${n} ${n === 1 ? 'asesor' : 'asesores'}`,
  // H3 — Analítica
  anTitle: 'Analítica',
  anFreeTitle: 'Sigue funcionando',
  anFreeLine: 'Cada propiedad sigue mostrando sus números.',
  anFreeButton: 'Ir a propiedades',
  anPausedTitle: 'En pausa sin el plan Negocio',
  anPausedLines: [
    'De qué distritos miran y el mapa de calor',
    'A qué hora la abren',
    'Comparar propiedades y la vista del equipo',
    'El informe semanal y las descargas',
  ],
  anPausedNote: 'Renueva y recupera todo tu historial.',
  anSeePlan: 'Ver plan',
  // H5 — Renueva tu plan
  renewTitle: 'Renueva tu plan',
  renewSubtitle: (inm: string) => `${inm} · tu plan terminó`,
  renewPlaces: 'Lugares',
  renewAttending: (n: number) => `Tu equipo tiene ${n} ${n === 1 ? 'persona que atiende' : 'personas que atienden'}, así que el plan empieza con ${n}.`,
  renewBackTitle: 'Vuelve como lo dejaste',
  renewBack: [
    'La Analítica de toda la cuenta, con los últimos 12 meses.',
    'Tus grupos, tu portada y Modo vitrina.',
    'Las 5 Oportunidades al mes del equipo.',
    'Sumar asesores a tu equipo.',
  ],
  renewAssistant: 'La asistente se agrega después, desde Plan.',
  renewToday: (usd: string) => `Hoy pagas ${usd} y luego el mismo día de cada mes.`,
  // H6 — an asesor
  memberTitle: (inm: string) => `${inm} ya no tiene Oqupa Negocio`,
  memberLine: (admin: string | null) =>
    `Tu asistente dejó de responder; los mensajes siguen llegando a tu WhatsApp. Tus Oportunidades vuelven a 1 al mes. Tus propiedades, tu perfil y tus visitas siguen igual.${admin ? ` ${admin} administra el plan.` : ''}`,
} as const
