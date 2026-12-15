import { toast } from 'sonner'

/**
 * DISC-11 — the account's confirmations (Cerraste sesión, Cambiaste tu
 * celular) as concept C9 draws them: an ink toast with white text, no ✕.
 * The site-wide toaster keeps its own look; this only styles these two.
 */
export const ACCOUNT_TOAST = {
  richColors: false,
  closeButton: false,
  style: { background: 'var(--color-ink)', color: 'var(--color-white, #fff)', border: 'none' },
} as const

export function accountToast(message: string) {
  toast.success(message, ACCOUNT_TOAST)
}
