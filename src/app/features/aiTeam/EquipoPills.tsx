// IA-24 — the two pills at the top right of Equipo: Miembros and Conexiones de IA (concept w-ia-agency).
import { Link } from 'react-router-dom'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import { AI_TEAM_PATH, EQUIPO_PATH } from './aiTeamPaths'
import { TEAM_PAGE } from './aiTeamWords'

const PILL = 'inline-flex min-h-11 items-center rounded-full px-5 font-sans text-[15px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2'

/** Shown only while the AI switch is on, so a team without it sees Equipo exactly as before. */
export default function EquipoPills({ active }: { active: 'members' | 'ai' }) {
  const on = useCapabilitySwitch(AI_CONNECTIONS_SWITCH)
  if (!on) return null
  return (
    <nav aria-label="Equipo" className="flex flex-wrap gap-2">
      <Link to={EQUIPO_PATH} aria-current={active === 'members' ? 'page' : undefined} className={`${PILL} ${active === 'members' ? 'bg-secondary text-white' : 'bg-white text-ink inset-ring-1 inset-ring-border hover:bg-cream-strong'}`}>{TEAM_PAGE.tabMembers}</Link>
      <Link to={AI_TEAM_PATH} aria-current={active === 'ai' ? 'page' : undefined} className={`${PILL} ${active === 'ai' ? 'bg-secondary text-white' : 'bg-white text-ink inset-ring-1 inset-ring-border hover:bg-cream-strong'}`}>{TEAM_PAGE.tabAi}</Link>
    </nav>
  )
}
