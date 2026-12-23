import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Clock, CloudOff, Lock, Mail, UserRound, Users } from 'lucide-react'
import { Avatar, Button } from '@/app/components/ui'
import { personFor } from '@/app/features/access/people'
import type { DueTone } from '../opsWords'

/**
 * PUB-28 — the states every queue page shares (concept M20, «Estados de las
 * colas y quién tiene cada caso»). Hoy and the case page use them now; each
 * queue's own screen (TEAM-02 … TEAM-07) uses the same ones.
 */

/** A teammate's name from the one access list, else the address itself. */
export function nameOf(email: string | null | undefined): string {
  if (!email) return 'otra persona'
  return personFor(email)?.name ?? email
}

/** The white card of the internal pages. */
export function Panel({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`rounded-card bg-white p-5 shadow-card inset-ring-1 inset-ring-border/70 sm:p-6 ${className}`} {...rest}>
      {children}
    </section>
  )
}

/** A section label: Gotham Medium, upper case (Brand Deck «Subhead»). */
export function Label({ children, as: Tag = 'h2', className = '', id }: { children: ReactNode; as?: 'h2' | 'h3' | 'p' | 'span'; className?: string; id?: string }) {
  return <Tag id={id} className={`font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary ${className}`}>{children}</Tag>
}

