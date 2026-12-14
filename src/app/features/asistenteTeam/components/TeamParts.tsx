// ASI-15 — the small pieces Asistente · el equipo shares between its pages:
// the state badge, a number card, a connection cell, the privacy line, a
// person's photo.
import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Lock } from 'lucide-react'
import { Avatar } from '@/app/components/ui'
import { profilePhoto } from '@/lib/imageUrl'
import { COPY, stateLabel } from '../teamWords'
import type { CalendarState, MemberState, WhatsappState } from '../teamService'

export function StateBadge({ state }: { state: MemberState }) {
  const { text, tone } = stateLabel(state)
  // ADR-038: a status badge is never red — green dot when on, a neutral dot otherwise (IA-12 UI review r2).
  const dot = tone === 'on' ? 'bg-secondary' : tone === 'alert' || tone === 'neutral' ? 'bg-ink-secondary' : 'border border-ink-secondary bg-transparent'
  return (
    <span className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-sans text-[12.5px] font-medium uppercase tracking-[0.4px] ${
      tone === 'on' ? 'bg-green-soft text-ink' : 'bg-surface-muted text-ink'
    }`}>
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />{text}
    </span>
  )
}

export function Stat({ value, label, note }: { value: number | string; label: string; note?: string }) {
  return (
    <div className="rounded-card bg-white px-5 py-4 shadow-card">
      <p className="font-serif text-[32px] font-normal leading-10 text-ink">{value}</p>
      <p className="mt-0.5 font-sans text-[15px] font-medium leading-5 text-ink">{label}</p>
      {note && <p className="mt-1 font-sans text-[14px] leading-5 text-ink-secondary">{note}</p>}
    </div>
  )
}

export function Ok({ text = 'Conectado' }: { text?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-sans text-[14.5px] text-ink">
      <CircleCheck className="h-[17px] w-[17px] shrink-0 text-secondary" strokeWidth={2} aria-hidden="true" />{text}
    </span>
  )
}

export function Bad({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-sans text-[14.5px] font-medium text-error-strong">
      <CircleAlert className="h-[17px] w-[17px] shrink-0 text-error" strokeWidth={2} aria-hidden="true" />{text}
    </span>
  )
}

export function Missing({ text = 'Sin conectar' }: { text?: string }) {
  return <span className="whitespace-nowrap font-sans text-[14.5px] text-ink-secondary">{text}</span>
}

export function WhatsappCell({ state }: { state: WhatsappState }) {
  if (state === 'connected') return <Ok />
  if (state === 'pending') return <Ok text="Conectando" />
  if (state === 'disconnected') return <Bad text="Desconectado" />
  return <Missing />
}

export function CalendarCell({ state }: { state: CalendarState }) {
  if (state === 'connected') return <Ok />
  if (state === 'needs_reconnect' || state === 'missing_permission') return <Bad text="Sin acceso" />
  return <Missing />
}

export function PrivLine({ className = '' }: { className?: string }) {
  return (
    <p className={`flex items-center gap-2 font-sans text-[14.5px] leading-5 text-ink-secondary ${className}`}>
      <Lock className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />{COPY.priv}
    </p>
  )
}

export function Person({ name, photoKey, size = 36 }: { name: string; photoKey: string | null; size?: number }) {
  return <Avatar name={name} photoUrl={photoKey ? profilePhoto(photoKey) : undefined} size={size} />
}

/** A white card with its small uppercase heading. */
export function Section({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`rounded-card bg-white px-5 pb-2 pt-4 shadow-card ${className}`}>
      <h2 className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">{title}</h2>
      {children}
    </section>
  )
}

export function Row({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-t border-border py-2.5 first-of-type:border-t-0">
      <span className="font-sans text-[15px] leading-5 text-ink">{label}</span>
      <span className="text-right font-sans text-[15px] font-medium leading-5 text-ink">{value}</span>
    </div>
  )
}
