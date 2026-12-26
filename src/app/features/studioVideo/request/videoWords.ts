// STU-WEB-REQ — every word of the Estudio IA video request, as drawn (concept w-ea-crear, w-ea-consent, w-z-ea-fotos-*,
// w-z-ea-v-revisa and its Z72/Z73 info popovers, w-sb2-*; storyboard process-views/estudio-ia-video-flow.html Paso 1–5).
// The sentences of a refusal are fixed HERE, keyed by the code the server sends; nothing else it says is shown.
export const BACK_CREAR = 'Crear'
export const BACK_PROYECTOS = 'Mis proyectos'

export const CREAR = {
  title: '¿Qué quieres crear hoy?',
  placeholder: 'Describe lo que quieres crear...',
  pickProperty: 'Elegir propiedad',
  changeProperty: 'Cambiar propiedad',
  chipVideo: 'Video para Instagram',
  chipVideoText: 'Video para Instagram',
  create: 'Crear',
  busy: 'Creando…',
  tabCrear: 'Crear',
  tabProyectos: 'Mis proyectos',
  balance: 'Tu saldo',
  credits: 'créditos',
  pickTitle: 'Elige una propiedad',
  pickEmpty: 'No tienes propiedades publicadas para crear un video.',
  pickLoading: 'Cargando tus propiedades…',
  pickFailed: 'No pudimos cargar tus propiedades. Revisa tu internet y vuelve a intentarlo.',
  retry: 'Reintentar',
  needProperty: 'Elige primero la propiedad.',
}

export const CONSENT = {
  title: 'Crea con inteligencia artificial',
  body: 'Para analizar tus fotografías y crear contenido, Oqupa necesita compartir las imágenes y la información necesaria de tu propiedad con nuestros proveedores de inteligencia artificial.',
  more: 'Puedes consultar qué proveedores utilizamos, qué información reciben y cómo se procesa.',
  link: 'Conocer más sobre el uso de mis datos',
  authorize: 'Autorizar y continuar',
  notNow: 'Ahora no',
}

export const FOTOS = {
  title: 'Revisamos tus fotos',
  subtitle: (name: string, n: number) => `${name} · ${n} ${n === 1 ? 'foto' : 'fotos'}`,
  checking: 'Estamos revisando tus fotos. Tarda unos segundos.',
  allGood: (n: number) => `Tus ${n} fotos sirven para el video.`,
  originals: 'Tus fotos originales no cambian.',
  continue: 'Continuar',
  weak: (n: number) => (n === 1 ? '1 foto puede salir mal en el video.' : `${n} fotos pueden salir mal en el video.`),
  these: 'Estas fotos',
  theseWork: 'Estas sirven',
  omitNote: 'La foto que no muestra la propiedad no se usa en el video.',
  whatDo: '¿Qué hacemos?',
  upload: 'Subir mejores fotos',
  uploadNote: 'Se abren las fotos de tu propiedad.',
  improve: 'Mejorarlas con IA',
  fixFree: 'Arreglar luz y color',
  free: 'Gratis',
  fixAi: 'Mejorar con IA',
  fixAiNote: 'Solo cambia la foto en el video.',
  keep: 'Continuar así',
  keepNote: 'Usamos las fotos tal como están.',
  priceNote: 'Si marcas «Mejorar con IA», su costo se suma al del video y lo ves antes de generar.',
  credits: (n: number) => `${n} ${n === 1 ? 'crédito' : 'créditos'}`,
  fewTitle: 'Aún no podemos hacer el video.',
  fewBody: (n: number) => ` Necesitamos al menos 3 fotos que se puedan usar y esta propiedad tiene ${n}.`,
  uploadPhotos: 'Subir fotos',
  nothingCharged: 'No se cobra nada.',
  failed: 'No pudimos revisar tus fotos. No se cobró nada.',
  tryAgain: 'Volver a intentarlo',
  loadFailed: 'No pudimos cargar esta página. Revisa tu internet y vuelve a intentarlo.',
  gone: 'Esta propiedad ya no está disponible para crear un video.',
  closed: 'Este pedido ya terminó.',
}

/** The drawn reason under a weak photo, by the code the check sends. */
export const REASON: Record<string, string> = {
  too_dark: 'Oscura',
  blurry: 'Borrosa',
  tilted: 'Torcida',
  wrong_kind: 'No muestra la propiedad',
  duplicate: 'Repite otra foto',
  private_info: 'Muestra datos privados',
}
/** «La oscura y la borrosa.»: what the improvement is about, by reason. */
export const REASON_NOUN: Record<string, [string, string]> = {
  too_dark: ['la oscura', 'las oscuras'],
  blurry: ['la borrosa', 'las borrosas'],
  tilted: ['la torcida', 'las torcidas'],
}