/** One centred state inside a card: an icon, a title, one line, at most one action. */
function StateCard({ icon, title, line, action, tone = 'green' }: {
  icon: ReactNode; title: string; line?: string; action?: ReactNode; tone?: 'green' | 'muted'
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <span className={`mb-1 inline-flex h-12 w-12 items-center justify-center rounded-full ${tone === 'green' ? 'bg-green-soft text-green-d' : 'bg-surface-muted text-ink-secondary'}`}>
        {icon}
      </span>
      <h2 className="font-sans text-base font-medium text-ink">{title}</h2>
      {line && <p className="max-w-[420px] text-[14.5px] leading-5 text-ink-secondary">{line}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

/** Cola vacía. */
export function EmptyQueue({ line = 'Lo nuevo aparece aquí solo.' }: { line?: string }) {
  return <StateCard icon={<CheckCircle2 className="h-6 w-6" strokeWidth={2} />} title="Nada por revisar" line={line} />
}

/** Sin acceso: the server sent nothing and wrote the try down. */
export function NoAccess() {
  return (
    <StateCard
      tone="muted"
      icon={<Lock className="h-6 w-6" strokeWidth={2} />}
      title="No tienes acceso a esta página"
      line="Pídelo a quien maneja Accesos. El intento queda registrado."
    />
  )
}

/** The switch is off on this project: the tools are dark. */
export function ToolsOff() {
  return (
    <StateCard
      tone="muted"
      icon={<Clock className="h-6 w-6" strokeWidth={2} />}
      title="Esta herramienta aún no está disponible"
      line="Cuando se active, las colas aparecen aquí."
    />
  )
}

/** The sign-in expired: the server cannot tell who is asking. */
export function SignInAgain() {
  return (
    <StateCard
      tone="muted"
      icon={<Lock className="h-6 w-6" strokeWidth={2} />}
      title="Inicia sesión otra vez"
      line="Tu sesión terminó. Los plazos siguen corriendo; no se pierde nada."
    />
  )
}

/** Error del servidor, with REINTENTAR. The deadlines keep running on the server. */
export function ServerError({ onRetry, retrying = false }: { onRetry: () => void; retrying?: boolean }) {
  return (
    <StateCard
      tone="muted"
      icon={<CloudOff className="h-6 w-6" strokeWidth={2} />}
      title="No pudimos cargar la cola"
      line="Los plazos siguen corriendo; no se pierde nada."
      action={<Button variant="outline" size="sm" isLoading={retrying} onClick={onRetry}>Reintentar</Button>}
    />
  )
}

function Notice({ tone, icon, children, action }: { tone: 'red' | 'yellow'; icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role="status"
      className={`flex flex-col gap-3 rounded-[14px] px-4 py-3 text-[14.5px] leading-5 sm:flex-row sm:items-center ${
        tone === 'red' ? 'bg-red-soft text-ink' : 'bg-yellow-soft text-ink'
      }`}
    >
      <span className="flex min-w-0 flex-1 gap-2.5">
        <span className="mt-0.5 shrink-0">{icon}</span>
        <span className="min-w-0">{children}</span>
      </span>
      {action}
    </div>
  )
}

/** Didit no borró: red, on the case; the server retries and e-mails admin@ after an hour. */
export function DiditNotDeleted() {
  return (
    <Notice tone="red" icon={<AlertTriangle aria-hidden="true" className="h-[18px] w-[18px] text-error-strong" strokeWidth={2.2} />}>
      <strong className="font-medium text-error-strong">Didit no confirmó el borrado.</strong> Lo reintentamos solos cada hora. El caso sigue abierto.
    </Notice>
  )
}

/** Correo rebotado: yellow, with the person's name; the in-app notice arrived anyway. */
export function EmailBounced({ name, onResend }: { name?: string | null; onResend?: () => void }) {
  return (
    <Notice
      tone="yellow"
      icon={<Mail aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} />}
      action={onResend ? <Button variant="outline" size="sm" className="shrink-0 self-start sm:self-auto" onClick={onResend}>Reenviar a otro correo</Button> : undefined}
    >
      <strong className="font-medium">{name ? `El correo a ${name} rebotó.` : 'El correo rebotó.'}</strong> El aviso en la app sí llegó.
    </Notice>
  )
}

/** Abrir el caso de otra persona: read-only until you take it; taking it tells them. */
export function HeldByOther({ email, onTakeOver, taking = false }: { email: string; onTakeOver: () => void; taking?: boolean }) {
  return (
    <div className="flex flex-col gap-3 rounded-[14px] bg-surface-muted px-4 py-3 sm:flex-row sm:items-center">
      <span className="flex min-w-0 flex-1 items-center gap-2.5 text-[14.5px] leading-5 text-ink">
        <UserRound aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-ink-secondary" strokeWidth={2.2} />
        <span><strong className="font-medium">{nameOf(email)} tiene este caso.</strong> Solo lectura hasta que lo tomes.</span>
      </span>
      <Button variant="outline" size="sm" className="shrink-0 self-start sm:self-auto" isLoading={taking} onClick={onTakeOver}>Tomarlo</Button>
    </div>
  )
}

/** Dos personas, un caso: the server accepted one; the second sees who and nothing went twice. */
export function SomeoneWasFirst({ email, what = 'lo tomó' }: { email: string; what?: string }) {
  return (
    <Notice tone="yellow" icon={<Users aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} />}>
      <strong className="font-medium">{nameOf(email)} {what} hace un momento.</strong> No hay problema: nada se hizo dos veces.
    </Notice>
  )
}

const PILL: Record<DueTone, string> = {
  late: 'bg-red-soft text-error-strong',
  today: 'bg-yellow-soft text-ink',
  later: 'bg-surface-muted text-ink',
}

/** The due pill of a row: «Vencido» red, «Hoy 15:10» yellow, later neutral. */
export function DuePill({ tone, children }: { tone: DueTone; children: ReactNode }) {
  return (
    <span className={`inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-sans text-[13px] font-medium uppercase tracking-[0.3px] ${PILL[tone]}`}>
      <Clock aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.4} />
      {children}
    </span>
  )
}

/** Who holds a row: their initials (a name for screen readers), or nothing. */
export function HolderMark({ email, mine }: { email: string; mine: boolean }) {
  const words = mine ? 'Lo tienes tú' : `Lo tiene ${nameOf(email)}`
  return (
    <span className="inline-flex shrink-0" title={words}>
      <Avatar name={nameOf(email)} size={30} />
      <span className="sr-only">{words}</span>
    </span>
  )
}
