// IA-20 — the pieces the consent pages share: the frame (logo, «Conectar con X»,
// the five-step bar, the quiet X), the drawn buttons, the status pages and the
// rows. Brand tokens only; no provider logos (V-05).
import type { ReactNode } from 'react'
import { BarChart3, Ban, Briefcase, Building2, Check, Home, Lock, MessageCircle, Search, TriangleAlert, X, type LucideIcon } from 'lucide-react'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import { card as cardPhoto } from '@/lib/imageUrl'
import { COPY, STEPS_TOTAL, type GroupRow } from './consentWords'
import { MODE_ORDER, blockedLine, litModes, type GrantMode, type Mode, type ModesInfo } from './consentModel'

export const PRIMARY = 'flex min-h-[52px] w-full items-center justify-center rounded-full bg-secondary px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2'
export const DISABLED = 'flex min-h-[52px] w-full cursor-not-allowed items-center justify-center rounded-full bg-[#E4E9E6] px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-[#5B6560]'
export const OUTLINE = 'flex min-h-[52px] w-full items-center justify-center rounded-full bg-white px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2'
export const QUIET = 'inline-flex min-h-11 items-center justify-center px-3 font-sans text-[15px] font-medium text-secondary hover:text-green-d focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-full'
const PILL = 'inline-flex min-h-[52px] items-center justify-center rounded-full bg-secondary px-8 font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2'

const ICONS: Record<GroupRow['icon'], LucideIcon> = { search: Search, home: Home, briefcase: Briefcase, chart: BarChart3, chat: MessageCircle }

