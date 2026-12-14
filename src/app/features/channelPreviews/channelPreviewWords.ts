// IA-17 — the words and addresses of the Instagram and Facebook "Próximamente"
// previews in Canales (boards w-ch-ig, w-ch-assets, w-ch-consent,
// w-ch-consent-fb). Preview only: nothing here may say or suggest that a
// channel can be connected, so every page carries the same two lines.
// «Avísame cuando esté» records interest only (channelInterestService) and
// never promises a date.

/** The F-07 server switch (config/capabilities.switches). Missing = off. */
export const CHANNEL_PREVIEWS_SWITCH = 'channelPreviews'

/** Where each preview lives. The Canales tab (IA-12) will link to the first. */
export const CHANNEL_PREVIEW_ROUTES = {
  instagram: '/app/asistente/canales/instagram',
  accounts: '/app/asistente/canales/cuentas',
  consentInstagram: '/app/asistente/canales/instagram/permiso',
  consentFacebook: '/app/asistente/canales/facebook/permiso',
} as const

/** Where a preview sends the person while the switch is off. */
export const BACK_HOME = { to: '/app', label: 'Inicio' } as const

/** The back link of the previews: Canales (IA-12), where they are offered. */
export const BACK_CANALES = { to: '/app/asistente/canales', label: 'Canales' } as const

export const COPY = {
  /** The top bar's title; each page's own heading says which channel. */
  sectionTitle: 'Canales',
  soon: 'Próximamente',
  cannotConnect: 'Todavía no se puede conectar',
  preview: 'Así será. Todavía no se puede conectar.',
  example: 'Ejemplo',
  exampleNote: 'Estas cuentas son un ejemplo de cómo se verá. No leemos tus cuentas de Instagram ni de Facebook.',
  continue: 'Continuar',
  continueMeta: 'Continuar con Meta',
  back: 'Volver',

  /** «Avísame cuando esté» (the same words as the app's IA-16) and what it says once recorded. */
  notifyMe: 'Avísame cuando esté',
  notifyMeDone: 'Te avisaremos cuando se pueda conectar.',
  signInAgain: 'Vuelve a iniciar sesión.',

  igTitle: 'Instagram',
  igHeading: 'Responde tus mensajes directos',
  igBody:
    'La asistente contesta a quien te escribe por Instagram, comparte el enlace de tus propiedades y te pasa el chat cuando lo piden.',
  igNeeds: [
    { ok: false, title: 'Tu cuenta es profesional', sub: 'Instagram la llama de empresa o de creador' },
    { ok: false, title: 'Una Página de Facebook puede ser necesaria', sub: 'Depende de cómo Meta permita conectarla' },
  ],
  /** The side card of w-ch-ig, as on the board (its line about an email is left out: no email is sent yet). */
  notifyTitle: '¿Quieres que te avisemos?',
  howItWillBeLink: 'Así será conectarla',

  accountsTitle: 'Cuentas que podrás elegir',
  ig: 'Instagram',
  fb: 'Facebook',
  accounts: {
    instagram: [
      { eligible: true, name: '@tu.inmobiliaria', sub: 'Cuenta profesional' },
      { eligible: false, name: '@tu.cuenta.personal', sub: 'Cuenta personal. Pásala a profesional en Instagram para elegirla.' },
    ],
    facebook: [{ eligible: true, name: 'Tu inmobiliaria (Página de ejemplo)', sub: 'Página que administras' }],
  },
  seePermission: (channel: string) => `Ver el permiso de ${channel}`,

  consentLabel: 'Permiso del canal',
  consentTitle: (channel: string) => `Antes de conectar ${channel}`,
  canTitle: 'La asistente podrá',
  cannotTitle: 'No podrá',
  consent: {
    instagram: {
      can: ['Responder los mensajes que te escriban', 'Enviar enlaces de tus propiedades', 'Pasarte el chat cuando lo piden'],
      cannot: ['Escribir primero a nadie', 'Publicar en tu cuenta', 'Ver tu perfil personal'],
    },
    facebook: {
      can: ['Responder los mensajes que lleguen a tu Página', 'Enviar enlaces de tus propiedades', 'Pasarte el chat cuando lo piden'],
      cannot: ['Escribir primero a nadie', 'Publicar en tu Página', 'Ver tu perfil personal'],
    },
  },
} as const
