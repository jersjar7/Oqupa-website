// IA-22 — the words of Ajustes → Conexiones de IA (concept w-ia-empty … w-ia-report, b-ia-states, b-ia-switch).
// The ten states' own names and lines live in aiHelp/aiConnectionWords.ts (the server sends them too); the
// consent pages' words (the permission groups, the modes, «Solo tú puedes hacerlo») are in aiConsent/consentWords.ts.
// Providers are named in text only: no Claude or ChatGPT logo until V-05 (Jerson, 2026-12-23).

import type { AiProvider } from '@/app/features/aiHelp/aiConnectionWords'

export const AI_CONNECTIONS_PAGE = {
  title: 'Conexiones de IA',
  sub: 'Las inteligencias artificiales que usan Oqupa en tu nombre',
  add: 'AGREGAR UNA CONEXIÓN',
  privacy: 'Privacidad y ayuda',
  loadFailed: 'No pudimos cargar tus conexiones.',
  retry: 'Reintentar',
  doorsLabel: 'LO QUE HACE TU IA',
  activityDoor: 'Actividad de tu IA',
  activityDoorHint: 'Todo lo que hizo, con Deshacer',
}

/** Estado vacío (w-ia-empty): one promise, one button, four hooks. */
export const EMPTY = {
  title: 'Conecta tu inteligencia artificial',
  body: 'Usa Claude o ChatGPT con tus propiedades, tus números y tus visitas. Tú decides qué puede hacer.',
  free: 'Conectar tu IA es gratis.',
  hooks: [
    { icon: 'share', title: 'Comparte desde una sola propiedad', text: 'Pídele el texto y las imágenes para WhatsApp, Instagram y Facebook.' },
    { icon: 'report', title: 'Informes para los dueños', text: 'Pídele el informe de la semana de cada propiedad.' },
    { icon: 'inbox', title: 'Contactos y visitas en un solo lugar', text: 'Pregúntale quién escribió y qué visitas tienes hoy.' },
    { icon: 'moon', title: 'La asistente, de noche', text: 'Tu IA te ayuda de día. La asistente responde a tus compradores de noche.' },
  ] as const,
}

/** Agregar una conexión (w-ia-add, w-ia-add-chatgpt, w-ia-add-other). A connection is never made from Oqupa. */
export const ADD = {
  title: 'Agregar una conexión',
  sub: 'Se agrega desde tu IA, no desde Oqupa.',
  tabsLabel: 'Tu IA',
  copy: 'COPIAR',
  copied: 'COPIADO',
  done: 'LISTO',
  password: 'No compartes tu contraseña con ninguna IA. Oqupa nunca la pide.',
  noAddress: 'La dirección todavía no está disponible.',
  close: 'Cerrar',
}

export interface AddTab {
  id: AiProvider
  tab: string
  /** Each step is a list of text parts; the bold ones are the words the AI's own screen shows. */
  steps: [Array<string | { b: string }>, Array<string | { b: string }>, Array<string | { b: string }>]
  condition: string
}

export const ADD_TABS: AddTab[] = [
  {
    id: 'claude',
    tab: 'Claude',
    steps: [
      ['En Claude abre ', { b: 'Ajustes' }, ', luego ', { b: 'Conectores' }, ' y agrega uno personalizado.'],
      ['Pega esta dirección:'],
      ['Toca ', { b: 'Conectar' }, ' en Claude. Solo entonces Claude abre Oqupa para que elijas qué puede hacer.'],
    ],
    condition: 'Disponible según tu plan de Claude.',
  },
  {
    id: 'chatgpt',
    tab: 'ChatGPT',
    steps: [
      ['En ChatGPT abre ', { b: 'Ajustes' }, ', luego ', { b: 'Apps y conectores' }, ' y activa el modo desarrollador.'],
      ['Crea una app nueva y pega esta dirección:'],
      ['Toca ', { b: 'Crear' }, '. Solo entonces ChatGPT abre Oqupa para que elijas qué puede hacer.'],
    ],
    condition: 'Disponible según tu plan de ChatGPT.',
  },
  {
    id: 'other',
    tab: 'Otra IA compatible',
    steps: [
      ['Busca en tu IA dónde se agregan conectores remotos.'],
      ['Cuando te pida una dirección, pega esta:'],
      ['Al conectar, tu IA abre Oqupa para que elijas qué puede hacer.'],
    ],
    condition: 'Funciona con IA que acepten conectores remotos.',
  },
]