export function GroupIcon({ icon, muted = false }: { icon: GroupRow['icon']; muted?: boolean }) {
  const I = ICONS[icon]
  return (
    <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-xl ${muted ? 'bg-surface-muted text-ink-tertiary' : 'bg-green-soft text-secondary'}`}>
      <I className="h-[18px] w-[18px]" aria-hidden="true" />
    </span>
  )
}

export function MiniIcon({ icon }: { icon: GroupRow['icon'] }) {
  const I = ICONS[icon]
  return <I className="mt-0.5 h-[18px] w-[18px] flex-none text-secondary" aria-hidden="true" />
}

/** The flow's own header: not the site's menu — one job, one way out. */
export function Frame({ provider, step, onCancel, children, wide = false }: {
  provider: string; step?: number; onCancel?: () => void; children: ReactNode; wide?: boolean
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-cream">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex min-h-16 w-full max-w-5xl items-center gap-3 px-4 py-2 sm:px-6">
          <img src={logo} alt="Oqupa" className="h-7 w-auto flex-none" />
          <span className="hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
          <span className="min-w-0 truncate font-sans text-sm font-medium text-ink">{COPY.flowTitle(provider)}</span>
          {step ? (
            <div className="ml-auto hidden items-center gap-3 sm:flex">
              <StepBar step={step} />
              <span className="font-sans text-[13px] text-ink-secondary">{COPY.step(step)}</span>
            </div>
          ) : null}
          {onCancel && (
            <button type="button" onClick={onCancel} aria-label={COPY.cancelAria}
              className="ml-auto flex h-11 w-11 flex-none items-center justify-center rounded-full text-ink-secondary hover:bg-cream-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
        {step ? (
          <div className="flex items-center gap-3 border-t border-border px-4 py-2.5 sm:hidden">
            <StepBar step={step} />
            <span className="font-sans text-[13px] text-ink-secondary">{COPY.step(step)}</span>
          </div>
        ) : null}
      </header>
      <main className={`mx-auto flex w-full flex-1 flex-col px-4 pb-14 pt-8 sm:pt-10 ${wide ? 'max-w-[580px]' : 'max-w-[520px]'}`}>{children}</main>
    </div>
  )
}

function StepBar({ step }: { step: number }) {
  return (
    <div className="flex flex-1 items-center gap-1.5 sm:w-[200px] sm:flex-none" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS_TOTAL} aria-valuenow={step} aria-label={COPY.step(step)}>
      {Array.from({ length: STEPS_TOTAL }, (_, i) => (
        <span key={i} className={`h-1 flex-1 rounded-full ${i < step ? 'bg-secondary' : 'bg-[#E4E9E6]'}`} />
      ))}
    </div>
  )
}

export function Title({ children, id }: { children: ReactNode; id?: string }) {
  return <h1 id={id} className="font-serif text-[26px] font-normal leading-[32px] text-ink sm:text-[28px] sm:leading-[34px]">{children}</h1>
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="mt-1.5 font-sans text-[15px] leading-[21px] text-ink-secondary">{children}</p>
}

export function Provisional() {
  return (
    <span className="inline-block self-start rounded-full bg-yellow-soft px-3 py-1 font-sans text-xs font-medium uppercase tracking-wide text-ink">
      {COPY.provisional}
    </span>
  )
}

/** Atrás and Continuar, the drawn pair, with Cancelar as the quiet link beneath. */
export function Nav({ onBack, onNext, nextLabel = COPY.next, nextDisabled = false, busy = false, onCancel }: {
  onBack?: () => void; onNext: () => void; nextLabel?: string; nextDisabled?: boolean; busy?: boolean; onCancel?: () => void
}) {
  return (
    <div className="mt-6 flex flex-col items-center gap-1">
      <div className="grid w-full grid-cols-[1fr_1.35fr] gap-3 sm:grid-cols-2">
        {onBack ? <button type="button" className={`${OUTLINE} !px-3`} onClick={onBack} disabled={busy}>{COPY.back}</button> : <span />}
        {nextDisabled || busy
          ? <button type="button" className={`${DISABLED} !px-3`} disabled aria-disabled="true">{busy ? COPY.sending : nextLabel}</button>
          : <button type="button" className={`${PRIMARY} !px-3`} onClick={onNext}>{nextLabel}</button>}
      </div>
      {onCancel && <button type="button" onClick={onCancel} disabled={busy} className={QUIET}>{COPY.cancel}</button>}
    </div>
  )
}

type Tone = 'good' | 'neutral' | 'bad'
const TONES: Record<Tone, { bg: string; Icon: LucideIcon; fg: string }> = {
  good: { bg: 'bg-green-soft', Icon: Check, fg: 'text-green-d' },
  neutral: { bg: 'bg-surface-muted', Icon: Ban, fg: 'text-ink-secondary' },
  bad: { bg: 'bg-red-soft', Icon: TriangleAlert, fg: 'text-error-strong' },
}

/** Listo, No conectaste, No pudimos conectar: one icon, one title, one or two lines, one way back. */
export function StatusPage({ tone, title, body, action, secondary }: {
  tone: Tone; title: string; body: string
  action?: { label: string; href: string }
  secondary?: { label: string; href: string; external?: boolean }
}) {
  const { bg, Icon, fg } = TONES[tone]
  return (
    <div className="flex flex-col items-center pt-6 text-center sm:pt-10" role="status">
      <span className={`flex h-14 w-14 items-center justify-center rounded-full ${bg} ${fg}`}><Icon className="h-7 w-7" aria-hidden="true" /></span>
      <h1 className="mt-5 font-serif text-[26px] font-normal leading-[32px] text-ink sm:text-[28px]">{title}</h1>
      <p className="mt-2 max-w-[420px] font-sans text-[15px] leading-[22px] text-ink-secondary">{body}</p>
      {action && <a href={action.href} className={`${PILL} mt-6`}>{action.label}</a>}
      {secondary && (
        <a href={secondary.href} {...(secondary.external ? {} : {})} className="mt-3 inline-flex min-h-11 items-center font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:text-green-d">
          {secondary.label}
        </a>
      )}
    </div>
  )
}

export function Choice({ chosen, onChoose, title, hint, badge, disabled = false, children }: {
  chosen: boolean; onChoose: () => void; title: string; hint?: string; badge?: string; disabled?: boolean; children?: React.ReactNode
}) {
  return (
    <div className={`rounded-2xl bg-white px-4 py-3 shadow-light ${chosen ? 'inset-ring-[1.5px] inset-ring-secondary' : 'border border-border'} ${disabled ? 'opacity-60' : ''}`}>
      <button type="button" role="radio" aria-checked={chosen} disabled={disabled} onClick={onChoose}
        className="flex min-h-11 w-full items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-xl">
        <Dot on={chosen} />
        <span className="min-w-0 flex-1">
          <span className="block font-sans text-[15px] font-medium text-ink">{title}</span>
          {hint && <span className="block font-sans text-[13px] text-ink-secondary">{hint}</span>}
        </span>
        {badge && <span className="flex-none rounded-full bg-surface-muted px-2.5 py-1 font-sans text-[11px] font-medium uppercase tracking-[0.6px] text-ink-secondary">{badge}</span>}
      </button>
      {children}
    </div>
  )
}

export function Dot({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={`flex h-5 w-5 flex-none items-center justify-center rounded-full ${on ? 'bg-secondary' : 'inset-ring-2 inset-ring-[#CFCFCF]'}`}>
      {on && <span className="h-2 w-2 rounded-full bg-white" />}
    </span>
  )
}

export function ListingLine({ l, bare = false, ticked = false }: { l: { title: string; price: string | null; photoKey: string | null }; bare?: boolean; ticked?: boolean }) {
  const line = (
    <>
      {ticked && <span aria-hidden="true" className="flex h-5 w-5 flex-none items-center justify-center rounded-md bg-secondary text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
      <span className="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-lg bg-green-soft text-secondary" aria-hidden="true">
        {l.photoKey ? <img src={cardPhoto(l.photoKey)} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Building2 className="h-5 w-5" />}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-sans text-[14px] font-medium text-ink">{l.title}</span>
        {l.price && <span className="block font-sans text-[13px] text-ink-secondary">{l.price}</span>}
      </span>
    </>
  )
  return bare ? <span className="flex min-w-0 items-center gap-3">{line}</span> : <li className="flex items-center gap-3">{line}</li>
}

/** One group per row, its Ver / Preparar / Ejecutar switches (a dash where the group has no such mode). Shared by the consent page and Ajustes. */
export function PermissionTable({ rows, modes, modesInfo, onTap, readOnly = false, muted = false, flat = false, groupNote }: {
  rows: GroupRow[]
  modes: Record<string, GrantMode>
  modesInfo: (group: string) => ModesInfo | undefined
  onTap?: (group: string, info: ModesInfo, mode: Mode) => void
  /** Ajustes' connection page shows the switches without taking taps. */
  readOnly?: boolean
  /** A connection that is not working: the rows are dimmed. */
  muted?: boolean
  /** Inside a card that already has the frame. */
  flat?: boolean
  /** A short line under a row once a mode is on (ADR-111: Mensajes y visitas). */
  groupNote?: (group: string, chosen: GrantMode) => string | null
}) {
  return (
    <div className={`${flat ? 'px-3 sm:px-4' : 'rounded-2xl border border-border bg-white px-3 py-1 shadow-light sm:px-4'} ${muted ? 'opacity-70' : ''}`}>
      {rows.map((row, i) => {
        const m = modesInfo(row.group)
        if (!m) return null
        const chosen = modes[row.group] ?? 'none'
        // A mode the inmobiliaria's policy removed is never drawn as on, even if it was once chosen.
        const lit = litModes(m.offered, chosen).filter((x) => readOnly || m.allowed.includes(x))
        const note = readOnly ? null : blockedLine(m)
        const none = !readOnly && m.allowed.length === 0
        return (
          <div key={row.group} className={`flex flex-col gap-2 ${readOnly ? 'py-2.5' : 'py-3'} sm:flex-row sm:items-center sm:gap-3 ${i ? 'border-t border-border' : ''}`}>
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <GroupIcon icon={row.icon} muted={none || muted} />
              <div className="min-w-0">
                <p className={`font-sans text-[15px] font-medium ${none ? 'text-ink-secondary' : 'text-ink'}`}>{row.label}</p>
                <p className="font-sans text-[13px] leading-[18px] text-ink-secondary">{note ?? row.hint}</p>
                {groupNote?.(row.group, lit[lit.length - 1] ?? 'none') && <p className="mt-0.5 font-sans text-[13px] leading-[18px] text-ink">{groupNote(row.group, lit[lit.length - 1] ?? 'none')}</p>}
              </div>
            </div>
            <div className={`grid grid-cols-3 gap-1.5 sm:flex-none ${readOnly ? 'sm:w-[200px]' : 'sm:w-[228px]'}`} role="group" aria-label={row.label}>
              {MODE_ORDER.map((mode) => {
                if (!m.offered.includes(mode)) return <span key={mode} className={`flex ${readOnly ? 'min-h-9' : 'min-h-11'} items-center justify-center text-ink-tertiary`} aria-hidden="true">—</span>
                const allowed = readOnly || m.allowed.includes(mode)
                const isOn = lit.includes(mode)
                const label = `${row.label}: ${COPY.modes[mode]}${allowed ? '' : ` (${COPY.blockedAll.toLowerCase()})`}`
                const look = `flex ${readOnly ? 'min-h-9 text-[12px]' : 'min-h-11 text-[13px]'} items-center justify-center gap-1 rounded-full px-2 font-sans font-medium transition-colors ${
                  !allowed ? 'cursor-not-allowed bg-surface-muted text-ink-tertiary'
                    : isOn ? (muted ? 'bg-[#46705D] text-white' : 'bg-secondary text-white') : 'bg-white text-ink inset-ring-[1.5px] inset-ring-[#CFCFCF]'}`
                const inner = (<>{isOn && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}{COPY.modes[mode]}</>)
                if (readOnly) return <span key={mode} role="img" aria-label={`${label}${isOn ? ': sí' : ': no'}`} className={look}>{inner}</span>
                return (
                  <button key={mode} type="button" aria-pressed={isOn} aria-disabled={!allowed || undefined} aria-label={label}
                    onClick={() => allowed && onTap?.(row.group, m, mode)}
                    className={`${look} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${allowed && !isOn ? 'hover:bg-green-soft' : ''}`}>
                    {inner}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** The two lines under a permission table: what Preparar and Ejecutar mean (same words everywhere). */
export function ModeLegend() {
  return (
    <div className="mt-3 rounded-2xl bg-green-soft px-4 py-3 font-sans text-[14px] leading-[20px] text-ink">
      <p><span className="font-medium text-green-d">{COPY.modes.preparar}</span>{'  '}{COPY.legendPrepare}</p>
      <p className="mt-1"><span className="font-medium text-green-d">{COPY.modes.ejecutar}</span>{'  '}{COPY.legendExecute}</p>
    </div>
  )
}

/** «Solo tú puedes hacerlo»: what no AI can ever do. */
export function OnlyYouBox({ className = 'mt-3' }: { className?: string }) {
  return (
    <div className={`${className} rounded-2xl bg-surface-muted px-4 py-3`}>
      <p className="flex items-center gap-1.5 font-sans text-[14px] font-medium text-ink"><Lock className="h-3.5 w-3.5" aria-hidden="true" />{COPY.onlyYouTitle}</p>
      <p className="mt-0.5 font-sans text-[13px] leading-[19px] text-ink-secondary">{COPY.onlyYou}</p>
    </div>
  )
}
