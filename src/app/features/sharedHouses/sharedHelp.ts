// PUB-21b — «Cómo funciona una casa compartida» (concept C39 w-sharedhelp):
// the help page every shared-house screen links to. One sentence, an example
// house with three offers, five plain rules. The words are the concept's; the
// app's `sharedhelp` should use the same five rules (batch 3 note 10).

/** Where the page lives; the shared-house screens open it in a new tab. */
export const SHARED_HELP_PATH = '/ayuda/casas-compartidas'

export const SHARED_HELP_TITLE = 'Cómo funciona una casa compartida'
export const SHARED_HELP_LEAD =
  'Cuando varios ofrecen la misma casa, se ve una sola vez con todos sus anunciantes y el precio de cada uno.'

export type RuleIcon = 'users' | 'images' | 'calendar' | 'hourglass' | 'badge'

/** The five rules, as drawn (spec 02 §2, §4). */
export const SHARED_HELP_RULES: ReadonlyArray<{ icon: RuleIcon; title: string; body: string }> = [
  { icon: 'users', title: 'Tú eliges con quién hablar', body: 'Las ofertas van de la más reciente a la más antigua. Pagar no pone a nadie primero.' },
  { icon: 'images', title: 'Cada uno con sus fotos y su precio', body: 'En el mapa se ve el precio más bajo: «Desde US$ 182,000».' },
  {
    icon: 'calendar',
    title: 'Te preguntamos si sigue disponible',
    body: 'Cada 30 días si es venta, cada 14 si es alquiler o si el dueño la reservó. Quien no responde dos veces sale de la casa; su publicación no se borra.',
  },
  { icon: 'hourglass', title: 'Si alguien dice que se vendió', body: 'Preguntamos a los demás. Si nadie responde en 3 días, la casa se cierra.' },
  { icon: 'badge', title: 'El dueño confirmado decide por toda la casa', body: 'Quien confirma con su DNI que es el dueño puede reservarla o cerrarla para todos.' },
]

/** The example house on the page: an illustration, never a real listing. */
export const SHARED_HELP_EXAMPLE = {
  count: 3,
  price: 'Desde US$ 182,000',
  side: 'Venta',
  offers: [
    { name: 'Lucía Paredes', line: 'Sol del Norte', price: 'US$ 185,000', owner: false },
    { name: 'Ana Lucía Ruiz', line: 'Asesora independiente', price: 'US$ 189,000', owner: false },
    { name: 'Dueño directo', line: 'Con un asesor', price: 'US$ 182,000', owner: true },
  ],
} as const