/**
 * ChatGPT's connector needs developer mode, which most asesores do not have: its tab is offered only once Oqupa is
 * listed in ChatGPT (plan item V-08). Flip this when V-08 is done; the screen test pins it.
 */
export const CHATGPT_TAB_LISTED = false

export const ROW = {
  personal: 'Cuenta personal',
  inmobiliaria: 'Inmobiliaria',
  lastUsed: (when: string) => `Última vez: ${when}`,
  neverUsed: 'Todavía no hizo nada.',
  pausedBy: (who: string, day: string) => `Pausada por ${who} el ${day}`,
  you: 'ti',
  admin: 'la administradora',
  view: 'VER CONEXIÓN',
  resume: 'REANUDAR',
  reauth: 'AUTORIZAR OTRA VEZ',
  continue: 'CONTINUAR',
  howToAdd: 'CÓMO AGREGAR UNA CONEXIÓN',
  seeStatus: 'VER ESTADO',
  support: 'HABLAR CON SOPORTE',
  requestedUntil: (time: string) => `Termina antes de las ${time}.`,
}

export const DETAIL = {
  back: 'Conexiones de IA',
  connectedOn: (day: string) => `conectada el ${day}`,
  pause: 'PAUSAR',
  resume: 'REANUDAR',
  reauth: 'AUTORIZAR OTRA VEZ',
  disconnect: 'DESCONECTAR',
  canDoTitle: 'Lo que puede hacer',
  hadTitle: 'Lo que tenía',
  grantedTitle: 'Lo que tiene concedido',
  changePermissions: 'Cambiar permisos',
  noPermission: 'No tiene permiso para:',
  nothingYet: 'Todavía no tiene ningún permiso.',
  propsTitle: 'Propiedades',
  change: 'Cambiar',
  expires: (day: string) => `Vence el ${day}.`,
  lostAccess: 'Perdió el acceso al instante.',
  limitsTitle: 'Tus límites',
  role: 'Tu rol',
  never: 'Tu IA nunca puede más que tú.',
  activityTitle: 'Última actividad',
  seeAll: 'Ver toda la actividad',
  loadFailed: 'No pudimos cargar los permisos.',
  notFound: 'No encontramos esta conexión.',
  adminPaused: 'La pausó la administradora de tu inmobiliaria. Solo ella puede reanudarla.',
  providerStatus: 'Ver el estado del proveedor',
  paused: (day: string) => `En pausa desde el ${day}`,
  pausedLine: 'No puede ver ni cambiar nada hasta que la reanudes. Lo ya hecho no cambia.',
  reauthTitle: (p: string) => `${p} necesita tu permiso otra vez`,
  reauthLine: 'Cambiamos lo que Oqupa le puede dar a una IA. Hasta que autorices, no puede hacer nada.',
  roleLine: (p: string) => `${p} ya no puede ver ni cambiar las propiedades de la inmobiliaria. Tu cuenta personal sigue igual.`,
  expiredTitle: (day: string) => `La conexión terminó el ${day}`,
  expiredLine: 'Para usarla otra vez, autorízala de nuevo.',
  noneOfCompany: 'Ninguna de la inmobiliaria',
}

/** The one line under the properties card, by what the connection covers. */
export const PROPS = {
  savedOnly: 'Tus guardados y a quién sigues',
  allPersonal: 'Todas tus propiedades',
  allPortfolio: 'Tu cartera asignada y las que te asignen después',
  allCompany: 'Toda la inmobiliaria',
  chosen: (n: number) => (n === 1 ? '1 propiedad que elegiste' : `${n} propiedades que elegiste`),
  groups: (n: number) => (n === 1 ? '1 grupo de la inmobiliaria' : `${n} grupos de la inmobiliaria`),
}

export const ROLE_LINE = {
  personal: 'Cuenta personal',
  admin: 'Administrador',
  asesor: 'Asesor',
  independent: 'Asesor independiente',
}

