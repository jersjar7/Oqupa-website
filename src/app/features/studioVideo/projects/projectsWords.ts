// STU-WEB-PROJ — every word of Mis proyectos, the video page, Rehacer, the failure page and the Descargar o compartir sheet
// (storyboard Paso 6–9; concept w-ea-proyectos, w-z-ea-v-listo, m-w-z-ea-v-listo, b-z-ea-v-rehacer, w-ea-fallo, m-w-sb3-compartir).
// A refusal is shown in OUR words, keyed by the code the server sends; nothing else the server says is shown.
export const PROJECTS_PATH = '/app/estudio/proyectos'
export const projectPath = (id: string) => `${PROJECTS_PATH}/${encodeURIComponent(id)}`
export const CREATE_PATH = '/app/estudio'
export const MOVEMENTS_PATH = '/app/estudio/movimientos'
export const TERMS_PATH = '/terms'

export const GENERIC = 'Algo salió mal. Vuelve a intentarlo.'

export const LIST = {
  tab: 'Mis proyectos',
  title: 'Mis proyectos',
  search: 'Buscar por nombre de proyecto',
  loadFailed: 'No pudimos cargar tus proyectos. Revisa tu internet y vuelve a intentarlo.',
  retry: 'Reintentar',
  empty: 'Todavía no tienes proyectos.',
  emptyAction: 'Crear un video',
  nothingFound: 'No encontramos proyectos con ese nombre.',
  chips: { all: 'Todos', video: 'Videos', images: 'Imágenes', favorites: 'Favoritos', running: 'En proceso', drafts: 'Borradores' },
  kind: { video: 'Video', images: 'Imágenes', mixed: 'Video e imágenes' } as Record<string, string>,
  /** STU-SHAPE-WEB: the second line of a video card once the server names its shape. */
  shapeLine: { vertical: 'Video vertical 9:16', landscape: 'Video horizontal 16:9' } as Record<string, string>,
  state: { ready: 'Lista', running: 'Generando tu video', failed: 'No se completó', cancelled: 'Cancelado', draft: 'Borrador' },
  via: { oqupa_ia: 'Oqupa IA', chatgpt: 'ChatGPT', claude: 'Claude', template: 'Plantilla', direct: 'Oqupa' } as Record<string, string>,
  playing: 'Generando',
  openProject: (title: string) => `Abrir ${title}`,
}

export const PAGE = {
  back: 'Mis proyectos',
  video: 'Video',
  videoShape: { vertical: 'Video vertical', landscape: 'Video horizontal' },
  version: (n: number) => `versión ${n}`,
  seconds: (s: number) => `${s} s`,
  ready: 'Lista',
  failedChip: 'No se completó',
  download: 'Descargar',
  share: 'Compartir',
  downloading: 'Descargando…',
  play: 'Reproducir el video',
  videoLabel: (title: string) => `Video de ${title}`,
  loadFailed: 'No pudimos abrir este proyecto. Revisa tu internet y vuelve a intentarlo.',
  notFound: 'No encontramos este proyecto. Puede que lo hayan eliminado.',
  retry: 'Reintentar',
  downloadFailed: 'No pudimos descargar el video. Vuelve a intentarlo.',
  videoExpired: 'No pudimos cargar el video. Vuelve a intentarlo.',
}

export const CHOSEN = {
  title: 'Lo que elegiste',
  profilePhoto: 'Tu foto de perfil',
  agencyLogo: (name: string | null) => (name ? `Logo de ${name}` : 'Logo de tu inmobiliaria'),
  aiLabelWholeVideo: '«Hecho con IA» en todo el video',
  /** STU-SHAPE-WEB: the format and who presents (replace the stale «Voz en off»). */
  shape: { vertical: 'Formato vertical 9:16', landscape: 'Formato horizontal 16:9' },
  voiceOver: 'Voz en off',
  presenter: { woman: 'Presenta una mujer', man: 'Presenta un hombre' },
  showPhone: 'Tu teléfono',
  line: (text: string) => `«${text}»`,
  bestOf: (text: string) => `Lo mejor: ${text}`,
  on: 'Sí',
  off: 'No',
}

