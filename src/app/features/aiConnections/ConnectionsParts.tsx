// IA-22 — the small pieces Ajustes → Conexiones de IA shares: the state chip, the provider's name (text only, no
// logo: V-05), the drawn button looks and the way back.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Tone } from './aiConnectionsModel'

const CHIP: Record<Tone, string> = {
  good: 'bg-green-soft text-green-d',
  warn: 'bg-yellow-soft text-ink',
  neutral: 'bg-surface-muted text-ink-secondary',
  bad: 'bg-red-soft text-error-strong',
}

/** «ACTIVA», «EN PAUSA», …: Gotham Medium, upper case, a green dot only on Activa. */
export function StateChip({ tone, children, dot = false }: { tone: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 font-sans text-[11px] font-medium uppercase leading-none tracking-[0.6px] ${CHIP[tone]}`}>
      {dot && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-secondary" />}
      {children}
    </span>
  )
}

/** The AI's name, in serif, as text. Never a logo. */
export function ProviderTitle({ name, size = 'row' }: { name: string; size?: 'row' | 'page' }) {
  return <span className={`font-serif font-normal text-ink ${size === 'page' ? 'text-[28px] leading-[34px] md:text-[32px] md:leading-[38px]' : 'text-[19px] leading-[24px]'}`}>{name}</span>
}

export const BTN_MAIN = 'inline-flex min-h-12 items-center justify-center rounded-full bg-secondary px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2'
export const BTN_OUTLINE = 'inline-flex min-h-12 items-center justify-center rounded-full bg-white px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary transition-colors hover:bg-green-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2'
export const BTN_DANGER = 'inline-flex min-h-12 items-center justify-center rounded-full bg-white px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-error inset-ring-[1.5px] inset-ring-error transition-colors hover:bg-red-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error focus-visible:ring-offset-2'
export const BTN_QUIET = 'inline-flex min-h-11 items-center justify-center rounded-full px-3 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:text-green-d focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary'
export const BTN_OFF = 'inline-flex min-h-12 cursor-not-allowed items-center justify-center rounded-full bg-[#E4E9E6] px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-[#5B6560]'

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="inline-flex min-h-11 items-center whitespace-nowrap font-sans text-[15px] font-medium text-secondary hover:text-green-d focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-md">{children}</Link>
}

export const CARD = 'rounded-2xl border border-border bg-white shadow-light'
