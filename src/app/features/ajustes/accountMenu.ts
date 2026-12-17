import { Bell, CreditCard, LifeBuoy, User } from 'lucide-react'

/** One left menu for every account page (W-C3), only pages that exist. */
export const ACCOUNT_MENU = [
  { to: '/ajustes', label: 'Cuenta', icon: User },
  { to: '/app/notificaciones/ajustes', label: 'Notificaciones', icon: Bell },
  { to: '/app/payments', label: 'Pagos', icon: CreditCard },
  { to: '/app/ayuda', label: 'Ayuda', icon: LifeBuoy },
]
