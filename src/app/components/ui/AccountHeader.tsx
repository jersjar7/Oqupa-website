import Avatar from './Avatar'

interface AccountHeaderProps {
  /** The inmobiliaria, or the independent asesor's own name. */
  name: string
  /** "Administrador", "Asesor", "Asesor independiente". */
  role: string
  logoUrl?: string
  /** The asesor's own photo (round) rather than an inmobiliaria logo (square). */
  personal?: boolean
  className?: string
}

/**
 * The top of the Negocio side menu (UI-03 board b-w-sidebar, NEG-13,
 * ADR-086): who this Negocio is and her role in it. One person, one account,
 * so it is not a button, has no chevron and opens nothing — a label on the
 * menu's white, with a hairline under it, never a filled box like a row.
 */
export default function AccountHeader({ name, role, logoUrl, personal = false, className = '' }: AccountHeaderProps) {
  return (
    <div className={`flex w-full min-w-0 items-center gap-2.5 border-b border-border px-3 pb-3 ${className}`}>
      <Avatar name={name} photoUrl={logoUrl} size={38} square={!personal} className={personal ? '' : '!rounded-[6px]'} />
      <div className="min-w-0 flex-1">
        <p title={name} className="line-clamp-2 break-words font-sans text-[15px] font-medium leading-5 text-ink">{name}</p>
        <p className="truncate text-[13px] leading-[18px] text-ink-secondary">{role}</p>
      </div>
    </div>
  )
}
