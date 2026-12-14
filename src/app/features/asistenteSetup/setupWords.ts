// ASI-11 — every word of la asistente's set-up on oqupa.com. The web must read
// like the app: where the app's set-up (ASI-05, AsistenteSetupCopy and
// AsistenteCopy in oqupa/lib/models/1_domain/features/asistente/) says a thing,
// the words here are the same. Only what a computer needs is the website's
// own: Meta's window opens on this page, Google returns to it.
import type { QuietHours } from './setupService'

export const COPY = {
  flowTitle: 'Configurar tu asistente',

  // Intro (its title is the page's «Tu asistente», said once, as the app).
  pageTitle: 'Tu asistente',
  introLines: [
    'Responde a tus compradores, también de noche.',
    'Agenda visitas en los horarios que tú eliges.',
    'Te avisa aquí, en Oqupa, cuando alguien quiere hablar contigo.',
    'La primera semana, cada respuesta queda como borrador para que la revises.',
  ],
  start: 'EMPEZAR',
  startHint: 'Toma unos minutos.',

  // The one consent (Apple 5.1.2(i), Ley 29733; spec 06 §16.1): one act, one button, no checkbox.
  consentTitle: 'Tu asistente usa inteligencia artificial',
  sharesLead: 'Para responder por ti, Oqupa comparte:',
  shares: ['Tus chats con compradores', 'Tus propiedades', 'Tus horarios y tus visitas'],
  withLead: 'Con estas empresas de EE. UU.:',
  companies: [
    ['Anthropic (Claude)', 'Su inteligencia artificial escribe las respuestas.'],
    ['Meta', 'WhatsApp lleva los mensajes.'],
    ['OpenAI', 'Pasa las notas de voz a texto.'],
  ] as ReadonlyArray<readonly [string, string]>,
  onlyFor: 'Solo para que tu asistente funcione.',
  termsLink: 'Ver términos',
  accept: 'ACEPTO Y AUTORIZO',
  notNow: 'Ahora no',
  staleTerms: 'Los términos cambiaron. Vuelve a leerlos.',
  close: 'Cerrar',

  // Step 1 — WhatsApp Business through Meta (WA-01), on this page.
  waName: 'WhatsApp',
  waTitle: 'Conecta tu WhatsApp Business',
  waBody: 'Tu asistente responde desde tu mismo número. Sigues respondiendo desde tu WhatsApp Business cuando quieras.',
  waSteps: [
    'Se abre una ventana de Meta: entras con tu cuenta de Facebook.',
    'Eliges tu negocio y tu número.',
    'Escaneas el código con WhatsApp Business en tu celular.',
  ],
  waButton: 'CONTINUAR CON META',
  waNormal: 'Uso WhatsApp normal',
  waWaitTitle: 'Sigue en la ventana de Meta',
  waWaitBody: 'Al terminar, vuelves aquí.',
  waConnected: 'WhatsApp Business conectado',
  waTip: 'Apaga tus mensajes de bienvenida y de ausencia en WhatsApp Business. Así nadie recibe dos respuestas.',
  waDisconnectLead: 'Para desconectarlo, en WhatsApp Business:',
  waDisconnectTaps: ['Ajustes', 'Cuenta', 'Plataforma empresarial', 'Desconectar'],
  waFailed: 'No se pudo conectar',
  waFailedLine: 'Inténtalo otra vez y confirma en WhatsApp Business.',
  waNormalError: 'Este número usa WhatsApp normal',
  waNormalErrorLine: 'Tu asistente funciona con WhatsApp Business. Descárgala gratis, entra con tu mismo número y vuelve a intentarlo.',
  waBlocked: 'No pudimos abrir la ventana de Meta. Revisa que tu navegador no la bloquee y vuelve a cargar la página.',
  waLoadError: 'No pudimos ver tu WhatsApp. Vuelve a intentarlo.',
  tryAgain: 'INTENTAR OTRA VEZ',
  personalTitle: 'Solo funciona con WhatsApp Business',
  personalBody: 'Es gratis. Puedes pasar tu mismo número y tus chats en unos minutos.',
  personalAction: 'DESCARGAR WHATSAPP BUSINESS',
  personalLink: 'Descargar WhatsApp Business',
  iosStore: 'https://apps.apple.com/app/whatsapp-business/id1386412706',
  androidStore: 'https://play.google.com/store/apps/details?id=com.whatsapp.w4b',

  // Step 2 — Google Calendar (LEAD-05).
  calName: 'Calendario',
  calTitle: 'Conecta tu calendario',
  calBody: 'Así no agenda visitas cuando ya tienes algo, y cada visita aparece en tu calendario.',
  calButton: 'Continuar con Google',
  calTickBoth: 'En Google, marca las dos casillas.',
  calNo: 'No uso Google Calendar',
  calConnected: 'Google Calendar conectado',
  calOkLine: 'Las visitas aparecen en un calendario nuevo, «Visitas de Oqupa», dentro de tu Google Calendar.',
  calMissing: 'Falta un permiso',
  calMissingLine: 'Marca las dos casillas en Google.',
  calBackToGoogle: 'VOLVER A GOOGLE',
  calFailed: 'No se pudo conectar',
  calFailedLine: 'No se completó. Vuelve a Google y marca las dos casillas.',
  calNoneTitle: 'Sin calendario también funciona',
  calNoneBody: 'Agenda solo en los horarios que elijas. Cada visita queda en Visitas, aquí en Oqupa.',
  calConnectAfterAll: 'Conectar Google Calendar',
  calStartFailed: 'No pudimos abrir Google. Inténtalo de nuevo.',
  calLeaves: 'Se abre Google y luego vuelves aquí.',

  // Step 3 — visit hours (ASI-02's editor).
  hoursName: 'Horario de visitas',
  hoursBody: 'Solo ofrecerá estos horarios a tus compradores.',

  // Step 4 — Para ayudarte mejor, in her voice.
  prefsName: 'Para ayudarte mejor',
  quietQuestion: '¿Cuándo no quieres que te escriba a ti?',
  reportQuestion: '¿Te mando un resumen cada mañana?',
  followQuestion: 'Si un comprador deja de responder, ¿le escribo una vez más?',
  quietAnyHour: 'Escríbeme a cualquier hora',
  yes: 'Sí',
  no: 'No',
  answerAll: 'Responde las tres preguntas.',
  prefsNote: 'Cámbialo cuando quieras aquí o en nuestro chat.',

  // Step 5 — how she introduces herself.
  introduceName: 'Así se presenta',
  introduceTitle: 'Así se presenta',
  introduceBody: 'Es lo primero que lee quien te escribe.',
  introduceLabel: 'TU ASISTENTE ES',
  buyerHello: 'Hola, ¿sigue disponible la casa?',
  activate: 'ACTIVAR MI ASISTENTE',

  // Done.
  doneWhatsapp: 'WhatsApp Business',
  doneCalendar: 'Google Calendar',
  doneHours: 'Visitas',
  seeReports: 'IR A REPORTES',
  notConnected: 'Sin conectar',
  noHours: 'Sin horario',

  saveFailed: 'No se pudo guardar. Inténtalo de nuevo.',
  back: 'ATRÁS',
  next: 'SIGUIENTE',
  retry: 'VOLVER A INTENTAR',
  loadError: 'No pudimos cargar tu asistente.',
} as const

