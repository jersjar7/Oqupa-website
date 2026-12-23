/**
 * PUB-29 — the RUC screens' words and small pure rules (concept M2–M5).
 *
 * The decisions themselves are the server's (TEAM-02, oqupa/functions
 * lib/ruc-review.js, Oqupa-Platform platform spec 18). The messages below
 * mirror, word for word, the emails that server sends (spec 18 §6), so the
 * reviewer reads what the person will receive before pressing the button. If
 * the server's wording changes, change it here too (rucWords.test pins it).
 */
import type { RucRowDetails } from '../opsApi'

/** SUNAT's Consulta RUC. It cannot be embedded or read by a machine: it opens in a new tab. */
export const CONSULTA_RUC_URL = 'https://e-consultaruc.sunat.gob.pe/cl-ti-itmrconsruc/FrameCriterioBusquedaWeb.jsp'

export const rucQueueHref = '/app/equipo-oqupa/verificar-ruc'
export const rucCaseHref = (caseId: string) => `${rucQueueHref}/${encodeURIComponent(caseId)}`

/** «NH» for Norte Hogar: the first letters of the first two words. */
export function initialsOf(name: string | null | undefined): string {
  const words = String(name ?? '').split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean)
  return words.slice(0, 2).map((w) => [...w][0]!).join('').toUpperCase()
}

