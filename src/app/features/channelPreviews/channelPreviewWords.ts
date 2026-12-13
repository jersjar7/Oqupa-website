// IA-17 — the words and addresses of the Instagram and Facebook "Próximamente"
// previews in Canales (boards w-ch-ig, w-ch-assets, w-ch-consent,
// w-ch-consent-fb). Preview only: nothing here may say or suggest that a
// channel can be connected, so every page carries the same two lines.

/** The F-07 server switch (config/capabilities.switches). Missing = off. */
export const CHANNEL_PREVIEWS_SWITCH = 'channelPreviews'

/** Where each preview lives. The Canales tab (IA-12) will link to the first. */
export const CHANNEL_PREVIEW_ROUTES = {
  instagram: '/app/asistente/canales/instagram',
  accounts: '/app/asistente/canales/cuentas',
  consentInstagram: '/app/asistente/canales/instagram/permiso',
  consentFacebook: '/app/asistente/canales/facebook/permiso',
} as const

/** Until the Canales tab exists (IA-12) there is no "Canales" to go back to. */
export const BACK_HOME = { to: '/app', label: 'Inicio' } as const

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

  igTitle: 'Instagram',
  igHeading: 'Responde tus mensajes directos',
  igBody:
    'La asistente contesta a quien te escribe por Instagram, comparte el enlace de tus propiedades y te pasa el chat cuando lo piden.',
  igNeeds: [
    { ok: true, title: 'Tu cuenta es profesional', sub: 'Instagram la llama de empresa o de creador' },
    { ok: false, title: 'Una Página de Facebook puede ser necesaria', sub: 'Depende de cómo Meta permita conectarla' },
  ],
  howItWillBe: 'Mira cómo será',
  howItWillBeSub: 'Solo es una vista previa. No se conecta nada.',
  howItWillBeLink: 'Así será conectarla',

  accountsTitle: 'Cuentas que podrás elegir',
  ig: 'Instagram',
  fb: 'Facebook',
  accounts: {
    instagram: [
      { eligible: true, name: '@soldelnorte.piura', sub: 'Cuenta profesional' },
      { eligible: false, name: '@carla.zapata', sub: 'Cuenta personal. Pásala a profesional en Instagram para elegirla.' },
    ],
    facebook: [{ eligible: true, name: 'Sol del Norte Inmobiliaria', sub: 'Página que administras' }],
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
  accept: (channel: string) => `Acepto que la asistente responda mis mensajes de ${channel}`,
  acceptNote: 'Aceptación expresa, aparte de los términos de Oqupa. Todavía no se puede marcar.',
} as const