/** «Paso n de N · nombre». */
export const stepLine = (n: number, total: number, name: string): string => `Paso ${n} de ${total} · ${name}`

export const QUIET_CHOICES: ReadonlyArray<QuietHours | null> = [{ start: '22:00', end: '07:00' }, { start: '21:00', end: '08:00' }, null]
export const REPORT_CHOICES: ReadonlyArray<string | null> = ['07:00', '08:00', null]

export const quietChoice = (q: QuietHours | null): string => (q ? `De ${q.start} a ${q.end}` : COPY.quietAnyHour)
export const reportChoice = (t: string | null): string => (t === null ? 'No' : `Sí, a las ${t}`)

/** Her read-back of each answer (the app's, after each chip). */
export const quietSaid = (q: QuietHours | null): string =>
  q === null ? 'Te escribo a cualquier hora.' : `No te escribo de ${q.start} a ${q.end}.`
export const reportSaid = (t: string | null): string =>
  t === null ? 'No te mando el resumen de la mañana.' : `Te mando el resumen a las ${t}.`
export const followSaid = (on: boolean): string =>
  on ? 'Si un comprador deja de responder, le escribo una vez más.' : 'Si un comprador deja de responder, no le vuelvo a escribir.'

export const learnHello = (firstName: string): string =>
  firstName
    ? `Hola, ${firstName}. Te hago tres preguntas cortas para ayudarte a tu manera.`
    : 'Hola. Te hago tres preguntas cortas para ayudarte a tu manera.'

export const firstNameOf = (fullName: string): string => fullName.trim().split(/\s+/)[0] ?? ''

/** Her first message to a buyer (the server's disclosure, spec 06 §11.8), as the app shows it. */
export function firstMessage(introduceAs: 'la' | 'el', fullName: string): string {
  const full = fullName.trim()
  const first = firstNameOf(full)
  const who = introduceAs === 'el' ? 'el asistente virtual' : 'la asistente virtual'
  return `Hola, soy ${who} de ${full || 'su asesor'}. `
    + 'Le ayudo con datos de los inmuebles, fotos y visitas. '
    + `Si prefiere hablar con ${first || 'su asesor'}, escriba «asesor».`
}

export const readyTitle = (introduceAs: 'la' | 'el'): string =>
  introduceAs === 'el' ? 'Tu asistente está listo' : 'Tu asistente está lista'

export const readyBody = (introduceAs: 'la' | 'el'): string =>
  'La primera semana te deja cada respuesta como borrador para que la revises. '
  + `Después responde ${introduceAs === 'el' ? 'solo' : 'sola'}.`

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «Borradores hasta el 21 de diciembre», on Piura's clock (UTC−5, no DST). */
export function draftsUntil(iso: string): string {
  const t = new Date(Date.parse(iso) - 5 * 3_600_000)
  return `Borradores hasta el ${t.getUTCDate()} de ${MONTHS[t.getUTCMonth()]}`
}

/**
 * «+51 900 *** 104»: the country code, the first three digits, the last
 * three. Never the whole number on screen (the app's maskPhone).
 */
export function maskPhone(phone: string): string {
  const t = phone.trim()
  if (!t) return ''
  let cc: string | null = null
  let rest = t
  const m = /^\+(\d{1,3})[\s-]+/.exec(t)
  if (m) {
    cc = `+${m[1]}`
    rest = t.slice(m[0].length)
  } else if (t.startsWith('+51')) {
    cc = '+51'
    rest = t.slice(3)
  }
  const digits = rest.replace(/\D/g, '')
  if (digits.length < 7) return cc ? `${cc} ***` : '***'
  const masked = `${digits.slice(0, 3)} *** ${digits.slice(-3)}`
  return cc ? `${cc} ${masked}` : masked
}

/** The store for WhatsApp Business: the App Store on an iPhone or iPad, Google Play otherwise. */
export const storeLink = (userAgent: string): string =>
  /iPhone|iPad|iPod|Macintosh.*Mobile/.test(userAgent) ? COPY.iosStore : COPY.androidStore
