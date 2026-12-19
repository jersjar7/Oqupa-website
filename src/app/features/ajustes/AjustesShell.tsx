import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { ACCOUNT_BLOCKS_SWITCH } from '@/app/features/blocking/blockedOwnersStore'
import { accountMenu } from './accountMenu'

/**
 * DISC-11 (W-C3) — the Ajustes title and its left menu around one account
 * page: Cuenta, and the pages under it (PRO-12's Nombre y foto, C67).
 * `activeTo` keeps «Cuenta» lit on a page under it.
 */
export default function AjustesShell({ children, activeTo }: { children: ReactNode; activeTo?: string }) {
  // BLK-01: «Usuarios bloqueados» while blocks follow the account.
  const menu = accountMenu(useCapabilitySwitch(ACCOUNT_BLOCKS_SWITCH))
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-28 sm:px-6 md:pt-32 lg:px-8">
      <h1 className="font-serif text-[28px] font-normal text-text-primary md:text-[32px]">Ajustes</h1>
      <div className="mt-6 flex flex-col gap-6 md:flex-row md:items-start md:gap-8">
        <nav aria-label="Ajustes" className="-mx-1 flex flex-wrap gap-0.5 md:mx-0 md:gap-1 md:flex-nowrap md:w-[240px] md:flex-none md:flex-col">
          {menu.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                `flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-2.5 font-sans md:gap-3 md:px-3.5 text-[15px] font-medium transition-colors ${
                  isActive || to === activeTo ? 'bg-green-soft text-green-d' : 'text-ink-secondary hover:bg-cream-strong hover:text-ink'
                }`
              }
            >
              <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>

        <section className="min-w-0 flex-1 md:max-w-[720px]">{children}</section>
      </div>
    </div>
  )
}
