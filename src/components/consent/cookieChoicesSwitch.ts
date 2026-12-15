/**
 * DISC-13 — "Elegir cookies": a choice per purpose (Medición = Google
 * Analytics, Anuncios = Meta) beside the banner's ACEPTAR / RECHAZAR. Behind
 * this server switch (config/capabilities), off on production until it is
 * proven on staging. Off, the banner is exactly the live one.
 */
export const COOKIE_CHOICES_SWITCH = 'cookieChoices'