/** SUNAT writes in capitals: «NO HABIDO» → «No habido». */
export function sunatWord(v: string | null | undefined): string {
  if (!v) return '—'
  const s = v.trim().toLowerCase()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export type PadronTone = 'ok' | 'bad' | 'unchecked'

/**
 * The «En SUNAT» cell of a queue row. Only ACTIVO and HABIDO can be verified,
 * so anything else the padrón said is red; a padrón that never answered is
 * unchecked (read it by hand), never «fine».
 */
export function padronCell(r: Pick<RucRowDetails, 'check' | 'estado' | 'condicion'>): { text: string; tone: PadronTone } {
  if (r.check === 'unchecked') return { text: 'Sin padrón: revisar a mano', tone: 'unchecked' }
  const text = `${sunatWord(r.estado)} · ${sunatWord(r.condicion)}`
  return { text, tone: r.check === 'ok' ? 'ok' : 'bad' }
}

/** A row's due pill wording for a case waiting for a document: the 1-day clock is stopped. */
export const WAITING_LINE = 'Esperando un documento'

export type Bytes = number | null | undefined
export function sizeLabel(bytes: Bytes): string {
  if (typeof bytes !== 'number' || bytes < 0) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

export function typeLabel(contentType: string | null | undefined): string {
  if (contentType === 'application/pdf') return 'PDF'
  if (contentType === 'image/jpeg') return 'JPG'
  if (contentType === 'image/png') return 'PNG'
  if (contentType === 'image/webp') return 'WEBP'
  return 'Archivo'
}

// ── What the person receives (spec 18 §6, the server's emailSpec) ───────────

export const MEANWHILE = 'Mientras tanto, tu inmobiliaria funciona igual, sin la insignia de verificada.'

export interface Message { subject: string; body: string[]; button?: string }

export function approvedMessage(name: string): Message {
  return {
    subject: `${name} está verificada`,
    body: [`Revisamos el RUC de ${name} en SUNAT y confirmamos que eres su representante legal. Tu inmobiliaria ya figura como verificada en Oqupa.`],
    button: 'Ver mi inmobiliaria',
  }
}

export type AskDoc = 'vigencia_poder' | 'other'

export function askedMessage(name: string, doc: AskDoc, docLabel = ''): Message {
  const label = docLabel.trim().replace(/\s+/g, ' ') || '…'
  return {
    subject: `Falta un documento para verificar ${name}`,
    body: [
      doc === 'vigencia_poder'
        ? `Para confirmar que representas a ${name}, necesitamos tu vigencia de poder de SUNARP. Súbela y la revisamos en un día hábil.`
        : `Para confirmar que representas a ${name}, necesitamos este documento: ${label}. Súbelo y lo revisamos en un día hábil.`,
      'Puede ser una foto o un PDF de hasta 10 MB. El enlace sirve una sola vez y vence en 7 días. Solo lo ve nuestro equipo de verificación, y lo borramos al terminar la revisión.',
      MEANWHILE,
    ],
    button: 'Subir documento',
  }
}

export type RejectReason = 'not_representative' | 'ruc_not_active' | 'other'

export const REJECT_REASONS: { value: RejectReason; title: string; description: string }[] = [
  { value: 'not_representative', title: 'En SUNAT figura otra persona', description: 'Quien lo pide no está entre los representantes legales.' },
  { value: 'ruc_not_active', title: 'El RUC no está activo o no es habido', description: 'Solo verificamos un RUC activo y habido.' },
  { value: 'other', title: 'Otro motivo', description: 'Escribes el motivo en una frase.' },
]

/** «R. Z.» from what the reviewer typed, or null — the server's rule (a name never gets through). */
export function normalizeRepInitials(v: string): string | null {
  const s = v.normalize('NFC').trim()
  let letters: string[]
  if (/[.\s]/u.test(s)) {
    if (/[^\p{L}.\s]/u.test(s)) return null
    const tokens = s.split(/[.\s]+/u).filter(Boolean)
    if (!tokens.every((t) => /^\p{L}$/u.test(t))) return null
    letters = tokens
  } else if (/^\p{L}{2}$/u.test(s) && (s === s.toUpperCase() || s === s.toLowerCase())) {
    letters = [...s]
  } else return null
  if (letters.length < 2 || letters.length > 4) return null
  return `${letters.map((c) => c.toUpperCase()).join('. ')}.`
}

export function rejectedMessage(name: string, reason: RejectReason, reasonText = '', initials = ''): Message {
  // The concept's «Falta un paso» (stories-ops-mail §4): who SUNAT shows, by initials only.
  const rep = reason === 'not_representative' ? normalizeRepInitials(initials) : null
  if (rep) {
    return {
      subject: `Falta un paso para verificar ${name}`,
      body: [
        `Confirmamos que eres tú, pero no figuras como representante legal del RUC de ${name}.`,
        `En SUNAT figura ${rep} Envíale el enlace y verifica ${name} desde su celular.`,
        'Mientras tanto, tu inmobiliaria funciona igual, sin la insignia.',
      ],
      button: 'Enviarle el enlace',
    }
  }
  const why = reason === 'not_representative'
    ? `Revisamos el RUC de ${name} en SUNAT y no figuras entre sus representantes legales. Si una vigencia de poder de SUNARP te autoriza a representarla, escríbenos a equipo@oqupa.com y te enviaremos un enlace privado para subirla. No la adjuntes a un correo.`
    : reason === 'ruc_not_active'
      ? `En SUNAT, el RUC de ${name} no figura como activo y habido: o no está activo, o SUNAT no encuentra a la empresa en su domicilio fiscal. Cuando SUNAT lo actualice, escríbenos a equipo@oqupa.com y lo revisamos de nuevo.`
      // Empty until the reviewer writes it; the preview shows a placeholder.
      : reasonText.trim().replace(/\s+/g, ' ')
  return {
    subject: `No pudimos verificar ${name}`,
    body: [why, MEANWHILE],
    button: reason === 'other' ? undefined : 'Escribir al equipo',
  }
}

/** The limits the server enforces (spec 18 §4), checked here first to say so before sending. */
export const LIMITS = {
  repName: [3, 120] as const,
  repRole: [2, 80] as const,
  docLabel: [3, 80] as const,
  reasonText: [10, 300] as const,
}

export function cleanLength(v: string): number {
  return v.trim().replace(/\s+/g, ' ').length
}

export function within(v: string, [min, max]: readonly [number, number]): boolean {
  const n = cleanLength(v)
  return n >= min && n <= max
}

// ── What the screen says after a decision ───────────────────────────────────

export type DecideOutcome =
  | { status: 'approved' | 'asked' | 'rejected' | 'reopened'; caseId: string; version: number; mailQueued: boolean }
  | { status: 'stale'; caseId: string; version?: number }
  | { status: 'not-holder' | 'closed' | 'not-reopenable'; caseId: string }
  | { status: 'not-pending'; caseId: string; closed?: boolean }

export function outcomeLine(out: DecideOutcome, name: string): { kind: 'done' | 'error'; message: string } {
  const noMail = 'mailQueued' in out && out.mailQueued === false ? ' No le enviamos correo: su correo no está verificado.' : ''
  switch (out.status) {
    case 'approved': return { kind: 'done', message: `${name} está verificada.${noMail}` }
    case 'asked': return { kind: 'done', message: 'Pedimos el documento. El plazo se detiene hasta que llegue.' }
    case 'rejected': return { kind: 'done', message: `Rechazaste la verificación de ${name}.${noMail}` }
    case 'reopened': return { kind: 'done', message: 'Reabriste el caso. La insignia se quitó hasta que decidas de nuevo.' }
    case 'stale': return { kind: 'error', message: 'El caso cambió mientras lo mirabas. Lo recargamos: revisa y vuelve a decidir.' }
    case 'not-holder': return { kind: 'error', message: 'Ya no tienes este caso. Tómalo para decidir.' }
    case 'closed': return { kind: 'error', message: 'Este caso ya se cerró.' }
    case 'not-reopenable': return { kind: 'error', message: 'Este caso ya no se puede reabrir.' }
    case 'not-pending': return { kind: 'error', message: 'Esta inmobiliaria ya no espera verificación: cerramos el caso sin decidir.' }
  }
}

// ── When it arrived (Lima, UTC−5 all year) ──────────────────────────────────

const LIMA_MS = 5 * 3600_000
const DAY_MS = 24 * 3600_000
const DOW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']
const limaDay = (ms: number) => Math.floor((ms - LIMA_MS) / DAY_MS)
const limaClock = (ms: number) => {
  const d = new Date(ms - LIMA_MS)
  return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** «Hoy 9:30», «Ayer 17:00», «lun 14 dic 10:40». */
export function whenLabel(ms: number | null | undefined, nowMs: number): string {
  if (typeof ms !== 'number') return '—'
  const days = limaDay(nowMs) - limaDay(ms)
  if (days === 0) return `Hoy ${limaClock(ms)}`
  if (days === 1) return `Ayer ${limaClock(ms)}`
  const d = new Date(ms - LIMA_MS)
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${limaClock(ms)}`
}

/** «22 de diciembre» (Lima) — when an upload link dies. */
export function dayLabel(ms: number | null | undefined): string {
  if (typeof ms !== 'number') return '—'
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  const d = new Date(ms - LIMA_MS)
  return `${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`
}

/** «Google · Apple», for the sign-in methods. */
export function providersLabel(providers: string[]): string {
  const NAMES: Record<string, string> = { 'google.com': 'Google', 'apple.com': 'Apple', password: 'Correo', phone: 'Celular' }
  const words = [...new Set(providers.map((p) => NAMES[p] ?? 'Otro'))]
  return words.length ? words.join(' · ') : '—'
}
