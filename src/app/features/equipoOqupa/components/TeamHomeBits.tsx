import { useEffect, useRef } from 'react'
import { NavLink } from 'react-router-dom'
import { BadgeCheck, BookOpen, Building2, FileText, Flag, ScanFace, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { canAccess } from '@/app/features/access/people'

const KIND_ICON: Record<string, LucideIcon> = {
  'identity.review': ScanFace,
  'ruc.check': Building2,
  'mvcs.check': BadgeCheck,
  report: Flag,
  takedown: Flag,
  'libro.hoja': BookOpen,
  'data.access': ShieldCheck,
  'data.correction': ShieldCheck,
  'data.deletion': ShieldCheck,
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
 * Hoy · Verificar RUC · Reportes y retiros · WhatsApp de asesores · Para contactar (Ventas, NEG-36) · Accesos · Registro. Verificar
 * RUC only for the Verificar area (PUB-29), WhatsApp de asesores only for the
 * WhatsApp area (PUB-32, concept M17), Accesos and Registro only for
 * Supervisión (concept M18, M19); a person with one tab sees no tab row at all.
 */
export function TeamHomeTabs() {
  const { user } = useAuthStore()
  // PUB-29: Verificar RUC for the Verificar area. One tab alone (Hoy) is no row.
  const ruc = canAccess(user?.email, 'verification')
  const wa = canAccess(user?.email, 'whatsapp')
  // PUB-35: Reportes y retiros for the Moderar area.
  const mod = canAccess(user?.email, 'moderation')
  const accesos = canAccess(user?.email, 'supervision')
  // PUB-36: Pedidos de datos for the Privacidad area.
  const datos = canAccess(user?.email, 'privacy')
  // NEG-36: Para contactar for the Ventas area.
  const ventas = canAccess(user?.email, 'sales')
  // On a phone the tabs are one row that scrolls: the open one is brought into view.
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = nav.current
    const on = el?.querySelector<HTMLElement>('[aria-current="page"]')
    if (el && on && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, on.offsetLeft - el.offsetLeft - 16)
  })
  if (!ruc && !mod && !wa && !accesos && !datos && !ventas) return null
  const tab = ({ isActive }: { isActive: boolean }) =>
    `inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-full px-4 font-sans text-sm font-medium uppercase tracking-[0.6px] transition-colors ${
      isActive ? 'bg-secondary text-white' : 'text-ink-secondary hover:bg-cream-strong hover:text-ink'
    }`
  return (
    <nav ref={nav} aria-label="Equipo Oqupa" className="-mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
      <NavLink to="/app/equipo-oqupa" end className={tab}>Hoy</NavLink>
      {ruc && <NavLink to="/app/equipo-oqupa/verificar-ruc" className={tab}>Verificar RUC</NavLink>}
      {datos && <NavLink to="/app/equipo-oqupa/datos" end className={tab}>Datos personales</NavLink>}
      {mod && <NavLink to="/app/equipo-oqupa/reportes" className={tab}>Reportes y retiros</NavLink>}
      {wa && <NavLink to="/app/equipo-oqupa/whatsapp" className={tab}>WhatsApp de asesores</NavLink>}
      {ventas && <NavLink to="/app/equipo-oqupa/para-contactar" className={tab}>Para contactar</NavLink>}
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
