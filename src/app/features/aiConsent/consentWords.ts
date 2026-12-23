// IA-20 — the words of the consent pages an AI opens on oqupa.com (concept
// w-ia-c1 … c6, w-ia-c-denied, w-ia-c-error, w-ia-c-more; phone ia-c-web-*).
//
// Where Claude's legal text exists (LEG-B, platform repo docs/legal/
// 2026-12-14-leg-b/4-consentimientos.md, blocks D and E; 3-condiciones-ia-
// externa.md), the paragraph is quoted from it word for word and wins over the
// drawing's earlier placeholder. Never reword those lines here: a change goes
// through that file first. Until F-11c installs the final texts the pages say
// «TEXTO LEGAL PROVISIONAL» (DEC-13).
//
// No provider logos: written permission to show the Claude and ChatGPT marks
// has not arrived (V-05), so the providers are named in text only.

export const AI_CONSENT_PATH = '/app/conectar-ia'
export const AI_SETTINGS_PATH = '/ajustes/conexiones-ia'
export const AI_TERMS_PATH = '/ajustes/conexiones-ia/privacidad'

export interface Provider {
  /** The name people know it by. */
  name: string
  /** The company behind it (legal block D). */
  company: string
  /** Where «Vuelve a …» goes when no address came with the answer. */
  home: string
}

export const PROVIDERS: Record<string, Provider> = {
  claude: { name: 'Claude', company: 'Anthropic', home: 'https://claude.ai' },
  chatgpt: { name: 'ChatGPT', company: 'OpenAI', home: 'https://chatgpt.com' },
}

/** An app the server could not tell apart from a known one: named as such, never as if verified. */
export const UNKNOWN_PROVIDER: Provider = { name: 'Esta aplicación', company: 'otra empresa', home: '' }

export const STEPS_TOTAL = 5

