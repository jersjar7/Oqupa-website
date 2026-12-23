import { useEffect, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { ACCOUNT_BLOCKS_SWITCH } from '@/app/features/blocking/blockedOwnersStore'
import { accountMenu } from './accountMenu'
import { AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import { STUDIO_SETTINGS_SWITCH } from '@/app/features/studioSettings/studioSettingsWords'
import { PhoneProHeader, usePhonePro } from '@/app/components/shell/phonePro'
import { useAuthStore } from '@/stores/authStore'
import { useOwnPhotoRef } from '@/app/features/profilePhoto/profilePhotoSwitch'
import { profilePhoto } from '@/lib/imageUrl'

/**
 * DISC-11 (W-C3) — the Ajustes title and its left menu around one account
 * page: Cuenta, and the pages under it (PRO-12's Nombre y foto, C67).
 * `activeTo` keeps «Cuenta» lit on a page under it.
 */
export default function AjustesShell({ children, activeTo }: { children: ReactNode; activeTo?: string }) {
  // VAR-60 (m-w-settings): on a phone with the drawn shell, its own header («← Tú», her photo) and a large title; the menu is a list the page draws.
  const pro = usePhonePro()
  const { user } = useAuthStore()
  const ownPhoto = useOwnPhotoRef(user)
  useEffect(() => {
    if (!pro) return
    document.documentElement.setAttribute('data-phone-pro-own', '')
    return () => document.documentElement.removeAttribute('data-phone-pro-own')
  }, [pro])
  // BLK-01: «Usuarios bloqueados» while blocks follow the account.
  // STU-S1: and «Conexiones de IA» while its page exists (both switches on).
  const aiSwitch = useCapabilitySwitch(AI_CONNECTIONS_SWITCH)
  const studioSwitch = useCapabilitySwitch(STUDIO_SETTINGS_SWITCH)
  const aiOn = aiSwitch && studioSwitch
  const menu = accountMenu(useCapabilitySwitch(ACCOUNT_BLOCKS_SWITCH), aiOn)
  if (pro) {
    return (
      <>
        <PhoneProHeader back={{ label: 'Tú', to: '/app/profile' }} name={user?.name?.trim() || user?.email || 'Tú'} photoUrl={ownPhoto ? profilePhoto(ownPhoto) : undefined} />
        <div className="px-4 pb-10 pt-5">
          <h1 className="font-serif text-[34px] font-normal leading-[1.1] text-ink">Ajustes</h1>
          <section className="mt-4 min-w-0">{children}</section>
        </div>
      </>
    )
  }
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
