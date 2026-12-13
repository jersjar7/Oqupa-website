// ACC-03 — the way to "Crear mi inmobiliaria", on Mi perfil. Only while the
// commandGateway, inmobiliarias and inmobiliariaCreate switches are all on
// (missing = off; production shows nothing until each one is).
import { Link } from 'react-router-dom'
import { Building2, ChevronRight } from 'lucide-react'
import { useInmobiliariaCreateOn } from '../inmobiliariaSwitches'

export default function CrearInmobiliariaLink({ className = '' }: { className?: string }) {
  const on = useInmobiliariaCreateOn()
  if (!on) return null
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