export const VERSIONS = {
  title: 'Versiones',
  version: (n: number) => `Versión ${n}`,
  current: 'Actual',
  first: 'La primera',
  restore: 'Restaurar',
  restoring: 'Restaurando…',
  restoreLabel: (n: number) => `Restaurar la versión ${n}`,
  restoreFailed: 'No pudimos restaurar esa versión. Vuelve a intentarlo.',
}

export const REDO = {
  title: 'Rehacer',
  free: (n: number) => (n === 1 ? '1 cambio gratis' : `${n} cambios gratis`),
  none: 'Sin cambios gratis',
  what: 'Qué cambiar',
  optional: '(opcional)',
  example: 'Por ejemplo: empieza con la piscina',
  exampleShort: 'Por ejemplo: más corto',
  count: (n: number) => `${n} / 100`,
  action: 'Rehacer gratis',
  sending: 'Enviando…',
  saves: (next: number, previous: number, more: boolean) => (more ? `Se guarda como versión ${next}. Las anteriores siguen disponibles.` : `Se guarda como versión ${next}. La versión ${previous} sigue disponible.`),
  used: 'Ya usaste los 2 cambios gratis de este video. Tus versiones siguen disponibles.',
  usedNew: 'Para otro cambio, crea un video nuevo.',
  usedNewLink: 'Crear un video nuevo',
  running: 'Rehaciendo tu video…',
  runningLine: 'Tu video actual sigue disponible. Te avisamos cuando esté listo.',
  failed: 'No pudimos rehacer tu video. Tu cambio gratis no se usó y tu video sigue igual.',
  retry: 'Intentar de nuevo',
  lineHelp: 'Escribe solo lo que quieres cambiar, sin teléfonos, enlaces ni correos.',
  inProgress: 'Ya hay un cambio de este video en curso.',
  rejectedLine: 'Escribe tu cambio sin teléfonos, enlaces ni correos.',
}

export const WORKING = {
  title: 'Creando tu video',
  line: 'Tarda un rato. Puedes salir de esta página y seguir usando Oqupa: te avisamos cuando esté listo.',
  chip: 'Generando',
}

export const FAILURE = {
  chip: 'No se completó',
  title: 'No pudimos completar tu proyecto.',
  line: 'Tus créditos han sido liberados automáticamente. Puedes intentarlo nuevamente cuando quieras.',
  movements: 'Ver movimientos',
  note: 'Intentar nuevamente abre la confirmación, con su costo. Tus fotos originales no cambian.',
  retry: 'Intentar nuevamente',
  back: 'Volver a mis proyectos',
}

export const CANCELLED = {
  chip: 'Cancelado',
  title: 'Este proyecto se canceló.',
  line: 'Tus créditos volvieron a tu saldo.',
}

export const SHARE = {
  title: 'Descargar o compartir',
  rows: {
    download: { title: 'Descargar', line: 'Se guarda en tu celular' },
    whatsapp: { title: 'Enviar por WhatsApp', line: 'Con tu mensaje y el enlace' },
    more: { title: 'Más aplicaciones', line: 'La hoja de tu celular' },
    copy: { title: 'Copiar enlace' },
  },
  message: (title: string, link: string) => `Mira esta propiedad en Oqupa: ${title}\n${link}`,
  copied: 'Enlace copiado.',
  copyFailed: 'No pudimos copiar el enlace. Vuelve a intentarlo.',
  downloaded: 'Listo, se guardó el video.',
  opened: 'Abrimos el video en otra pestaña. Guárdalo desde ahí.',
  failed: 'No pudimos descargar el video. Vuelve a intentarlo.',
}

/** The codes the server refuses with, in our words. Unknown code -> GENERIC. */
export const REFUSALS: Record<string, string> = {
  revisions_used: 'Ya usaste los 2 cambios gratis de este video.',
  in_progress: REDO.inProgress,
  not_found: PAGE.notFound,
  not_available: 'Esto todavía no está disponible.',
  invalid: REDO.rejectedLine,
  consent_required: 'Necesitamos tu permiso para usar IA antes de rehacer el video. Actívalo desde Estudio IA.',
  listing_inactive: 'La propiedad no está publicada ahora, por eso no podemos rehacer el video.',
  forbidden: 'No tienes permiso para hacer esto.',
  wrong_account: 'No tienes permiso para hacer esto.',
  rate_limited: 'Espera un momento y vuelve a intentarlo.',
}
