// FIX-Q-w-joinpay — «Sumar a un asesor» (concept batch Q, F22–F26, L87–L89):
// the page the email's SUMAR button opens, /negocio/equipo/sumar?asesor=<uid>.
// This file is the pure part: which of the drawn screens the server's answers
// make, the words of each, and the price lines.
//
// MONEY — WAITS ON PAY-01. The Stripe catalogue is not built, so the price
// lines here come from the catalogue's list prices (PAY-01: Negocio 9.99, extra
// asesor 2.99, Asistente 5.99, all US$ with IGV included) and the billing date
// and proration are left out until a real quote exists (seatCheckoutStub.ts).
import type { Places, Team, TeamMember, TeamRequest } from '../services/membershipService'
import { dayMonth } from '../services/membershipService'
import type { JoinState } from '../services/joinPayService'
import { firstName } from './teamWords'

export const SUMAR_PATH = '/negocio/equipo/sumar'
export const SUMAR_SWITCH = 'cedePlace'

/** PAY-01's list prices, US$ a month, IGV included. */
export const PRICES = { negocio: 9.99, extra: 2.99, asistente: 5.99 } as const

const UID_RE = /^[A-Za-z0-9]{6,128}$/

/** The `asesor` of the link, or null when it is missing or not a uid. */
export const asesorFromQuery = (q: URLSearchParams): string | null => {
  const v = q.get('asesor') ?? ''
  return UID_RE.test(v) ? v : null
}

export const sumarUrl = (asesorUid: string, extra = ''): string => `${SUMAR_PATH}?asesor=${encodeURIComponent(asesorUid)}${extra}`

/** F22 / L87: the Entrar window's words. The asesor's name is private until the viewer is in. */
export const JOIN_GATE_WORDS = {
  title: 'Entra para sumar a un asesor',
  body: 'Un asesor pide unirse a tu inmobiliaria. Entra con tu cuenta y vuelves aquí para sumarlo.',
} as const

export type Case = 'joined' | 'closed' | 'withdrawn' | 'declined' | 'not-admin'

export type Outcome =
  | { kind: 'toEquipo' }
  | { kind: 'case'; which: Case; asesorName: string | null; inmName: string | null; me: string | null; adminName: string | null }
  | { kind: 'done'; asesorName: string; inmName: string; seats: number; allUsed: boolean }
  | { kind: 'ready'; variant: 'negocio' | 'gratis'; request: TeamRequest; team: Team; holdsPlace: boolean }

/** Decides the screen for a signed-in admin from the team she reads. */
export function resolveTeam(team: Team, asesorUid: string, paid: boolean): Outcome {
  const member = team.members.find((m) => m.uid === asesorUid)
  if (member) {
    if (paid) return { kind: 'done', asesorName: member.name, inmName: team.name, seats: team.places.seats, allUsed: team.places.free === 0 }
    return { kind: 'case', which: 'joined', asesorName: member.name, inmName: team.name, me: null, adminName: null }
  }
  const request = team.requests.find((r) => r.uid === asesorUid)
  if (!request) return { kind: 'case', which: 'closed', asesorName: null, inmName: team.name, me: null, adminName: null }
  // A free place, or a paused plan: Equipo's own answers already do the job.
  if (team.places.plan === 'paused' || (team.places.plan === 'negocio' && team.places.free > 0)) return { kind: 'toEquipo' }
  const holdsPlace = team.members.some((m: TeamMember) => m.uid === team.me.uid && m.attends)
  return { kind: 'ready', variant: team.places.plan === 'negocio' ? 'negocio' : 'gratis', request, team, holdsPlace }
}

export const subtitle = (inmName: string, requestedAt: number | null): string =>
  requestedAt === null ? `${inmName} · pide unirse` : `${inmName} · pide unirse desde el ${dayMonth(requestedAt)}`

/** «Tu plan tiene 7 lugares: 6 en uso y 1 guardado para una invitación. No queda ninguno libre: agrega 1 para Pedro.» */
export function negocioNote(p: Places, asesor: string): string {
  const parts = [`${p.used} en uso`]
  if (p.held > 0) parts.push(`${p.held} ${p.held === 1 ? 'guardado para una invitación' : 'guardados para invitaciones'}`)
  const lugares = `${p.seats} ${p.seats === 1 ? 'lugar' : 'lugares'}`
  return `Tu plan tiene ${lugares}: ${parts.join(' y ')}. No queda ninguno libre: agrega 1 para ${firstName(asesor)}.`
}

/** «Tangarará tiene 1 lugar y lo usas tú. Para sumar asesores, activa Oqupa Negocio con 2 lugares.» */
export function gratisNote(inmName: string, holdsPlace: boolean): string {
  return `${inmName} tiene 1 lugar${holdsPlace ? ' y lo usas tú' : ''}. Para sumar asesores, activa Oqupa Negocio con 2 lugares.`
}

