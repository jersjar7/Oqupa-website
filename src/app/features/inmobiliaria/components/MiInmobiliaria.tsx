// ACC-05 — the profile's inmobiliaria row. A member sees where she works (an
// admin's row opens Equipo); someone who asked to join sees it waiting and
// until when; everyone else keeps ACC-03's "Crear mi inmobiliaria". Read
// from the server (membership.mine) each time the profile opens.
//
// Batch 4 (L78 m-w-negocio): with her business pages on (`negocioMenu`), on a
// phone — no side menu there — the row opens her inmobiliaria's list
// (/app/negocio), admin or asesor. A computer keeps the row as before.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, ChevronRight, Clock } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useMembershipJoinOn } from '../inmobiliariaSwitches'
import { dayMonth, readMine, type Mine } from '../services/membershipService'
import CrearInmobiliariaLink from './CrearInmobiliariaLink'
import SalirInmobiliaria from './SalirInmobiliaria'
import type { AccountContext } from '@/app/features/account/accountContext'

const ROW = 'flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-white px-4 py-3'

export default function MiInmobiliaria({ className = '', account, negocioMenu = false }: { className?: string; account?: AccountContext | null; negocioMenu?: boolean }) {
  const on = useMembershipJoinOn()
  const uid = useAuthStore((s: { firebaseUser: { uid: string } | null }) => s.firebaseUser?.uid ?? null)
  const [mine, setMine] = useState<Mine | null>(null)

  useEffect(() => {
    if (!on || !uid) return
    let live = true
    void readMine(uid).then((out) => { if (live && out.ok) setMine(out.mine) })
    return () => { live = false }
  }, [on, uid])

  if (on && mine?.member) {
    const m = mine.member
    const line = m.titular ? 'Titular' : m.admin ? 'Administrador' : 'Asesor'
    const body = (
      <>
        <Building2 aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
        <span className="min-w-0 flex-1">
          <span className="block break-words font-sans text-base font-medium text-ink">Trabajas en {m.name}</span>
          <span className="block text-[15px] text-ink-secondary">{line}</span>
        </span>
        {m.admin && <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-text-secondary" strokeWidth={2} />}
      </>
    )
    const row = m.admin ? (
      <Link
        to="/app/inmobiliaria/equipo"
        className={`${ROW} transition-colors hover:bg-background-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 ${className}`}
      >
        {body}
      </Link>
    ) : <div className={`${ROW} ${className}`}>{body}</div>
    const phone = negocioMenu && (
      <Link
        to="/app/negocio"
        className={`${ROW} transition-colors hover:bg-background-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 md:hidden ${className}`}
      >
        <Building2 aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
        <span className="min-w-0 flex-1">
          <span className="block break-words font-sans text-base font-medium text-ink">Trabajas en {m.name}</span>
          <span className="block text-[15px] text-ink-secondary">{line}</span>
        </span>
        <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-text-secondary" strokeWidth={2} />
      </Link>
    )
    // NEG-17: SALIR (ACC-13) under where she works.
    return (
      <>
        {phone}
        {phone ? <div className="hidden md:block">{row}</div> : row}
        <SalirInmobiliaria className="mt-3" inmId={m.inmId} inmName={m.name} titular={m.titular} admin={m.admin} />
      </>
    )
  }
  if (on && mine?.request) {
    return (
      <div className={`${ROW} ${className}`}>
        <Clock aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
        <span className="min-w-0 flex-1">
          <span className="block break-words font-sans text-base font-medium text-ink">Falta que {mine.request.inmName} confirme</span>
          {mine.request.expiresAt !== null && (
            <span className="block text-[15px] text-ink-secondary">Tu pedido vence el {dayMonth(mine.request.expiresAt)}</span>
          )}
        </span>
      </div>
    )
  }
  return <CrearInmobiliariaLink className={className} account={account} />
}
