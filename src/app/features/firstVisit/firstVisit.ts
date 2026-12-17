// GAP-01 — the website's first-visit and listing gaps (concept batches A, B
// and E, 2026-12-17), behind one server switch, default off. Off, every page
// is exactly as before.
//
//   A21 w-locdenied / L90 m-w-locdenied  Explorar after the browser refused the location
//   A24 w-x-photogrid                    «Ver las N fotos» opens a grid first
//   A26 w-gone / L31 m-w-notfound        a link to a listing that is gone
//   F81 w-offline                        a computer that lost its connection
//
// w-welcome (the welcome card that replaces the landing page) waits on Jerson.
export const FIRST_VISIT_SWITCH = 'webFirstVisit'
