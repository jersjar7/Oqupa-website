// IA-32 — «Hecho por la IA de tu equipo» (concept w-ia-act-admin): what the team's AIs did in the company, and what she did to
// their connections. Never anyone's personal activity: the rows read are the company's own.
import type { ActivityEvent } from '@/app/features/activity/lib/activityDisplay'
import { aiNameOf } from './aiActivityModel'

export interface TeamItem {
  id: string
  at: Date | null
  title: string
  sub: string
  who: string
  ai: string | null
  icon: 'pause' | 'play' | 'plug' | 'sliders' | 'ai' | 'ban'
  connectionId: string | null
  refused: boolean
}

export interface TeamNames { people: Record<string, string>; connections: Record<string, { name: string; ai: string }> }

const TEAM_COMMANDS: Record<string, { icon: TeamItem['icon']; me: string; other: string }> = {
  'aiConnection.teamPause': { icon: 'pause', me: 'Pausaste la conexión de', other: 'Una administradora pausó la conexión de' },
  'aiConnection.teamResume': { icon: 'play', me: 'Reanudaste la conexión de', other: 'Una administradora reanudó la conexión de' },
  'aiConnection.teamRevoke': { icon: 'plug', me: 'Desconectaste la conexión de', other: 'Una administradora desconectó la conexión de' },
}

export function buildTeamFeed(events: ActivityEvent[], myUid: string, names: TeamNames, labelOf: (id: string) => string): TeamItem[] {
  const out: TeamItem[] = []
  for (const e of events) {
    const t = TEAM_COMMANDS[e.command]
    if (t && e.result === 'applied') {
      const id = e.target?.kind === 'aiConnection' ? e.target.id : null
      const c = id ? names.connections[id] : undefined
      const mine = e.actor.uid === myUid
      out.push({
        id: e.id, at: e.at, icon: t.icon, who: c?.name ?? 'una persona del equipo', ai: c?.ai ?? null, connectionId: id, refused: false,
        title: `${mine ? t.me : t.other} ${c?.name ?? 'una persona del equipo'}`,
        sub: e.command === 'aiConnection.teamRevoke' ? 'Su IA dejó de tener acceso al instante.' : e.command === 'aiConnection.teamPause' ? 'Lo que sigue queda bloqueado; lo ya hecho se queda.' : 'Su IA vuelve a funcionar.',
      })
    } else if (e.command === 'inmobiliaria.setAiPolicy' && e.result === 'applied') {
      out.push({ id: e.id, at: e.at, icon: 'sliders', who: names.people[e.actor.uid ?? ''] ?? 'Una administradora', ai: null, connectionId: null, refused: false, title: `${e.actor.uid === myUid ? 'Cambiaste' : 'Una administradora cambió'} la política de la inmobiliaria`, sub: 'Lo que ya no cabe se quitó al instante.' })
    } else if (e.actor.kind === 'ai' && ['listing.update', 'listing.setStatus', 'listing.setAvailability', 'listing.delete'].includes(e.command)) {
      const who = names.people[e.actor.uid ?? ''] ?? 'una persona del equipo'
      const ai = aiNameOf(e.actor.client)
      const refused = e.result === 'refused'
      const what = e.command === 'listing.update' ? ('price' in (e.after ?? {}) ? 'cambió un precio' : 'cambió la descripción') : e.command === 'listing.delete' ? 'quitó una casa' : e.command === 'listing.setStatus' ? 'cambió el estado de una casa' : 'cambió la disponibilidad'
      out.push({
        id: e.id, at: e.at, icon: refused ? 'ban' : 'ai', who, ai, connectionId: null, refused,
        title: refused ? `${ai} pidió una edición que no se hizo` : `${ai} ${what}`,
        sub: refused ? (e.refusal?.message || 'No se hizo nada.') : labelOf(e.target?.id ?? ''),
      })
    }
  }
  return out
}
