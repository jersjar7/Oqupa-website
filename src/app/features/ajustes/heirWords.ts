// ACC-12 (ADR-086 rule 5) — the titular's step in "Antes de eliminar tu
// cuenta": who receives her inmobiliaria, and what happens, in words. The
// server (deleteUserAccount → lib/titular-exit.js) decides; these words say
// what it will do:
//   - an administrador heir takes over now and the account goes now;
//   - anyone else has 7 days to accept; the account goes when she accepts or
//     on day 7 in every case; without her yes the longest-serving
//     administrador takes over, or with none the inmobiliaria is sin titular;
//   - the titular's publications go to the default asesor (re-pointed first
//     when it is her);
//   - the last member closes it with her account.
// Concept: Oqupa-concepto-Web.pdf p.153 (I9).
import type { TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
import { firstName, roleBadge } from '@/app/features/inmobiliaria/lib/teamWords'

const DAY_MS = 24 * 60 * 60 * 1000
const LIMA_OFFSET_MS = 5 * 60 * 60 * 1000 // Peru has no daylight saving
const WAIT_DAYS = 7
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** The start of the Lima day 7 days after today (the server's own rule). */
export function deleteDayOf(nowMs: number): number {
  const limaMidnight = Math.floor((nowMs - LIMA_OFFSET_MS) / DAY_MS) * DAY_MS + LIMA_OFFSET_MS
  return limaMidnight + WAIT_DAYS * DAY_MS
}

/** "18 de diciembre", in Lima. */
export function limaDateWords(ms: number): string {
  const d = new Date(ms - LIMA_OFFSET_MS)
  return `${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`
}

const bySince = (a: TeamMember, b: TeamMember) => (a.since ?? Infinity) - (b.since ?? Infinity) || a.uid.localeCompare(b.uid)

/** Everyone else in the team, administradores first, each by name. */
export function heirChoices(members: TeamMember[], myUid: string): TeamMember[] {
  const others = members.filter((m) => m.uid !== myUid)
  const rank = (m: TeamMember) => (m.role === 'admin' ? 0 : 1)
  return [...others].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'es'))
}

/** Who answers her publications after she goes: the default asesor, or the longest-serving seated member. */
export function nextAsesor(members: TeamMember[], myUid: string): TeamMember | null {
  const current = members.find((m) => m.defaultAssignee && m.uid !== myUid && m.attends)
  if (current) return current
  return members.filter((m) => m.uid !== myUid && m.attends).sort(bySince)[0] ?? null
}

/** Who becomes titular on day 7 when the heir has not accepted: the longest-serving administrador, else nobody. */
export function daySevenSuccessor(members: TeamMember[], myUid: string, heirUid: string): TeamMember | null {
  return members.filter((m) => m.uid !== myUid && m.uid !== heirUid && m.role === 'admin').sort(bySince)[0] ?? null
}

/** "Asesor", "Administrador · atiende" — the card's second line. */
export const heirRole = (m: TeamMember) => roleBadge(m)

export interface HeirWords {
  /** The paragraph under the choices. */
  explain: string
  /** The action's label. */
  button: string
}

/** What happens if she hands it to `heir`, in one paragraph, and the action's label. */
export function heirWords({
  inmName, members, myUid, heir, nowMs,
}: { inmName: string; members: TeamMember[]; myUid: string; heir: TeamMember; nowMs: number }): HeirWords {
  const name = firstName(heir.name)
  const next = nextAsesor(members, myUid)
  const publications = next
    ? `tus publicaciones pasan a ${next.name}`
    : `${inmName} se queda sin nadie que atienda a los compradores`
  const button = `Pasar a ${name} y eliminar mi cuenta`
  if (heir.role === 'admin') {
    return {
      explain: `${name} pasa a ser titular de ${inmName} ahora y tu cuenta se elimina enseguida; ${publications}. Las publicaciones de ${inmName} siguen con ${inmName}.`,
      button,
    }
  }
  const date = limaDateWords(deleteDayOf(nowMs))
  const successor = daySevenSuccessor(members, myUid, heir.uid)
  const otherwise = successor
    ? `Si ${name} no acepta, ${successor.name} pasa a ser titular.`
    : `Si ${name} no acepta, ${inmName} queda sin titular: sigue funcionando, pero nadie puede unirse y el plan no se renovará.`
  return {
    explain: `${name} tiene 7 días para aceptar y confirmar el RUC. Hasta entonces todo sigue igual. Tu cuenta se elimina cuando ${name} acepte, o el ${date} si no acepta; ese día ${publications}. ${otherwise}`,
    button,
  }
}

/** The last member: closing goes with her account. */
export function closeWords(inmName: string): HeirWords {
  return {
    explain: `Eres la única persona en ${inmName}: se cierra con tu cuenta y sus publicaciones se eliminan.`,
    button: 'Cerrar inmobiliaria y eliminar mi cuenta',
  }
}

/** After a hand-over that waits: what she reads instead of Cuenta eliminada. */
export function scheduledWords(heirName: string, deleteAt: number): string {
  const who = firstName(heirName)
  const day = limaDateWords(deleteAt)
  return `Listo. ${who} tiene hasta el ${day} para aceptar. Tu cuenta se elimina cuando ${who} acepte, o el ${day} si no acepta.`
}
