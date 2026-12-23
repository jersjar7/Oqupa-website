/**
 * PUB-30 — the identity review's words (concept M7, M8) and the small pure
 * rules behind them. The emails are the server's (oqupa/functions
 * lib/identity-review.js emailSpec; Oqupa-social-concept research/
 * stories-ops-mail.md §3), shown to the reviewer before she decides.
 */
import type { Message } from '../ruc/rucWords'
import type { DecideOutcome, Decision } from './identityApi'

export const identityCaseHref = (caseId: string) => `/app/equipo-oqupa/identidad/${encodeURIComponent(caseId)}`

export const CHOICES: { value: Decision; title: string; description?: string }[] = [
  { value: 'same', title: 'Sí, es la misma persona' },
  { value: 'unclear', title: 'No se ve bien', description: 'Puede intentarlo otra vez.' },
  { value: 'different', title: 'No es la misma persona', description: 'Decisión final.' },
]

const PHOTOS = 'Tus fotos: Ya las borramos.'
const CLOSING = 'Todo lo demás en Oqupa sigue funcionando.'

/** The email each outcome sends. `outcome` is the decision, or `vencido` for the system's own. */
export function identityMessage(
  outcome: Decision | 'vencido', { purpose, subjectLabel }: { purpose?: string | null; subjectLabel?: string | null } = {},
): Message {
  if (outcome === 'same') {
    return {
      subject: 'Revisamos tu verificación',
      body: [
        'Confirmamos que eres tú',
        'Una persona de nuestro equipo revisó tu verificación, como pediste. Tu identidad quedó confirmada.',
        PHOTOS,
        ...(purpose === 'inmobiliaria_creator' && subjectLabel ? [`Ahora revisamos el RUC de ${subjectLabel}. Te escribimos en un día hábil.`] : []),
      ],
    }
  }
  if (outcome === 'unclear') {
    return {
      subject: 'No pudimos confirmar tu identidad',
      body: ['Una persona de nuestro equipo revisó tu verificación. La foto del DNI no se lee bien, así que no pudimos compararla con tu selfie.', PHOTOS, 'Consejo: foto del DNI de frente, con buena luz y sin reflejos.', CLOSING],
      button: 'Intentar de nuevo',
    }
  }
  if (outcome === 'different') {
    return {
      subject: 'No pudimos confirmar tu identidad',
      body: ['Una persona de nuestro equipo revisó tu verificación. La selfie no coincide con la foto del DNI, así que no podemos confirmar que eres tú.', PHOTOS, 'Si crees que es un error, responde a este correo.', CLOSING],
    }
  }
  return {
    subject: 'No alcanzamos a revisar tu verificación',
    body: ['Lo sentimos: no la revisamos a tiempo, así que borramos tus fotos.'],
    button: 'Intentar de nuevo',
  }
}

/** The closed case's own word (the engine's, not the decision's). */
export function outcomeWord(o: string | null | undefined): string {
  switch (o) {
    case 'approved': return 'Es la misma persona'
    case 'retry': return 'No se ve bien'
    case 'declined': return 'No es la misma persona'
    case 'vencido': return 'Nadie la revisó a tiempo'
    case 'void': return 'Cerrado sin decidir'
    default: return 'Decidido'
  }
}

/** The decision a closed outcome came from, to show the email that was sent. */
export function decisionOfOutcome(o: string | null | undefined): Decision | 'vencido' | null {
  return o === 'approved' ? 'same' : o === 'retry' ? 'unclear' : o === 'declined' ? 'different' : o === 'vencido' ? 'vencido' : null
}

export const decisionWord = (d: string | null | undefined) => outcomeWord(d === 'same' ? 'approved' : d === 'unclear' ? 'retry' : d === 'different' ? 'declined' : null)

/** What is being verified — never a name (the name is shown to the holder only). */
export function purposeLine(purpose: string | null | undefined, subjectLabel: string | null | undefined): string {
  if (purpose === 'inmobiliaria_creator') return subjectLabel ? `Crea la inmobiliaria ${subjectLabel}` : 'Crea una inmobiliaria'
  if (purpose === 'owner_takedown') return 'Dueño que retira una publicación'
  if (purpose === 'owner_house') return 'Dueño de una casa'
  return 'Verificación de identidad'
}

const LIMA_MS = 5 * 3600_000
const DOW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']

/** «vie 18 dic a las 7:40» (Lima). */
export function autoDeleteLine(ms: number): string {
  const d = new Date(ms - LIMA_MS)
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} a las ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** What the screen says after a decision. */
export function identityOutcomeLine(out: DecideOutcome): { kind: 'done' | 'error'; message: string } {
  switch (out.status) {
    case 'decided': return { kind: 'done', message: 'Fotos borradas en Didit.' }
    case 'deleting': return { kind: 'error', message: 'Guardamos tu decisión, pero Didit aún no confirmó el borrado. Lo reintentamos solos; el caso sigue abierto.' }
    case 'superseded': return { kind: 'error', message: 'La verificación ya terminó por otro lado: cerramos el caso sin avisar de nuevo.' }
    case 'stale': return { kind: 'error', message: 'El caso cambió mientras lo mirabas. Lo recargamos: revisa y vuelve a decidir.' }
    case 'not-holder': return { kind: 'error', message: 'Ya no tienes este caso. Tómalo para decidir.' }
    case 'closed': return { kind: 'error', message: 'Este caso ya se cerró.' }
    case 'already-decided': return { kind: 'error', message: 'Otra persona ya decidió este caso. Esperamos que Didit borre las fotos.' }
    case 'not-ready': return { kind: 'error', message: 'La persona aún no terminó de pedir la revisión. Intenta en un momento.' }
    case 'not-pending': return { kind: 'error', message: 'Esta verificación ya no espera una persona: cerramos el caso sin decidir.' }
  }
}
