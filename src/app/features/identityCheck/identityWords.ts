// NEG-44 — the words of «Verificar la inmobiliaria» on a computer (concept F78–F84, Web PDF pp. 392–398), the
// app's words (H12–H20). Two lines differ from the drawing on purpose, both because the drawing promises
// something we cannot yet stand behind (Jerson to confirm):
//  - the drawing says the selfie is compared «con RENIEC». Didit has not confirmed a registry match in writing
//    (V-16, spec 20 §4), so we say it is compared with the photo of the DNI, as the consent text (leg-b-4F) does.
//  - the drawing says «Puedes retirar tu permiso en Ajustes». Ajustes has no such control; the consent text says
//    to write to admin@oqupa.com, so we say that.

/** The consent wording the server demands (identity-checks.js CONSENT_VERSION). */
export const CONSENT_TEXT_VERSION = 'leg-b-4F-2026-12-14'

export const ADMIN_EMAIL = 'admin@oqupa.com'

export const INTRO_WORDS = {
  title: 'Confirma que eres tú',
  lead: 'Así tu página muestra “Verificada”. Toma 2 minutos.',
  steps: [
    { title: '1. Foto del frente de tu DNI', note: 'Dentro del marco, sin reflejos.' },
    { title: '2. Una selfie en vivo', note: 'La comparamos con la foto de tu DNI.' },
    { title: '3. Revisamos el RUC', note: 'Una persona confirma que representas a la inmobiliaria.' },
  ],
  privacy: 'Borramos tus fotos cuando termina la verificación, incluida la revisión de una persona si la pides.',
  later: 'Ahora no',
  go: 'Continuar',
} as const

export const CONSENT_WORDS = {
  title: 'Tu rostro es un dato sensible',
  lead: 'Didit, nuestro proveedor, toma una foto de tu DNI y una selfie y las compara. Procesa las imágenes fuera del Perú.',
  points: [
    'Borramos las fotos cuando termina la verificación, incluida la revisión de una persona.',
    'Lo decide un sistema automático; una persona puede revisarlo.',
    `Puedes retirar tu permiso escribiendo a ${ADMIN_EMAIL}.`,
  ],
  nameLabel: 'Nombre completo',
  dniLabel: 'DNI',
  dniPlaceholder: '8 dígitos',
  box: 'Autorizo expresamente a Oqupa LLC a tratar la imagen de mi rostro y de mi DNI para verificar mi identidad, como dice la ',
  boxLink: 'Política de privacidad',
  later: 'Ahora no',
  go: 'Aceptar y continuar',
} as const

export const PHONE_WORDS = {
  title: 'Sigue en tu celular',
  lead: 'La foto del DNI y la selfie salen mejor con la cámara del celular. Escanea este código con tu celular y sigue ahí.',
  waiting: 'Esperando a tu celular…',
  waitingNote: 'Cuando termines allá, esta página sigue sola.',
  useComputer: 'Mejor uso la cámara de esta computadora',
  expires: 'Vence en 10 minutos',
  qrLabel: 'Código QR para seguir la verificación en tu celular',
} as const

export const OK_WORDS = {
  title: 'Confirmamos que eres tú',
  body: (name: string) => `Revisamos el RUC en 1 día hábil y te avisamos cuando ${name} esté verificada. Ya borramos tus fotos.`,
  done: 'Listo',
} as const

export const FAIL_WORDS = {
  title: 'No pudimos confirmar que eres tú',
  body: 'Prueba de nuevo con buena luz y tu DNI sin reflejos. Si crees que es un error, una persona del equipo puede revisar las mismas fotos.',
  bodyNoReview: 'Prueba de nuevo con buena luz y tu DNI sin reflejos.',
  again: 'Intentar de nuevo',
  review: 'Pedir revisión de una persona',
} as const

export const REVIEW_WORDS = {
  title: 'Una persona lo revisa',
  body: 'Te avisamos en 1 día hábil. Mientras tanto, todo lo demás sigue igual. Borramos tus fotos al terminar la revisión.',
  done: 'Listo',
} as const

export const NOT_REP_WORDS = {
  title: 'No figuras como representante',
  body: (ruc: string, name: string) => `Revisamos el RUC ${ruc} y figura otra persona. Pídele que verifique ${name} con su propia cuenta.`,
  who: 'Representante en el RUC',
  copy: 'Copiar enlace',
  copied: 'Enlace copiado',
  send: 'Enviarle el enlace',
  later: 'Ahora no',
} as const

export const CLOSE_LABEL = 'Cerrar'
export const header = (name: string) => `Verificar ${name}`

/** Z52–Z54 (Batch D2): where the titular is offered the check. */
export const OFFER_WORDS = {
  created: 'Tu página ya está en Oqupa. Falta un paso para que diga «Verificada»: confirmar que eres tú.',
  go: 'Verificar la inmobiliaria',
  later: 'Ahora no',
  bannerTitle: 'Confirma que eres tú para mostrar «Verificada»',
  bannerNote: 'Toma 2 minutos. Tu página y tus propiedades siguen visibles mientras tanto.',
} as const
export const VERIFY_PATH = '/negocio/verificar'

/** What she sees when a call fails without one of the server's own sentences. */
export const GENERIC_ERROR = 'No pudimos completar el pedido. Intenta de nuevo.'
