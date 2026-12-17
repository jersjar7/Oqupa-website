/**
 * PUB-31 — the MVCS check's words and the small pure rules behind them
 * (concept M9; the emails: Oqupa-social-concept research/stories-ops-mail.md §5).
 *
 * The comparison mirrors the server's (oqupa/functions lib/mvcs-review.js
 * parseNumber, keyOf, outcomeOf) only so the reviewer sees, before deciding,
 * which email her decision sends. The server compares again and its answer
 * is the one that counts.
 */
import type { Message } from '../ruc/rucWords'
import type { MvcsDecideOutcome, MvcsDecision } from './mvcsApi'

export const mvcsCaseHref = (caseId: string) => `/app/equipo-oqupa/registro-asesores/${encodeURIComponent(caseId)}`
export const mvcsCaseIdFor = (uid: string) => `mvcs.check_${uid}`

export type Choice = Exclude<MvcsDecision['decision'], 'reopen'>
export type Outcome = 'confirmado' | 'no_figura' | 'no_vigente'

const MVCS_RE = /^[A-Z0-9-]{3,12}$/

/** «N.º 05190», « pn 0042 » → «05190», «PN0042»; null when it is no registry number. */
export function parseRegistryNumber(raw: string): string | null {
  if (raw.length > 40) return null
  // The server refuses a control character (a pasted tab or line break), so the page does too.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null
  const s = raw.trim().replace(/^(N\s*\.?\s*[°º]\s*|NRO\.?\s*)/i, '').replace(/\s+/g, '').toUpperCase()
  return MVCS_RE.test(s) && /[0-9]/.test(s) ? s : null
}

/** What is compared: each group's digits without leading zeros («05190» = «5190»; «1-234» ≠ «12-34»). */
export function numberKey(normalized: string | null | undefined): string | null {
  if (!normalized) return null
  const key = normalized.split('-').map((g) => g.replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''))).join('-')
  return /[A-Z0-9]/.test(key) ? key : null
}

/** The outcome the server will reach for this decision (it decides again). */
export function outcomeFor(choice: Choice, typed: string | null, copied: string | null): { outcome: Outcome; mismatch: boolean } | null {
  if (choice === 'not_found') return { outcome: 'no_figura', mismatch: false }
  if (!copied) return null
  if (numberKey(copied) !== numberKey(typed)) return { outcome: 'no_figura', mismatch: true }
  return { outcome: choice === 'confirm' ? 'confirmado' : 'no_vigente', mismatch: false }
}

const MEANWHILE = 'Mientras tanto, tu perfil no muestra ningún número de registro.'

/** The email each outcome sends — the server's text (lib/mvcs-review.js emailSpec). */
export function mvcsMessage(outcome: Outcome, { typed, published, approved }: { typed: string; published: string; approved: boolean }): Message {
  if (outcome === 'confirmado') {
    const shown = `«Registro\u00a0MVCS\u00a0N.º\u00a0${published}»`
    return approved
      ? { subject: 'Confirmamos tu registro de agente', body: [`Tu perfil ya muestra ${shown}.`], button: 'Ver mi perfil' }
      : { subject: 'Confirmamos tu registro de agente', body: [`Tu perfil mostrará ${shown} cuando aprobemos tu solicitud de agente.`] }
  }
  if (outcome === 'no_figura') {
    return {
      subject: 'No encontramos tu registro',
      body: [`No encontramos el N.º\u00a0${typed} en el Registro del Agente Inmobiliario. Revísalo y escríbelo de nuevo.`, MEANWHILE],
      button: 'Corregir el número',
    }
  }
  return {
    subject: 'Tu registro no está vigente',
    body: [`En el Registro del Agente Inmobiliario, el N.º\u00a0${typed} figura como no vigente. Cuando lo renueves, escríbelo de nuevo y lo confirmamos.`, MEANWHILE],
  }
}

/** The three decisions (concept M9). */
export const CHOICES: { value: Choice; title: string; description: string }[] = [
  { value: 'confirm', title: 'Confirmar', description: 'Su perfil muestra el número del registro.' },
  { value: 'not_found', title: 'No figura', description: '«No encontramos tu registro» · CORREGIR EL NÚMERO.' },
  { value: 'not_current', title: 'Figura, pero no vigente', description: '«Tu registro no está vigente»: cuando lo renueve, lo escribe otra vez.' },
]

export const BUTTON: Record<Outcome, string> = {
  confirmado: 'Confirmar y avisar',
  no_figura: 'Avisar que no figura',
  no_vigente: 'Avisar que no está vigente',
}

/** «Confirmado», «No figura», … — a closed case or an earlier decision. */
export function outcomeWord(o: string | null | undefined): string {
  switch (o) {
    case 'confirmado': return 'Confirmado'
    case 'no-figura': return 'No figura'
    case 'no-vigente': return 'Figura, pero no vigente'
    case 'void': return 'Cerrado sin decidir'
    default: return 'Decidido'
  }
}

/** What the screen says after a decision. */
export function mvcsOutcomeLine(out: MvcsDecideOutcome, name: string): { kind: 'done' | 'error'; message: string } {
  const noMail = 'mailQueued' in out && out.mailQueued === false && out.status !== 'reopened'
    ? ' No le enviamos correo: su correo no está verificado.' : ''
  switch (out.status) {
    case 'confirmado': return { kind: 'done', message: `Confirmaste el registro de ${name}.${noMail}` }
    case 'no_figura': return {
      kind: 'done',
      message: `${out.mismatch ? 'El número no coincide con el registro: le' : 'Le'} pedimos a ${name} corregir el número.${noMail}`,
    }
    case 'no_vigente': return { kind: 'done', message: `Le avisamos a ${name} que su registro no está vigente.${noMail}` }
    case 'reopened': return { kind: 'done', message: 'Reabriste el caso. Su perfil ya no muestra el número hasta que decidas de nuevo.' }
    case 'stale': return { kind: 'error', message: 'El caso cambió mientras lo mirabas. Lo recargamos: revisa y vuelve a decidir.' }
    case 'not-holder': return { kind: 'error', message: 'Ya no tienes este caso. Tómalo para decidir.' }
    case 'closed': return { kind: 'error', message: 'Este caso ya se cerró.' }
    case 'not-reopenable': return { kind: 'error', message: 'Este caso ya no se puede reabrir.' }
    case 'not-pending': return { kind: 'error', message: 'Esta solicitud ya no espera revisión: cerramos el caso sin decidir.' }
  }
}