export interface QuoteRow { label: string; usd: number }

/** What the price card shows. `fromLabel` and `todayNote` need the real billing dates (PAY-01): null until then. */
export interface SeatQuote {
  /** «De 7 a 8 lugares» / «2 lugares: tú y Pedro» */
  subtitle: string
  /** «Visa •••• 4242» once the card on file is known. */
  card: string | null
  rows: QuoteRow[]
  monthlyUsd: number
  /** «Al mes, desde el 7 ene» (a place added to a running plan) or «Al mes». */
  totalLabel: string
  /** «Hoy no pagas nada. El 7 de enero, junto con el mes, …» */
  todayNote: string | null
  footnote: string | null
}

const cents = (n: number) => Math.round(n * 100) / 100

/** Negocio's price for n places: the first 9.99, each other 2.99. */
export const negocioPrice = (places: number): number => cents(PRICES.negocio + Math.max(0, places - 1) * PRICES.extra)

/** The quote from list prices alone — no dates, no proration (those wait on PAY-01). */
export function listQuote(o: { variant: 'negocio' | 'gratis'; seats: number; asesor: string; inmName: string }): SeatQuote {
  const first = firstName(o.asesor)
  if (o.variant === 'gratis') {
    return {
      subtitle: `2 lugares: tú y ${first}`,
      card: null,
      rows: [{ label: 'Negocio · tu lugar', usd: PRICES.negocio }, { label: `1 lugar más (${first})`, usd: PRICES.extra }],
      monthlyUsd: cents(PRICES.negocio + PRICES.extra),
      totalLabel: 'Al mes',
      todayNote: null,
      footnote: `Pagas en la página segura de Stripe. Al volver, ${first} ya es parte de ${o.inmName}.`,
    }
  }
  const to = o.seats + 1
  return {
    subtitle: `De ${o.seats} a ${to} lugares`,
    card: null,
    rows: [{ label: `Negocio · ${to} lugares`, usd: negocioPrice(to) }],
    monthlyUsd: negocioPrice(to),
    totalLabel: 'Al mes',
    todayNote: null,
    footnote: null,
  }
}

export const CASE_WORDS: Record<Case, (o: { asesor: string | null; inm: string | null; me: string | null; admin: string | null }) => { title: string; text: string; button: 'equipo' | 'mapa' }> = {
  joined: ({ asesor, inm }) => ({
    title: `${asesor ? firstName(asesor) : 'El asesor'} ya es parte de ${inm ?? 'tu inmobiliaria'}`,
    text: 'Alguien del equipo ya lo sumó. No tienes que hacer nada.',
    button: 'equipo',
  }),
  closed: ({ asesor }) => ({
    title: 'Este pedido se cerró',
    text: `Pasaron 7 días sin respuesta. Si ${asesor ? firstName(asesor) : 'el asesor'} es de tu equipo, invítalo desde Equipo.`,
    button: 'equipo',
  }),
  withdrawn: ({ asesor, inm }) => ({
    title: `${asesor ? firstName(asesor) : 'El asesor'} retiró su pedido`,
    text: `Ya no pide unirse a ${inm ?? 'tu inmobiliaria'}. No tienes que hacer nada.`,
    button: 'equipo',
  }),
  // Not drawn (F26 shows four cases): built plain, logged in missing-designs.md.
  declined: () => ({
    title: 'Este pedido ya fue respondido',
    text: 'Alguien del equipo lo respondió. No tienes que hacer nada.',
    button: 'equipo',
  }),
  'not-admin': ({ inm, me, admin }) => ({
    title: `Solo quien administra ${inm ?? 'la inmobiliaria'} puede sumar asesores`,
    text: `${me ? `Entraste como ${me}. ` : ''}${admin ? `Avísale a ${admin}, o entra con su cuenta.` : 'Avísale a quien la administra, o entra con su cuenta.'}`,
    button: 'mapa',
  }),
}

/** NEG-15d: which card a link that no longer waits shows, from what the server says really happened. */
export function caseForState(state: JoinState | null): Case {
  if (state === 'withdrawn' || state === 'declined' || state === 'joined') return state
  return 'closed'
}

/** Back from Stripe: how often, and how long, the page looks for the asesor before it hands over to Equipo. */
export const POLL = { everyMs: 2000, tries: 5 }

export const doneLines = (o: { asesorName: string; inmName: string; seats: number; allUsed: boolean }) => ({
  title: `${o.asesorName} ya es parte de ${o.inmName}`,
  text: `Le avisamos. Tu plan tiene ahora ${o.seats} lugares${o.allUsed ? ', todos ocupados' : ''}.`,
})
