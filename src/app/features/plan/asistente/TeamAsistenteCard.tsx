// ASI-18 (J45, J46, J47) — the card beside the plan once the team has la asistente.
//  - before anyone connected WhatsApp: «Ahora, que cada asesor conecte su WhatsApp» with the asesores' faces, CONFIGURAR MI
//    ASISTENTE (only for an admin who attends buyers) and IR A ASISTENTE;
//  - afterwards, and while her end is waiting: «Asistentes de tu equipo» with «4 de 5», the week's conversations and the visits
//    she booked. The numbers are Asistente · el equipo's own (asistente.team); nothing is counted here.
import { Link } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import Avatar from '@/app/components/ui/Avatar'
import { thumbnail } from '@/lib/imageUrl'
import type { Team } from '@/app/features/asistenteTeam/teamService'

export const TEAM_ASISTENTE_PATH = '/app/asistente/equipo'
export const MINE_ASISTENTE_PATH = '/app/asistente'

export type CardKind = 'connect' | 'numbers' | 'link'

/** Which card: «connect» while no WhatsApp is connected yet, «numbers» after, «link» when the team's numbers cannot be read. */
export function cardKind(team: Team | null): CardKind {
  if (!team) return 'link'
  const connected = team.members.some((m) => m.whatsapp.state === 'connected' || m.whatsapp.state === 'pending')
  return connected ? 'numbers' : 'connect'
}

const Title = () => (
  <span className="flex items-center gap-2 font-serif text-[20px] font-normal leading-7 text-ink">
    <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-full bg-green-soft text-green-d"><Sparkles className="h-4 w-4" strokeWidth={1.8} /></span>
  </span>
)

function Stat({ big, label }: { big: string; label: string }) {
  return (
    <div className="min-w-0 flex-1 rounded-xl bg-surface-muted/60 px-3 py-2.5">
      <p className="font-serif text-[22px] font-normal leading-7 text-ink">{big}</p>
      <p className="font-sans text-xs leading-4 text-ink-secondary">{label}</p>
    </div>
  )
}

export default function TeamAsistenteCard({ team, kind, attends, ending }: { team: Team | null; kind: CardKind; attends: boolean; ending: boolean }) {
  if (kind === 'connect' && team) {
    const faces = team.members.filter((m) => m.state !== 'no_plan' && m.state !== 'plan_ended')
    const connected = faces.filter((m) => m.whatsapp.state === 'connected' || m.whatsapp.state === 'pending').length
    return (
      <section aria-label="Ahora, que cada asesor conecte su WhatsApp" className="rounded-2xl bg-white p-6 shadow-[0_2px_16px_rgba(0,0,0,0.06)]">
        <h2 className="flex items-start gap-2 font-serif text-[20px] font-normal leading-7 text-ink"><Title />Ahora, que cada asesor conecte su WhatsApp</h2>
        <p className="mt-2 font-sans text-[13px] text-ink">Cada asesor conecta su WhatsApp Business desde su cuenta.{attends ? ' Tú puedes conectar el tuyo ahora.' : ''}</p>
        <div className="mt-3 flex items-center gap-2">
          <ul className="flex -space-x-2" aria-label="Asesores">
            {faces.slice(0, 6).map((m) => <li key={m.uid}><Avatar name={m.name} photoUrl={m.photoKey ? thumbnail(m.photoKey) : undefined} size={32} /></li>)}
          </ul>
          <span className="font-sans text-xs text-ink-secondary">{connected} de {faces.length} conectados</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {attends && <Link to={MINE_ASISTENTE_PATH} className={BTN_MAIN}>Configurar mi asistente</Link>}
          <Link to={TEAM_ASISTENTE_PATH} className={attends ? BTN_OUTLINE : BTN_MAIN}>Ir a asistente</Link>
        </div>
      </section>
    )
  }
  if (kind === 'numbers' && team) {
    return (
      <section aria-label="Asistentes de tu equipo" className="rounded-2xl bg-white p-6 shadow-[0_2px_16px_rgba(0,0,0,0.06)]">
        <h2 className="flex items-center gap-2 font-serif text-[20px] font-normal leading-7 text-ink"><Title />Asistentes de tu equipo</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <Stat big={`${team.totals.withAsistente} de ${team.totals.members}`} label="asesores con asistente" />
          <Stat big={String(team.totals.conversations)} label="conversaciones con la asistente" />
          <Stat big={String(team.totals.visitsByAsistente)} label="visitas que agendaron" />
        </div>
        <p className="mt-3"><Link to={TEAM_ASISTENTE_PATH} className="font-sans text-[13px] font-medium text-secondary underline underline-offset-4">Ir a Asistente</Link></p>
      </section>
    )
  }
  return (
    <section aria-label="Asistentes de tu equipo" className="rounded-2xl bg-white p-6 shadow-[0_2px_16px_rgba(0,0,0,0.06)]">
      <h2 className="flex items-center gap-2 font-serif text-[20px] font-normal leading-7 text-ink"><Title />Asistentes de tu equipo</h2>
      <p className="mt-2 font-sans text-[13px] text-ink">{ending ? 'Siguen respondiendo hasta que termine.' : 'Mira cómo responde cada asistente.'}</p>
      <p className="mt-3"><Link to={TEAM_ASISTENTE_PATH} className="font-sans text-[13px] font-medium text-secondary underline underline-offset-4">Ir a Asistente</Link></p>
    </section>
  )
}

const BTN_BASE = 'inline-flex h-[46px] items-center justify-center rounded-full px-6 font-sans text-sm font-bold uppercase tracking-[1px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary'
const BTN_MAIN = `${BTN_BASE} bg-secondary text-white hover:bg-secondary-hover`
const BTN_OUTLINE = `${BTN_BASE} border-[1.5px] border-secondary text-secondary hover:border-secondary-hover`
