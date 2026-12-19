import { Ban, Bell, CreditCard, LifeBuoy, User } from 'lucide-react'

/** One left menu for every account page (W-C3), only pages that exist. */
export const ACCOUNT_MENU = [
  { to: '/ajustes', label: 'Cuenta', icon: User },
  { to: '/app/notificaciones/ajustes', label: 'Notificaciones', icon: Bell },
  { to: '/app/payments', label: 'Pagos', icon: CreditCard },
  { to: '/app/ayuda', label: 'Ayuda', icon: LifeBuoy },
]

/**
 * BLK-01 (C66): «Usuarios bloqueados», after Pagos, while the
 * `accountBlocks` switch is on (the page goes back to Ajustes when off).
 */
export const BLOCKED_MENU_ITEM = { to: '/ajustes/bloqueados', label: 'Usuarios bloqueados', icon: Ban }

export function accountMenu(blocksOn: boolean) {
  if (!blocksOn) return ACCOUNT_MENU
  const at = ACCOUNT_MENU.findIndex((i) => i.to === '/app/payments') + 1
  return [...ACCOUNT_MENU.slice(0, at), BLOCKED_MENU_ITEM, ...ACCOUNT_MENU.slice(at)]
}
