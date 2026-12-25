// STU-L2 — every word of Comprar créditos, its result strips and Movimientos de créditos (concept V26/V27/V31/V33/V34).
// The text of each refusal is fixed HERE, keyed by the reason the server sends; nothing the server or Stripe says is shown.
export const GENERIC_STUDIO_ERROR = 'Algo salió mal. Vuelve a intentarlo.'

export const STUDIO_MESSAGES: Record<string, string> = {
  unauthenticated: 'Inicia sesión para continuar.',
  unavailable: 'Esta opción todavía no está disponible.',
  invalid: 'Revisa los datos e inténtalo otra vez.',
  forbidden: 'Solo un administrador de la inmobiliaria puede comprar créditos.',
  notAvailable: 'Este paquete no está disponible por ahora.',
  velocity: 'Por ahora no puedes comprar más créditos hoy.',
  paymentInProgress: 'Ya tienes un pago en proceso. Espera a que termine.',
  notFound: 'No encontramos esta compra.',
  internal: GENERIC_STUDIO_ERROR,
}

export const BUY = {
  back: 'Tu saldo',
  backToVideo: 'Revisa tu video',
  missingLine: (n: number) => `Te faltan ${n} ${n === 1 ? 'crédito' : 'créditos'} para tu video. Los créditos que compras se suman a tu saldo.`,
  thenVideo: 'Después vuelves a tu video.',
  title: 'Comprar créditos',
  line: 'Elige un paquete. Los créditos que compras se suman a tu saldo.',
  linePhone: 'Elige un paquete. Los créditos que compras se suman a tu saldo.',
  packageLabel: 'Paquete',
  credits: 'créditos',
  yourPurchase: 'Tu compra',
  onePayment: 'un solo pago',
  payWithCard: 'Pagas con tarjeta.',
  onePaymentPhone: 'Un solo pago · Pagas con tarjeta.',
  pay: 'Continuar al pago',
  opening: 'Abriendo el pago seguro…',
  secure: 'Pago seguro con Stripe',
  book: 'Libro de Reclamaciones',
  priceNone: 'US$ —',
  approxNone: 'aprox. S/ —',
  loadFailed: 'No pudimos cargar los paquetes. Revisa tu internet y vuelve a intentarlo.',
  retryLoad: 'Reintentar',
}

export const RESULT = {
  confirming: 'Estamos confirmando tu pago…',
  done: (credits: number) => `Listo: se sumaron ${credits} ${credits === 1 ? 'crédito' : 'créditos'} a tu saldo.`,
  doneAction: 'Ver saldo',
  failed: 'El pago no se completó. Puedes intentarlo de nuevo.',
  failedAction: 'Reintentar',
}

export const MOVES = {
  title: 'Movimientos de créditos',
  line: 'Todo lo que usaste, se liberó, compraste o se renovó.',
  available: 'Disponibles ahora',
  credits: 'créditos',
  included: 'Incluidos',
  purchased: 'Comprados',
  renews: (date: string) => `se renuevan el ${date}`,
  buy: 'Comprar créditos',
  loadFailed: 'No pudimos cargar tus movimientos. Revisa tu internet y vuelve a intentarlo.',
  retryLoad: 'Reintentar',
}

export const KIND_TITLE: Record<string, string> = {
  generation: 'Generación',
  revision: 'Revisión',
  released: 'Créditos liberados',
  reserved: 'Créditos reservados',
  renewal: 'Renovación mensual',
  expired: 'Vencieron créditos incluidos',
  purchase: 'Compra',
}

export const BUCKET_LABEL = { included: 'Incluidos', purchased: 'Comprados' } as const

export const CHIPS = [
  { key: 'all', label: 'Todos' },
  { key: 'used', label: 'Usados' },
  { key: 'released', label: 'Liberados' },
  { key: 'buy', label: 'Compras y renovaciones' },
  { key: 'expired', label: 'Vencidos' },
] as const
export type ChipKey = (typeof CHIPS)[number]['key']

// STU-UX-NAV: «Tu saldo» is the Estudio home's balance (there is no page of its own; /app/estudio/saldo was a 404).
export const SALDO_PATH = '/app/estudio'
export const COMPRAR_PATH = '/app/estudio/comprar'
export const MOVIMIENTOS_PATH = '/app/estudio/movimientos'