/** STU-QUESTION (drawings-question): the question that replaces «Una línea tuya» when the server asks it. */
export const BESTOF = {
  label: '¿Qué es lo mejor de esta propiedad?',
  optional: '(opcional)',
  help: 'Nos ayuda a venderla mejor en tu video.',
  example: 'El sol entra a la cocina toda la mañana y el mercado está a dos cuadras.',
  max: 400,
  counterFrom: 340,
  limit: 'Llegaste al máximo.',
  error: 'Quita el teléfono o el enlace. El video no puede llevarlos.',
}

export const OPCIONES = {
  title: 'Revisa tu video',
  subtitle: 'Elige qué incluir. Aún no se ha gastado nada.',
  property: 'Propiedad',
  photos: 'Fotos',
  format: 'Formato',
  /** STU-SHAPE-WEB: the line under the preview, by shape (non-breaking spaces: «de 30 a 60» never breaks). */
  formatValue: { vertical: 'Vertical 9:16 · hasta\u00a090\u00a0segundos', landscape: 'Horizontal 16:9 · hasta\u00a090\u00a0segundos' },
  formatPhone: { vertical: 'vertical 9:16 · hasta 90 s', landscape: 'horizontal 16:9 · hasta 90 s' },
  shapeLabel: 'Formato',
  shapeTiles: {
    vertical: { name: 'Vertical 9:16', for: 'Reels, TikTok, estados', forPhone: 'Para Reels, TikTok y estados.' },
    landscape: { name: 'Horizontal 16:9', for: 'YouTube, web, TV', forPhone: 'Para YouTube, web y TV.' },
  },
  // Decision 2026-12-25 (ADR-121): Estudio never adds an AI label by itself and promises nothing about what AI never changes.
  aiNotice: 'Creamos movimiento, luz y ambiente con IA a partir de tus fotos.',
  terms: 'Términos',
  include: 'Qué incluir',
  profilePhoto: 'Incluir mi foto de perfil',
  agencyLogo: 'Incluir el logo de mi inmobiliaria',
  showPhone: 'Incluir mi teléfono verificado',
  aiLabel: 'Mostrar «Hecho con IA» en todo el video',
  presenter: 'Quién presenta el video',
  woman: 'Mujer',
  man: 'Hombre',
  yourLine: 'Una línea tuya',
  optional: '(opcional)',
  linePlaceholder: '¿Algo que destacar? Por ejemplo: la piscina',
  lineBad: 'Escribe solo palabras: sin teléfonos, enlaces ni correos.',
  notifyTitle: 'Te avisamos cuando esté listo',
  notifyApp: 'Notificación en la app',
  notifyEmail: 'Correo',
  notifyNone: 'Elige al menos una forma de avisarte.',
  takes: 'Tarda un rato. No tienes que esperar aquí.',
  cost: 'Costo',
  balance: 'Tu saldo',
  balanceAfter: 'Saldo después',
  missing: 'Te faltan',
  credits: (n: number) => `${n} ${n === 1 ? 'crédito' : 'créditos'}`,
  split: (video: number, ai: number, photos: number) => `${video} del video y ${ai} por mejorar ${photos} ${photos === 1 ? 'foto' : 'fotos'} con IA.`,
  includesChanges: 'Incluye 2 cambios gratis después de verlo.',
  includedFirst: 'Se usan primero tus créditos incluidos en Negocio.',
  fine: 'Los resultados generados con IA pueden variar. Una vez entregado el contenido solicitado, los créditos utilizados no se restituyen por preferencias personales. Si ocurre una falla técnica que impide la entrega, tus créditos se liberarán automáticamente.',
  generate: 'Generar video',
  generating: 'Generando…',
  buy: 'Comprar créditos',
  notEnough: 'No te alcanzan los créditos para esto.',
  back: 'Volver y cambiar',
  ask: 'Pedir aprobación',
  askStrip: 'Tu inmobiliaria pide aprobación para gastar créditos.',
  askSent: 'Pedimos la aprobación. Tu pedido espera hasta 72 horas.',
  askHours: 'Tu pedido espera hasta 72 horas.',
  bought: (n: number) => `Listo: se sumaron ${n} créditos a tu saldo.`,
  seeBalance: 'Ver saldo',
  confirming: 'Estamos confirmando tu pago…',
  payFailed: 'El pago no se completó. Puedes intentarlo de nuevo.',
  retry: 'Reintentar',
  cancelled: 'Cancelaste este proyecto antes de empezar. Tus créditos se liberaron.',
  expired: 'El precio cambió. Revisa el costo y vuelve a tocar Generar video.',
  loadFailed: 'No pudimos cargar esta página. Revisa tu internet y vuelve a intentarlo.',
}

