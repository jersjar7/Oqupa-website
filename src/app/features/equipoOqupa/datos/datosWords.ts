/**
 * PUB-36 — the words of the personal-data requests screen (spec 17 §16,
 * TEAM-07). The times (20 business days for a copy, 10 for a correction and
 * for a deletion) are the server's; they are named here only to say them.
 * Only the three kinds the server has: oppose is not built there.
 */
import type { DecideOutcome } from './datosApi'

export type DataType = 'access' | 'correction' | 'deletion'
export type DataDecision = 'answered' | 'corrected' | 'declined' | 'deleted'
export type DataReason = 'already_correct' | 'self_service' | 'not_held' | 'titular_first'

export const TYPE_WORDS: Record<DataType, { title: string; short: string; days: number }> = {
  access: { title: 'Ver una copia de sus datos', short: 'Acceso', days: 20 },
  correction: { title: 'Corregir sus datos', short: 'Corrección', days: 10 },
  deletion: { title: 'Eliminar su cuenta y sus datos', short: 'Eliminación', days: 10 },
}

export const DATA_TYPES = Object.keys(TYPE_WORDS) as DataType[]

/** The kind of a data request, from its case id (`data.{type}_{uid}`); null for anything else. */
export function dataTypeOf(caseId: string): DataType | null {
  const m = /^data\.(access|correction|deletion)_/.exec(caseId)
  return m ? (m[1] as DataType) : null
}

export const caseHref = (caseId: string) => `/app/equipo-oqupa/datos/${encodeURIComponent(caseId)}`

/** «20 días hábiles», «Vence hoy», «Venció hace 2 días hábiles». The days themselves are counted on the server. */
export function daysLeftLine(left: number | null | undefined): string {
  if (typeof left !== 'number') return ''
  const unit = (n: number) => (n === 1 ? '1 día hábil' : `${n} días hábiles`)
  if (left > 0) return unit(left)
  if (left === 0) return 'Vence hoy'
  return `Venció hace ${unit(-left)}`
}

export const REASON_WORDS: Record<DataReason, { title: string; description: string }> = {
  already_correct: { title: 'El dato ya está correcto', description: 'Lo revisamos y coincide con lo que pide.' },
  self_service: { title: 'Lo puede cambiar ella misma', description: 'Está en su perfil o en su cuenta.' },
  not_held: { title: 'No guardamos ese dato', description: 'No lo tenemos en Oqupa.' },
  titular_first: { title: 'Primero su inmobiliaria', description: 'Administra una inmobiliaria: debe pasarla a otra persona o cerrarla.' },
}

export const REASONS_OF: Record<'correction' | 'deletion', DataReason[]> = {
  correction: ['already_correct', 'self_service', 'not_held'],
  deletion: ['titular_first'],
}

export interface DecisionChoice { value: DataDecision; title: string; description: string }

const ANSWER: Record<DataType, DecisionChoice[]> = {
  access: [{ value: 'answered', title: 'Enviar la copia', description: 'Preparamos sus datos y le avisamos por correo.' }],
  correction: [
    { value: 'corrected', title: 'Ya corregí', description: 'Hiciste el cambio con las herramientas de siempre.' },
    { value: 'declined', title: 'No corresponde', description: 'Le explicamos por qué.' },
  ],
  deletion: [
    { value: 'deleted', title: 'Eliminar la cuenta', description: 'Se elimina igual que con «Eliminar cuenta».' },
    { value: 'declined', title: 'Primero su inmobiliaria', description: 'No se elimina todavía.' },
  ],
}

export const decisionChoices = (type: DataType): DecisionChoice[] => ANSWER[type]

export const BUTTON_SEND: Record<DataDecision, string> = {
  answered: 'Enviar y cerrar',
  corrected: 'Enviar y cerrar',
  declined: 'Enviar y cerrar',
  deleted: 'Eliminar la cuenta y cerrar',
}

/** What the person receives, in one line, before anything is sent. */
export function receivesLine(type: DataType, decision: DataDecision, reason: DataReason | null): string {
  if (decision === 'answered') return 'Le escribimos que su copia está lista. Para bajarla inicia sesión en Oqupa; el enlace dura 15 minutos y la copia 7 días.'
  if (decision === 'corrected') return 'Le escribimos que corregimos sus datos.'
  if (decision === 'deleted') return 'Eliminamos su cuenta y le escribimos que ya no existe.'
  if (type === 'deletion' || reason === 'titular_first') return 'Le escribimos que aún no podemos eliminar su cuenta: primero debe pasar la administración de su inmobiliaria a otra persona o cerrarla.'
  return `Le escribimos que revisamos su solicitud${reason ? ` y por qué no corresponde (${REASON_WORDS[reason].title.toLowerCase()})` : ''}, y cómo reclamar ante la Autoridad Nacional de Protección de Datos Personales.`
}

export const OUTCOME_WORD: Record<string, string> = {
  answered: 'Copia enviada',
  corrected: 'Corregido',
  declined: 'No corresponde',
  deleted: 'Cuenta eliminada',
  void: 'Cerrado sin respuesta',
}

export const outcomeWord = (o: string | null | undefined): string => (o && OUTCOME_WORD[o]) || 'Cerrado'

/** The toast after a decision. The two refusals of the delete path come with the server's own sentence. */
export function outcomeLine(out: DecideOutcome, name: string): { kind: 'done' | 'error'; message: string } {
  switch (out.status) {
    case 'answered': return { kind: 'done', message: `Enviamos a ${name} el aviso de su copia. Caso cerrado.` }
    case 'corrected': return { kind: 'done', message: `Avisamos a ${name} que corregimos sus datos. Caso cerrado.` }
    case 'declined': return { kind: 'done', message: `Le explicamos a ${name} por qué no corresponde. Caso cerrado.` }
    case 'deleted': return { kind: 'done', message: `Eliminamos la cuenta de ${name}. Caso cerrado.` }
    case 'void': return { kind: 'done', message: 'Esa cuenta ya no existe. Caso cerrado, sin correo.' }
    case 'titular':
    case 'refused-by-path': return { kind: 'error', message: out.sentence }
    case 'scheduled': return { kind: 'error', message: 'La eliminación quedó programada y el caso sigue abierto.' }
    case 'stale': return { kind: 'error', message: 'El caso cambió mientras mirabas. Mira lo nuevo y decide otra vez.' }
    case 'not-holder': return { kind: 'error', message: 'Ya no tienes este caso.' }
    case 'closed': return { kind: 'error', message: 'Este caso ya se cerró.' }
    case 'own-case': return { kind: 'error', message: 'Este caso es sobre ti: lo decide otra persona del área.' }
  }
}
