// Batch 4 (L78 m-w-negocio) — /app/negocio: on a phone the website has no side
// menu, so Grupos, Equipo and Tu página had no way in. Tú (Mi perfil) → her
// inmobiliaria's row → this list: every business page of the side menu, in the
// same order, a lock where her plan ended. Only for a member while her business
// pages are on (useNegocioPages); everyone else, and everyone while they are
// off, goes to /app — the address did not exist before.
import { Navigate } from 'react-router-dom'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { negocioMenuItems } from '@/app/components/shell/navItems'
import { useShellCapabilities } from '@/app/components/shell/useShellCapabilities'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { accountHeader, useAccountContext } from '@/app/features/account/accountContext'
import { useNegocioPages } from '../negocioSwitches'
import { useNegocioPlan } from '../useNegocioPlan'
import NegocioMenuList from '../components/NegocioMenuList'

const PAGE = 'mx-auto w-full max-w-xl px-4 py-5 sm:px-6 sm:py-8'

export default function NegocioMenuPage() {
  useSetPageMeta({ title: 'Negocio' })
  const n = useNegocioPages()
  const caps = useShellCapabilities()
  const { ctx } = useAccountContext()
  const items = negocioMenuItems(caps)
  const plan = useNegocioPlan(n.status === 'on' && n.role === 'admin' && items.length > 0 ? n.inmId : null)
  if (n.status === 'loading') return <div className={PAGE}><PageSkeleton rows={4} /></div>
  // View-as (another kind of person) leaves nothing to list: home, as for anyone else.
  if (n.status === 'off' || !ctx || ctx.kind !== 'member' || items.length === 0) return <Navigate to="/app" replace />
  const header = accountHeader(ctx, { name: '' })!
  const line = plan === 'negocio' ? `${header.role} · Oqupa Negocio` : header.role
  return <NegocioMenuList name={header.name} line={line} logoUrl={header.logoUrl} items={items} />
}
