// PRO-16 — Tu perfil y QR for an independent asesor, behind the website
// switch `webAsesorProfile` (config/capabilities, literally `true`; on for
// staging only). It also needs what the page reads and writes: the server's
// `asesorProfiles` (his public page) and `soyAsesor`; «Sobre mí» needs the
// server's `asesorAbout` as well (PRO-03). Off, no address, menu row or text
// exists: every screen is as before. This decides what is SHOWN; the server
// and the rules decide what is allowed.
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import { useViewAsOrSelf } from '@/app/components/shell/viewAsContext'
import { useAuthStore } from '@/stores/authStore'
import { ASESOR_ABOUT_SWITCH, ASESOR_PROFILE_SWITCH } from './lib/asesorProfileLib'

/** 'on' only for a verified asesor who is not a member, with the switches on. */
export function useAsesorProfileAccess(): 'loading' | 'off' | 'on' {
  const on = useCapabilitySwitchState(ASESOR_PROFILE_SWITCH)
  const profiles = useCapabilitySwitchState('asesorProfiles')
  const soy = useCapabilitySwitchState('soyAsesor')
  const { ctx, settled } = useAccountContext()
  const viewAs = useViewAsOrSelf()
  const realtor = useAuthStore((s) => !!s.user?.isVerifiedRealtor)
  if (on === 'loading' || profiles === 'loading' || soy === 'loading') return 'loading'
  if (!on || !profiles || !soy || viewAs !== 'self') return 'off'
  if (!settled) return 'loading'
  return ctx?.kind === 'independent' && realtor ? 'on' : 'off'
}

/** «Sobre mí» is edited here and shown on the public page. */
export function useAboutOn(): boolean {
  // Every hook runs on every render (rules of hooks); `&&` between hook calls skipped some.
  const profile = useCapabilitySwitchState(ASESOR_PROFILE_SWITCH)
  const about = useCapabilitySwitchState(ASESOR_ABOUT_SWITCH)
  const profiles = useCapabilitySwitchState('asesorProfiles')
  return profile === true && about === true && profiles === true
}
