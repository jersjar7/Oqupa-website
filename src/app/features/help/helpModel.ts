// DISC-12 — the website help centre (concept w-x-help, w-x-helpcontact,
// m-w-help). The articles are DISC-30's approved Spanish (platform repo
// content/help/articles.es.json, approved by Jerson 2026-12-10), copied here
// unchanged: never reword them in this repo — change the platform file and
// copy it again. There is no payments topic, by design.
import data from './articles.es.json'

/** F-07 switch for the new help centre (`config/capabilities.switches`). Off on production. */
export const HELP_CENTRE_SWITCH = 'helpCentre'
/** DISC-08s's switch: the server's Escríbenos door (sendSupportMessage). */
export const SUPPORT_SWITCH = 'supportMessages'

export const HELP_PATH = '/ayuda'
export const SUPPORT_EMAIL = 'admin@oqupa.com'

export type Block =
  | { type: 'p'; text: string }
  | { type: 'steps'; items: string[] }
  | { type: 'platforms'; app: string | null; web: string | null }
  | { type: 'link'; label: string; url: string }

export interface Topic { id: string; title: string; order: number }

export interface Article {
  id: string
  topic: string
  order: number
  title: string
  platforms: string[]
  body: Block[]
  related: string[]
}

/**
 * What the website shows of a body: a `platforms` block keeps only its web
 * line (dropped when it has none); every other block as written.
 */
export function webBody(body: Block[]): Block[] {
  return body.filter((b) => b.type !== 'platforms' || (typeof b.web === 'string' && b.web.trim() !== ''))
}

const raw = data as unknown as { topics: Topic[]; articles: Article[] }

/** The articles that apply on the website, in topic order then article order. */
export const ARTICLES: Article[] = raw.articles
  .filter((a) => a.platforms.includes('web'))
  .map((a) => ({ ...a, body: webBody(a.body as Block[]) }))

const topicIds = new Set(ARTICLES.map((a) => a.topic))
export const TOPICS: Topic[] = [...raw.topics]
  .filter((t) => topicIds.has(t.id))
  .sort((a, b) => a.order - b.order)

/** One short line under each topic's name on its card (concept w-x-help). */
export const TOPIC_LINES: Record<string, string> = {
  buscar: 'Mapa, filtros y lista',
  contactar: 'WhatsApp y reportes',
  publicar: 'Publicar y editar',
  guardados: 'Guardar propiedades',
  privacidad: 'Tu número y tus datos',
  cuenta: 'Crear, entrar y eliminar',
}

export function topicById(id: string | null | undefined): Topic | undefined {
  return TOPICS.find((t) => t.id === id)
}

export function articleById(id: string | null | undefined): Article | undefined {
  return ARTICLES.find((a) => a.id === id)
}

export function articlesOf(topicId: string): Article[] {
  return ARTICLES.filter((a) => a.topic === topicId).sort((a, b) => a.order - b.order)
}

/** Lower case, no accents (ñ counts as n), so «contrasena» finds «contraseña». */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

// Words too common to tell questions apart.
const STOP = new Set([
  'a', 'al', 'como', 'con', 'cual', 'de', 'del', 'el', 'en', 'es', 'la', 'las', 'lo', 'los', 'me', 'mi', 'mis',
  'no', 'o', 'para', 'por', 'que', 'se', 'si', 'su', 'sus', 'te', 'tu', 'tus', 'un', 'una', 'y', 'yo', 'puedo',
  'hago', 'hacer', 'quiero',
])

function blockText(b: Block): string {
  if (b.type === 'p') return b.text
  if (b.type === 'steps') return b.items.join(' ')
  if (b.type === 'platforms') return b.web ?? ''
  return b.label
}

const INDEX = ARTICLES.map((a) => ({
  article: a,
  title: fold(a.title),
  body: fold(a.body.map(blockText).join(' ')),
}))

/**
 * The questions that match what was typed. Every meaningful word must appear
 * in the question or its answer (as the start of a word, so «cuen» finds
 * «cuenta»); a word in the question counts more. Best first.
 */
export function searchArticles(query: string): Article[] {
  const all = fold(query).split(/[^a-z0-9]+/).filter(Boolean)
  const words = all.filter((w) => !STOP.has(w))
  const terms = words.length ? words : all
  if (!terms.length) return []
  const startsWord = (hay: string, w: string) => new RegExp(`(^|[^a-z0-9])${w}`).test(hay)
  const scored: { a: Article; score: number }[] = []
  for (const { article, title, body } of INDEX) {
    let score = 0
    let ok = true
    for (const w of terms) {
      if (startsWord(title, w)) score += 3
      else if (startsWord(body, w)) score += 1
      else { ok = false; break }
    }
    if (ok) scored.push({ a: article, score })
  }
  return scored
    .sort((x, y) => y.score - x.score || ARTICLES.indexOf(x.a) - ARTICLES.indexOf(y.a))
    .map((s) => s.a)
}

/**
 * Escríbenos topics: the ids and the subject lines are the server's
 * (oqupa/functions/lib/support-messages.js TOPICS); the chip says it short.
 * No payments topic.
 */
export const CONTACT_TOPICS: { id: string; label: string }[] = [
  { id: 'publicar', label: 'Publicar' },
  { id: 'buscar', label: 'Buscar' },
  { id: 'contactar', label: 'Contactar' },
  { id: 'cuenta', label: 'Mi cuenta' },
  { id: 'problema', label: 'Algo no funciona' },
  { id: 'otro', label: 'Otro' },
]

/** The Escríbenos topic that fits a help topic, when one does. */
export function contactTopicFor(helpTopic: string | undefined): string | null {
  if (!helpTopic) return null
  if (helpTopic === 'guardados') return 'buscar'
  if (helpTopic === 'privacidad') return 'cuenta'
  return CONTACT_TOPICS.some((t) => t.id === helpTopic) ? helpTopic : null
}

export const MESSAGE_MAX = 4000
export const MAX_PHOTOS = 3
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'] as const

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/

/** The server's own check: one plain address. */
export function isPlainEmail(v: string): boolean {
  const t = v.trim()
  return t.length <= 254 && EMAIL_RE.test(t)
}

export const WORDS = {
  messageNeeded: 'Cuéntanos en qué podemos ayudarte.',
  emailNeeded: 'Escribe tu correo para que podamos responderte.',
  emailInvalid: 'Revisa tu correo: escribe una sola dirección, como nombre@correo.com.',
  photoType: 'Solo fotos JPG, PNG, WEBP o HEIC.',
  photoSize: 'Cada foto puede pesar hasta 10 MB.',
  photoCount: 'Puedes adjuntar hasta 3 fotos.',
  failed: 'No pudimos enviar tu mensaje. Vuelve a intentarlo o escríbenos a admin@oqupa.com.',
} as const

/** Why a photo cannot be attached, or null. */
export function photoProblem(f: { type: string; size: number }): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(f.type)) return WORDS.photoType
  if (f.size < 1 || f.size > PHOTO_MAX_BYTES) return WORDS.photoSize
  return null
}
