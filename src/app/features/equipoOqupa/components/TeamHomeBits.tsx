import { NavLink } from 'react-router-dom'
import { BadgeCheck, BookOpen, Building2, FileText, Flag, ScanFace, type LucideIcon } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { canAccess } from '@/app/features/access/people'

const KIND_ICON: Record<string, LucideIcon> = {
  'identity.review': ScanFace,
  'ruc.check': Building2,
  'mvcs.check': BadgeCheck,
  report: Flag,
  takedown: Flag,
  'libro.hoja': BookOpen,
}

/** The icon of a queue kind, on a soft green disc. */
export function KindIcon({ kind }: { kind: string }) {
  const Icon = KIND_ICON[kind] ?? FileText
  return (
    <span aria-hidden="true" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-soft text-green-d">
      <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
    </span>
  )
}

/**
 * Hoy · Verificar RUC · WhatsApp de asesores · Accesos · Registro. Verificar
 * RUC only for the Verificar area (PUB-29), WhatsApp de asesores only for the
 * WhatsApp area (PUB-32, concept M17), Accesos and Registro only for
 * Supervisión (concept M18, M19); a person with one tab sees no tab row at all.
 */
export function TeamHomeTabs() {
  const { user } = useAuthStore()
  // PUB-29: Verificar RUC for the Verificar area. One tab alone (Hoy) is no row.
  const ruc = canAccess(user?.email, 'verification')
  const wa = canAccess(user?.email, 'whatsapp')
  const accesos = canAccess(user?.email, 'supervision')
  if (!ruc && !wa && !accesos) return null
  const tab = ({ isActive }: { isActive: boolean }) =>
    `inline-flex h-10 items-center rounded-full px-4 font-sans text-sm font-medium uppercase tracking-[0.6px] transition-colors ${
      isActive ? 'bg-secondary text-white' : 'text-ink-secondary hover:bg-cream-strong hover:text-ink'
    }`
  return (
    <nav aria-label="Equipo Oqupa" className="mb-5 flex flex-wrap gap-1.5">
      <NavLink to="/app/equipo-oqupa" end className={tab}>Hoy</NavLink>
      {ruc && <NavLink to="/app/equipo-oqupa/verificar-ruc" className={tab}>Verificar RUC</NavLink>}
      {wa && <NavLink to="/app/equipo-oqupa/whatsapp" className={tab}>WhatsApp de asesores</NavLink>}
      {accesos && <NavLink to="/app/equipo-oqupa/accesos" className={tab}>Accesos</NavLink>}
      {accesos && <NavLink to="/app/equipo-oqupa/registro" className={tab}>Registro</NavLink>}
    </nav>
  )
}

/** The footnote of every team page (concept M1). */
export function AuditNote() {
  return (
    <p className="mt-6 font-serif text-xs font-light italic text-ink-tertiary">
      Cada vez que abres o decides algo, queda en el registro.
    </p>
  )
}
