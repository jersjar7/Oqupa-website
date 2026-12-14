// ACC-03 — the way to "Crear mi inmobiliaria", on Mi perfil. Only while the
// commandGateway, inmobiliarias and inmobiliariaCreate switches are all on
// (missing = off; production shows nothing until each one is). Not for a
// member of an inmobiliaria (NEG-13).
import { Link } from 'react-router-dom'
import { Building2, ChevronRight } from 'lucide-react'
import { useInmobiliariaCreateOn } from '../inmobiliariaSwitches'
import type { AccountContext } from '@/app/features/account/accountContext'

interface Props {
  className?: string
  /**
   * NEG-13 (ADR-086): one person, one account — never offered to a member.
   * The caller's useAccountContext(): hidden once she is known to be a
   * member; while that is being read, or left out, it shows as before (the
   * server refuses a member's create anyway: needsLock).
   */
  account?: AccountContext | null
}

export default function CrearInmobiliariaLink({ className = '', account }: Props) {
  const on = useInmobiliariaCreateOn()
  if (!on || account?.kind === 'member') return null
  return (
    <Link
      to="/app/inmobiliaria/crear"
      state={{ from: '/app/profile' }}
      className={`flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-white px-4 py-3 transition-colors hover:bg-background-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 ${className}`}
    >
      <Building2 aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
      <span className="min-w-0 flex-1 font-sans text-base font-medium text-ink">Crear mi inmobiliaria</span>
      <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-text-secondary" strokeWidth={2} />
    </Link>
  )
}
