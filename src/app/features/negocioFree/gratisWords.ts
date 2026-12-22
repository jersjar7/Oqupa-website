// PRO-15 — every word of a Gratis inmobiliaria's Negocio on the website, as
// drawn: Resumen (F57 w-resumen-gratis), a Negocio page opened on Gratis (F58
// w-locked-gratis), Equipo with only you (F59 w-team-solo), a join request with
// no free place (F60 w-team-request-gratis) and Editar página without the cover
// (F61 w-x-editpage-gratis). Switch: `webNegocioFree` (negocioFreeWords).

/** Where ACTIVAR NEGOCIO goes (NEG-28's «Revisa tu plan»). */
export const ACTIVAR_PATH = '/negocio/activar'
export const PLANES_PATH = '/planes'
/** The website sells only while the billing switch is on (/planes and /negocio/activar answer «no encontrada» otherwise). */
export const BILLING_SWITCH = 'negocioBilling'

export const G = {
  activate: 'Activar Negocio',
  seePlans: 'Ver planes',
  // F57 — Resumen
  planTitle: 'Plan Gratis · 1 lugar, lo usas tú',
  planLine: 'Con Oqupa Negocio sumas asesores, juntas propiedades en grupos y ves los números de toda la inmobiliaria.',
  pageLine: 'Tu página, con tu mapa y tu QR',
  planSubtitle: (inm: string) => `${inm} · Plan Gratis`,
  // F59 — Equipo with only you
  soloTitle: 'Tu plan tiene 1 lugar y lo usas tú',
  soloLine: (inm: string, price: string | null) => `Para sumar asesores, ${inm} necesita Oqupa Negocio${price ? `: ${price}` : ''}.`,
  // F60 — a request with no place
  requestLine: (inm: string, holds: boolean) =>
    `Para sumar asesores, ${inm} necesita Negocio. Hoy tiene 1 lugar${holds ? ' y lo usas tú. También puedes cederle tu lugar' : ''}.`,
  requestWho: 'Asesor · identidad confirmada',
  cede: 'Cederle mi lugar',
  notHere: 'No es de aquí',
  closesOn: (day: string) => `Si no eliges, su pedido se cierra el ${day}.`,
  closesFrom: (day: string) => `Si no eliges, sus pedidos se cierran desde el ${day}.`,
  // F61 — Editar página
  coverOff: 'La portada es parte de Oqupa Negocio',
} as const

/** «1 persona · 1 pide unirse». */
export function gratisTeamSubtitle(people: number, asking: number): string {
  const parts = [`${people} ${people === 1 ? 'persona' : 'personas'}`]
  if (asking > 0) parts.push(asking === 1 ? '1 pide unirse' : `${asking} piden unirse`)
  return parts.join(' · ')
}

export interface LockedKind {
  title: string
  freeLine: string
  freeButton: string
  negocioTitle: string
  negocioLines: string[]
}

/** F58 draws Analítica; Grupos follows the same page (its words are not drawn: missing-designs.md). */
export const LOCKED: Record<'analitica' | 'grupos', LockedKind> = {
  analitica: {
    title: 'Analítica',
    freeLine: 'Cada propiedad muestra sus números: cuántas veces se mostró, la abrieron, la guardaron y tocaron WhatsApp.',
    freeButton: 'Ir a propiedades',
    negocioTitle: 'Con Oqupa Negocio',
    negocioLines: [
      'De qué distritos miran y el mapa de calor',
      'A qué hora la abren',
      'Comparar propiedades y la vista del equipo',
      'El informe semanal y las descargas',
    ],
  },
  grupos: {
    title: 'Grupos',
    freeLine: 'Todas tus propiedades están juntas en la lista, con los números de cada una.',
    freeButton: 'Ir a propiedades',
    negocioTitle: 'Con Oqupa Negocio',
    negocioLines: [
      'Juntar propiedades en grupos',
      'Ver los números de cada grupo',
      'Mover o pausar varias propiedades a la vez',
    ],
  },
}
