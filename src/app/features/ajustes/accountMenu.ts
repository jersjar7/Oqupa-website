import { Ban, Bell, CreditCard, LifeBuoy, Sparkles, User } from 'lucide-react'
import { AI_CONNECTIONS_PATH } from '@/app/features/aiHelp/aiHelpWords'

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

/** STU-S1 (w-ea-conexiones): «Conexiones de IA» before Ayuda, while `aiConnections` and `estudioSettings` are both on. */
export const AI_CONNECTIONS_MENU_ITEM = { to: AI_CONNECTIONS_PATH, label: 'Conexiones de IA', icon: Sparkles }

export function accountMenu(blocksOn: boolean, aiConnectionsOn = false) {
  let menu = ACCOUNT_MENU
  if (blocksOn) {
    const at = menu.findIndex((i) => i.to === '/app/payments') + 1
    menu = [...menu.slice(0, at), BLOCKED_MENU_ITEM, ...menu.slice(at)]
  }
  if (aiConnectionsOn) menu = [...menu.slice(0, -1), AI_CONNECTIONS_MENU_ITEM, ...menu.slice(-1)]
  return menu
}