export const PAUSE = {
  title: (p: string) => `¿Pausar ${p}?`,
  body: (p: string, where: string) => `${p} no podrá ver ni cambiar nada en ${where} hasta que lo reanudes. Lo ya hecho no cambia.`,
  confirm: 'PAUSAR',
  failed: 'No pudimos pausar la conexión. Vuelve a intentarlo.',
  resumeFailed: 'No pudimos reanudar la conexión. Vuelve a intentarlo.',
  done: (p: string) => `${p} está en pausa.`,
  resumed: (p: string) => `${p} sigue funcionando.`,
}

export const DISCONNECT = {
  title: (p: string) => `¿Desconectar ${p}?`,
  body: (p: string, where: string) => `${p} deja de tener acceso a ${where} y no puede terminar lo que tenía pendiente. Lo que ya recibió puede seguir en ${p}.`,
  again: 'Para volver a usarlo, tendrás que conectarlo de nuevo.',
  confirm: 'DESCONECTAR',
  failed: 'No pudimos desconectar la conexión. Vuelve a intentarlo.',
  done: (p: string) => `${p} se desconectó.`,
  yourAccount: 'tu cuenta',
}

export const EDIT_PERMISSIONS = {
  back: (p: string) => p,
  title: (p: string) => `Permisos de ${p}`,
  sub: 'Lo que quites se aplica al instante.',
  footer: 'Agregar permisos pide tu aceptación otra vez.',
  save: 'GUARDAR',
  cancel: 'CANCELAR',
  saving: 'Guardando…',
  failed: 'No pudimos guardar los permisos. Vuelve a intentarlo.',
  stale: 'Esta conexión cambió mientras la mirabas. Vuelve a abrirla.',
  invalid: 'Alguno de los permisos elegidos no está permitido.',
  saved: 'Cambiamos lo que puede hacer.',
  savedAsk: (p: string) => `Para usar el permiso nuevo, ${p} te lo pedirá otra vez y tú lo aceptas.`,
}

export const EDIT_PROPERTIES = {
  title: '¿Sobre qué propiedades?',
  sub: (p: string) => `${p} solo trabaja con lo que elijas, nunca con todo a la vez.`,
  pick: 'Las que yo elija',
  pickHint: 'Marca una por una',
  group: 'Un grupo',
  groupHint: 'Marca uno o más grupos',
  allPersonal: 'Todas mis propiedades',
  allPortfolio: 'Mi cartera asignada',
  allCompany: 'Toda la inmobiliaria',
  onlyAdmins: 'SOLO ADMINISTRADORES',
  footer: 'Ampliar las propiedades pide tu aceptación otra vez.',
  loadFailed: 'No pudimos cargar tus propiedades.',
  none: 'Todavía no tienes propiedades.',
  saved: 'Cambiamos las propiedades.',
}

export const REPORT = {
  title: 'Reportar un problema',
  sub: 'Lo revisamos y te respondemos al correo.',
  open: 'REPORTAR UN PROBLEMA',
  connection: 'CONEXIÓN',
  what: 'QUÉ PASÓ',
  reasons: [
    { id: 'hizo', label: 'Hizo algo que no pedí' },
    { id: 'vio', label: 'Vi mi información donde no debía' },
    { id: 'no_puedo', label: 'No puedo pausar ni desconectar' },
    { id: 'otro', label: 'Otro' },
  ] as const,
  placeholder: 'Cuéntanos en pocas palabras',
  cancel: 'CANCELAR',
  send: 'ENVIAR',
  sending: 'Enviando…',
  sent: 'Lo recibimos. Te respondemos al correo.',
  noConnection: 'Sin una conexión en particular',
  max: 1000,
  failed: 'No pudimos enviar tu reporte. Escríbenos a admin@oqupa.com.',
  needsText: 'Cuéntanos un poco más.',
}

/** ADR-111 (Jerson, 2026-12-23): with Mensajes y visitas at Preparar or Ejecutar, the AI reads a waiting chat's buyer line to draft a reply. */
export const CHAT_DRAFT_NOTE = 'Puede leer la última línea de un chat que espera por ti para redactar la respuesta. Nunca la envía.'
