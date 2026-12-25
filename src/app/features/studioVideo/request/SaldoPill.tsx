// STU-UX-NAV — «TU SALDO 45 créditos» at the top of Crear and Mis proyectos (concept w-ea-crear, w-ea-proyectos). It opens Movimientos,
// where COMPRAR CRÉDITOS is (there is no separate «Tu saldo» page; the balance lives here). While the balance is read its place is
// kept (same size), so the row and the title under it never jump; a refusal hides it.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Wallet } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'
import { readCatalog } from '@/app/features/studioCredits/studioCreditsService'
import { SaldoShape } from '../skeletons'
import { CREAR } from './videoWords'

export const MOVEMENTS_PATH = '/app/estudio/movimientos'

export default function SaldoPill({ accountKey }: { accountKey: string }) {
  const [balance, setBalance] = useState<number | null | 'loading'>('loading')
  useEffect(() => {
    let stopped = false
    void readCatalog(accountKey).then((r) => { if (!stopped) setBalance(r.ok && r.balance ? r.balance.total : null) }, () => { if (!stopped) setBalance(null) })
    return () => { stopped = true }
  }, [accountKey])
  if (balance === 'loading') return <SaldoShape />
  if (balance === null) return null
  return (
    <Link to={MOVEMENTS_PATH} className={`inline-flex h-9 items-center gap-2 rounded-full bg-white px-4 font-sans text-sm shadow-light hover:bg-green-soft ${FOCUS_RING}`}>
      <Wallet aria-hidden="true" className="h-[18px] w-[18px] text-ink-secondary" />
      <span className="text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{CREAR.balance}</span>
      <span className="font-bold text-ink">{balance}</span>
      <span className="text-ink-secondary">{CREAR.credits}</span>
    </Link>
  )
}