/** The info icon at the end of each option (Z72, Z73): the label of the button and the popover's sentence. */
export const INFO = {
  label: (option: string) => `Qué significa: ${option}`,
  profilePhoto: 'Tu foto aparece en el cierre del video, para que sepan con quién hablar.',
  agencyLogo: 'El logo de tu inmobiliaria aparece en el cierre del video.',
  aiLabel: 'Pone la etiqueta «Hecho con IA» durante todo el video.',
  // Provisional: Jerson's decision (verified phone, opt-in, off by default); replace with the drawing's words when it lands.
  showPhone: 'Tu número verificado aparece en el cierre del video para que te llamen o escriban.',
}

export const PROGRESO = {
  title: 'Creando tu video',
  inProgress: 'En proceso',
  reserved: (n: number) => `Reservamos ${n} créditos para tu video. Se usan cuando esté listo.`,
  reservedOne: 'Reservamos 1 crédito para tu video. Se usa cuando esté listo.',
  movements: 'Ver movimientos',
  stages: ['Analizando tus fotos', 'Preparando tu proyecto', 'Generando tu video', 'Preparando la música', 'Editando tu video'] as const,
  placeholder: 'Tu video aparece aquí',
  placeholderSub: 'cuando esté listo',
  leave: 'Tarda un rato. Puedes salir de esta página y seguir usando Oqupa: te avisamos cuando esté listo.',
  stay: 'Seguir en Oqupa',
  cancel: 'Cancelar proyecto',
  started: 'Ya empezamos a crearlo.',
  started2: ' Ya no se puede cancelar.',
  cancelTitle: '¿Cancelar este proyecto?',
  cancelBody: (n: number | null) => (n ? ['Todavía no gastamos nada en crearlo. Tus ', `${n} créditos`, ' se liberan y lo que elegiste queda guardado.'] : ['Todavía no gastamos nada en crearlo. Tus créditos se liberan y lo que elegiste queda guardado.']),
  cancelBack: 'Volver',
  cancelConfirm: 'Cancelar proyecto',
  ready: 'Tu video está listo.',
  seeVideo: 'Ver video',
  failed: 'No pudimos completar tu proyecto. Tus créditos se liberaron.',
  cancelledNow: 'Este proyecto se canceló. Tus créditos se liberaron.',
  loadFailed: 'No pudimos cargar esta página. Revisa tu internet y vuelve a intentarlo.',
  retry: 'Reintentar',
}

/** Our words for the server's refusal codes of the video commands (never the server's own text). */
export const REFUSALS: Record<string, string> = {
  best_of_invalid: BESTOF.error,
  not_available: 'Esta opción todavía no está disponible.',
  consent_required: 'Necesitamos tu permiso para usar inteligencia artificial.',
  too_few_photos: 'La propiedad necesita al menos 3 fotos que se puedan usar.',
  listing_inactive: 'La propiedad no está publicada ahora.',
  not_found: 'No encontramos esa propiedad.',
  limit_reached: 'Llegaste al límite de videos por hoy. Vuelve a intentarlo mañana.',
  not_ready: 'Todavía estamos revisando tus fotos.',
  choice_needed: 'Elige qué hacer con las fotos débiles.',
  stale: 'Las fotos cambiaron. Vuelve a empezar para revisarlas otra vez.',
  invalid: 'Revisa lo que escribiste e inténtalo otra vez.',
  insufficient_credits: 'No te alcanzan los créditos para esto.',
  quote_expired: 'El precio cambió. Revisa el costo y vuelve a tocar Generar video.',
  already_started: 'Ya empezamos a crearlo.',
  frozen: 'Tu cuenta está en pausa.',
  limit: 'Llegaste a un límite de uso. Inténtalo más tarde.',
  error: 'No pudimos completar esto. Vuelve a intentarlo.',
}
export const refusalWords = (code: string): string => REFUSALS[code] ?? REFUSALS.error!
