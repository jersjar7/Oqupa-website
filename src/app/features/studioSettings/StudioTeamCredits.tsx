import { useCallback, useEffect, useState } from 'react'
import { Avatar, Card, Spinner, Switch } from '@/app/components/ui'
import { profilePhoto } from '@/lib/imageUrl'
import { readTeam, type TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
import { readStudioSettings, setStudioPolicy } from './studioSettingsService'
import { TEAM_CREDITS_WORDS as W } from './studioSettingsWords'

const ROLE = { admin: 'Administrador', asesor: 'Asesor' } as const

/**
 * «Créditos del equipo · Quién puede gastarlos» (w-ea-equipo): the admin's per-person switch. On = she generates on the
 * company's credits; off (the default) = her GENERAR becomes a request the admin decides. Administradores are always allowed.
 * Only an administrador sees it; the server decides again on every change (inmobiliaria.setStudioPolicy).
 * The balance block above it on «Todo el equipo» belongs to the credits screens.
 */
export default function StudioTeamCredits({ inmId, myUid, accountKey }: { inmId: string; myUid: string; accountKey?: string }) {
  const [view, setView] = useState<{ kind: 'loading' } | { kind: 'hidden' } | { kind: 'failed' } | { kind: 'ready'; members: TeamMember[]; allowed: string[] }>({ kind: 'loading' })

  const load = useCallback(async () => {
    const s = await readStudioSettings(myUid, accountKey ?? `inm_${inmId}`)
    if (!s.ok) return setView({ kind: 'failed' })
    // An asesor has no list to manage (and the server tells her no more than whether she may generate).
    if (!s.value.company || !s.value.company.admin) return setView({ kind: 'hidden' })
    const t = await readTeam(inmId)
    if (!t.ok) return setView({ kind: 'failed' })
    setView({ kind: 'ready', members: t.team.members, allowed: s.value.company.allowedToGenerate })
  }, [inmId, myUid, accountKey])
  useEffect(() => { void load() }, [load])

  if (view.kind === 'hidden') return null
  const people = view.kind === 'ready' ? view.members : []

  async function change(uid: string, on: boolean) {
    if (view.kind !== 'ready') return
    const asesorAllowed = view.allowed.filter((u) => people.some((m) => m.uid === u && m.role !== 'admin'))
    const next = on ? [...new Set([...asesorAllowed, uid])] : asesorAllowed.filter((u) => u !== uid)
    const r = await setStudioPolicy(inmId, next)
    if (!r.ok) throw new Error(r.message || W.saveFailed)
    setView({ kind: 'ready', members: view.members, allowed: r.value })
  }

  return (
    <Card padding="none" className="p-5" data-testid="studio-team-credits">
      <h2 className="font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary">{W.title}</h2>
      <p className="mt-3 font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary">{W.who}</p>
      {view.kind === 'loading' && <div className="mt-4"><Spinner size="md" /></div>}
      {view.kind === 'failed' && (
        <p role="alert" className="mt-3 text-sm text-error-strong">
          {W.loadFailed}{' '}
          <button type="button" className="underline underline-offset-[3px]" onClick={() => { setView({ kind: 'loading' }); void load() }}>Reintentar</button>
        </p>
      )}
      {view.kind === 'ready' && (
        <>
          <ul className="mt-2 divide-y divide-border border-t border-border">
            {people.map((m) => {
              const admin = m.role === 'admin'
              const on = admin || view.allowed.includes(m.uid)
              const mine = m.uid === myUid
              const line = admin
                ? (mine ? `${W.you} · ${ROLE.admin}` : ROLE.admin)
                : `${ROLE.asesor}${on ? '' : ` · ${W.askApproval}`}`
              return (
                <li key={m.uid} className="flex items-center gap-3 py-3">
                  <Avatar name={m.name} photoUrl={m.photoKey ? profilePhoto(m.photoKey) : undefined} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-sans text-[15px] font-medium text-ink">{m.name}</div>
                    <div className="truncate font-sans text-sm text-ink-secondary">{line}</div>
                  </div>
                  {admin ? (
                    // Always allowed: shown on, not a control.
                    <span role="img" aria-label={`${m.name}: siempre puede gastarlos`} className="relative inline-block h-8 w-[52px] shrink-0 rounded-full bg-secondary opacity-90">
                      <span className="absolute left-[3px] top-[3px] size-[26px] translate-x-5 rounded-full bg-white" />
                    </span>
                  ) : (
                    <Switch hideLabel label={`${m.name} puede gastar los créditos del equipo`} checked={on} onChange={(next) => change(m.uid, next)} />
                  )}
                </li>
              )
            })}
          </ul>
          <p className="mt-3 font-sans text-sm leading-5 text-ink-secondary">{W.footer}</p>
        </>
      )}
    </Card>
  )
}
