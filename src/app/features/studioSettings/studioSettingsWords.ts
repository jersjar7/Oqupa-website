// STU-S1 — the words of the Estudio IA settings, as drawn (concept w-ea-conectar-limite, w-ea-conexiones,
// w-ea-equipo, w-delete-confirm, w-delete-apple, m-w-delete-ios). Jerson's copy; never reword here.

/** The F-07 switch for every screen of this item (off, or missing as on production: nothing below is shown). */
export const STUDIO_SETTINGS_SWITCH = 'estudioSettings'

/** The drawn quick choices of the monthly limit (illustrative amounts in the concept). */
export const AI_LIMIT_PRESETS = [30, 60, 120] as const
/** The server refuses more than this (lib/studio/ai-limit.js MAX_AI_LIMIT). */
export const AI_LIMIT_MAX = 10000
export const AI_LIMIT_STEP = 10

export const AI_LIMIT_WORDS = {
  stepTitle: '¿Cuánto puede gastar tu IA cada mes?',
  stepIntro: 'Es un solo límite para ChatGPT y Claude. Antes de crear, siempre te pedirán tu confirmación.',
  unit: 'créditos al mes',
  zero: '0 · no gastar',
  zeroInfo: 'Con 0, tu IA puede ver tus propiedades, explorar plantillas, prepararte un pedido y darte su costo, pero no crear.',
  fine: 'El límite incluye los créditos reservados. No es un saldo aparte: se gastan tus mismos créditos. Tu IA no puede subirlo, comprar créditos ni cambiar sus permisos. Cámbialo o apágalo cuando quieras en Conexiones de IA.',
  back: 'ATRÁS',
  saveContinue: 'GUARDAR LÍMITE Y CONTINUAR',
  cancel: 'Cancelar',
  cardTitle: 'Límite de gasto mensual de tus IA',
  cardIntro: 'Un solo límite para ChatGPT y Claude. Empieza en 0. Incluye los créditos reservados. No reemplaza tu confirmación en cada pedido.',
  used: 'Usados este mes:',
  cardZeroInfo: 'Con 0, tu IA puede ver tus propiedades, explorar plantillas y darte el costo, pero no crear.',
  change: 'CAMBIAR LÍMITE',
  save: 'GUARDAR LÍMITE',
  loadFailed: 'No pudimos leer tu límite. Intenta de nuevo.',
  saveFailed: 'No pudimos guardar el límite. Intenta de nuevo.',
  amountLabel: 'Créditos al mes',
  less: 'Bajar el límite',
  more: 'Subir el límite',
}

export const TEAM_CREDITS_WORDS = {
  title: 'Créditos del equipo',
  who: 'Quién puede gastarlos',
  you: 'Tú',
  askApproval: 'pide aprobación',
  footer: 'Si está apagado, su pedido llega a Aprobaciones y tú decides.',
  loadFailed: 'No pudimos leer tu equipo. Intenta de nuevo.',
  saveFailed: 'No pudimos guardar el cambio. Intenta de nuevo.',
}

/** The page the limit card lives on, and its title. */
export const AI_CONNECTIONS_TITLE = 'Conexiones de IA'

/** The deletion screens (I9, I12, L49), the words Batch Y changed in place. */
export const DELETE_WORDS = {
  title: '¿Eliminar tu cuenta?',
  irreversible: 'Esta acción es irreversible.',
  keep: 'CONSERVAR MI CUENTA',
  confirm: 'Eliminar definitivamente',
  confirmApple: 'Confirmar con Apple',
  creditsCard: (n: number) => `Tienes ${n} ${n === 1 ? 'crédito disponible' : 'créditos disponibles'}.`,
  companyStays: (inmName: string) => `Los créditos de ${inmName} se quedan con la inmobiliaria.`,
  loss: (n: number) => `Al eliminar tu cuenta, perderás el acceso a tus proyectos, contenido generado y ${n === 1 ? 'crédito disponible' : 'créditos disponibles'}. Te recomendamos utilizar tus créditos y descargar tus archivos antes de continuar.`,
  checking: 'Revisando tu cuenta…',
}
