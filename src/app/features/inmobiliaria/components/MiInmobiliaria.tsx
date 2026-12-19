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
import { ChevronRight, Clock } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useMembershipJoinOn } from '../inmobiliariaSwitches'
import { dayMonth, readMine, type Mine } from '../services/membershipService'
import Avatar from '@/app/components/ui/Avatar'
import Card from '@/app/components/ui/Card'
import { initialsName } from '@/app/features/companyPages/lib/publicPages'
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
    const tile = <Avatar name={initialsName(m.name)} size={40} square className="font-serif! font-normal! rounded-[10px]!" />
    const words = (
      <span className="min-w-0 flex-1">
        <span className="block break-words font-sans text-base font-medium text-ink">Trabajas en {m.name}</span>
        <span className="block text-[15px] text-ink-secondary">{line}</span>
      </span>
    )
    const chevron = <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-text-secondary" strokeWidth={2} />
    const HEAD = 'flex min-h-12 items-center gap-3 rounded-xl'
    const LINKED = `${HEAD} -m-2 p-2 transition-colors hover:bg-background-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2`
    const head = m.admin
      ? <Link to="/app/inmobiliaria/equipo" className={LINKED}>{tile}{words}{chevron}</Link>
      : <div className={HEAD}>{tile}{words}</div>
    // Batch 4 (L78): on a phone the row opens her inmobiliaria's list.
    const phone = negocioMenu && (
      <Link to="/app/negocio" className={`${LINKED} md:hidden`}>{tile}{words}{chevron}</Link>
    )
    // As drawn (w-profile): one card — where she works, a line, then her
    // place and SALIR (NEG-17, ACC-13).
    return (
      <Card data-card="inmobiliaria" className={className}>
        {phone}
        {phone ? <div className="hidden md:block">{head}</div> : head}
        <div className="my-4 border-t border-border" />
        <SalirInmobiliaria inmId={m.inmId} inmName={m.name} titular={m.titular} admin={m.admin} />
      </Card>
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
