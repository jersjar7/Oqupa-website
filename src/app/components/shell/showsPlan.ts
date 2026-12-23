/**
 * «Plan» in the side menu: while Negocio is on sale, for an administradora whose plan is alive (PLN-01), a Gratis one (it leads
 * to Activar Negocio) or one that ended (NEG-32: it leads to «Renueva tu plan», drawn with Plan in the menu on H2).
 */
export function showsPlan(billingOn: boolean, self: boolean, plan: string | null, gratisOn: boolean): boolean {
  return billingOn && self && (plan === 'negocio' || plan === 'paused' || gratisOn)
}