export const COPY = {
  flowTitle: (p: string) => `Conectar con ${p}`,
  step: (n: number) => `Paso ${n} de ${STEPS_TOTAL}`,
  cancelAria: 'Cancelar la conexión',
  back: 'ATRÁS',
  next: 'CONTINUAR',
  cancel: 'Cancelar',

  // 1 — entrar (w-ia-c1). The card is the drawn §15 text.
  wantsTo: (p: string) => `${p} quiere conectarse a Oqupa`,
  controlTitle: 'Tu inteligencia artificial, bajo tu control',
  controlBody:
    'Al conectar un servicio de inteligencia artificial externo, le permites realizar determinadas acciones en Oqupa en tu nombre. ' +
    'Tú decides qué información puede consultar, qué acciones puede realizar y qué límites debe respetar. ' +
    'Puedes cambiar sus permisos, pausar su acceso o desconectarlo en cualquier momento.',
  unverified: (clientName: string) => `Se presenta como «${clientName}». Aplicación no verificada: solo continúa si tú la agregaste.`,
  signInLabel: 'Entra para continuar',
  google: 'Continuar con Google',
  apple: 'Continuar con Apple',
  email: 'Usar mi correo',
  signedInAs: (email: string) => `Entraste como ${email}`,
  otherAccount: 'Usar otra cuenta',

  // 2 — la cuenta (w-ia-c2)
  accountTitle: (p: string) => `¿Con qué cuenta conectas a ${p}?`,
  accountHint: 'Cada conexión es de una sola cuenta. Para usar la otra, conecta de nuevo.',
  personal: 'Mi cuenta personal',
  personalHint: 'Tus guardados y a quién sigues',
  asesorHint: 'Asesor · tu cartera dentro de la inmobiliaria',
  adminHint: 'Administración · las propiedades de la inmobiliaria',
  enteringAs: (email: string) => `Estás entrando como ${email}`,

  // 3 — los permisos (w-ia-c3)
  permsTitle: (p: string) => `Elige lo que ${p} puede hacer`,
  permsHintCompany: 'Esto es lo que elegiste. Lo que aparece en gris no lo permite tu inmobiliaria.',
  permsHintPersonal: 'Esto es lo que elegiste. Todo empieza apagado.',
  modes: { ver: 'Ver', preparar: 'Preparar', ejecutar: 'Ejecutar' } as Record<string, string>,
  blockedAll: 'Tu inmobiliaria no lo permite',
  blockedMode: (mode: string) => `${mode}: tu inmobiliaria no lo permite`,
  legendPrepare: 'Tu IA lo deja listo y tú lo apruebas en Aprobaciones.',
  legendExecute: 'Tu IA lo aplica sola. Publicar y los cambios en bloque igual esperan tu aprobación.',
  onlyYouTitle: 'Solo tú puedes hacerlo',
  onlyYou: 'Eliminar tu cuenta · Tu identidad · La seguridad · Tu método de pago · Comprar o pagar · Cambiar estos permisos. Ninguna IA puede hacerlo.',

  // 4 — las propiedades (w-ia-c4)
  propsTitle: '¿Sobre qué propiedades?',
  propsHint: (p: string) => `${p} solo trabaja con lo que elijas aquí, nunca con todo a la vez.`,
  allPersonal: 'Todas mis propiedades',
  allCompany: 'Toda la inmobiliaria',
  allPortfolio: 'Mi cartera asignada',
  count: (n: number) => (n === 1 ? '1 propiedad' : `${n} propiedades`),
  andLater: 'y las que te asignen después',
  andLaterPersonal: 'y las que publiques después',
  more: (n: number) => `y ${n} más`,
  pick: 'Las que yo elija',
  pickHint: 'Marca una por una',
  pickMax: 'Hasta 50 propiedades',
  group: 'Un grupo',
  groupHint: 'Marca uno o más grupos',
  noProps: 'Todavía no tienes propiedades.',

  // 5 — leer y aceptar (w-ia-c5). Title and paragraphs: legal block D.
  reviewTitle: 'Revisa y acepta',
  beforeTitle: 'Antes de conectar',
  beforeBody: (p: string, company: string) =>
    `${p} es de otra empresa (${company}). Lo que reciba de Oqupa queda sujeto a sus condiciones y su política de privacidad, ` +
    'también los datos de otras personas que le permitas ver. Nunca podrá pagar, contratar, borrar tu cuenta ni enviar mensajes a nadie. ' +
    'Puedes pausarla o desconectarla en oqupa.com cuando quieras; desconectar no borra lo que ya recibió.',
  lasts: (days: number) => `La conexión dura hasta ${days} días.`,
  until: (date: string) => `Hasta el ${date}`,
  explicit: 'Aceptación expresa',
  acceptBox: (p: string) =>
    `Acepto las Condiciones para conectar una inteligencia artificial y autorizo a Oqupa a darle a ${p} acceso a los datos de esta cuenta que elegí, incluso fuera del Perú.`,
  seeTerms: 'Ver condiciones',
  connect: (p: string) => `CONECTAR ${p.toUpperCase()}`,
  provisional: 'TEXTO LEGAL PROVISIONAL',
  sending: 'Conectando…',

  // Listo / no conectaste / no pudimos
  doneTitle: (p: string) => `${p} ya está conectado`,
  doneBody: (account: string) => `Puede usar Oqupa en nombre de ${account}, solo con lo que le diste. Cuando quieras, cámbialo o páusalo en Ajustes.`,
  doneAccountPersonal: 'tu cuenta personal',
  backTo: (p: string) => `VUELVE A ${p.toUpperCase()}`,
  seeInSettings: 'VER LA CONEXIÓN EN AJUSTES',
  deniedTitle: (p: string) => `No conectaste a ${p}`,
  deniedBody: (p: string) => `No compartimos nada con ${p}. Ya puedes cerrar esta página.`,
  errorTitle: (p: string) => `No pudimos conectar a ${p}`,
  errorBody: (p: string) => `Este enlace ya no sirve. Vuelve a ${p} y pídele conectar otra vez. No se compartió nada.`,
  errorBodyUnknown: 'Este enlace ya no sirve. Vuelve a tu asistente y pídele conectar otra vez. No se compartió nada.',
  support: 'ESCRIBIR A SOPORTE',
  retry: 'No pudimos conectar. Intenta de nuevo.',
  noPermission: 'Alguno de los permisos elegidos ya no está permitido. Vuelve a elegirlos.',
  notVerified: 'Completa la verificación de tu cuenta (correo y teléfono) para conectar.',
  verifyPhone: 'VERIFICAR MI TELÉFONO',
  unavailable: 'La conexión con asistentes de IA aún no está disponible.',

  // Tu IA pide un permiso más (w-ia-c-more). Lines: legal block E.
  moreTitle: (p: string) => `${p} pide un permiso más`,
  moreSince: (account: string, date: string) => `${account} · conectada desde el ${date}`,
  alreadyHas: 'Ya tiene',
  alsoAsks: 'Pide además',
  moreWants: (p: string, what: string) => `${p} quiere ${what}. Lo que ya le diste no cambia.`,
  moreBox: 'Acepto este permiso adicional.',
  allow: 'PERMITIR',
  notNow: 'AHORA NO',
}

/** The drawn rows of the permissions table (w-ia-c3). Server groups → what the person reads. */
export interface GroupRow {
  group: string
  label: string
  hint: string
  icon: 'search' | 'home' | 'briefcase' | 'chart' | 'chat'
}

export const GROUP_ROWS: GroupRow[] = [
  { group: 'explorar', label: 'Explorar y guardar', hint: 'Buscar propiedades en Oqupa', icon: 'search' },
  { group: 'publicaciones', label: 'Publicaciones', hint: 'Tus propiedades y borradores', icon: 'home' },
  { group: 'negocio', label: 'Perfil y negocio', hint: 'Tu página y tus grupos de la inmobiliaria', icon: 'briefcase' },
  { group: 'analitica', label: 'Analítica e informes', hint: 'Números e informes', icon: 'chart' },
  { group: 'contactos', label: 'Mensajes y visitas', hint: 'Mensajes aprobados y visitas', icon: 'chat' },
]
