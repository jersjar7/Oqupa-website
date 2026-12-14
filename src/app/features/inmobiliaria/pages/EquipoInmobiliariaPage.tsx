// ACC-05 — Equipo for an inmobiliaria's admins (concept w-team W-F21,
// w-invite W-F23, memberconfirm A-H6). The places line, INVITAR (a link the
// admin sends from her own WhatsApp, or copies — Oqupa sends nothing), the
// requests to join with SÍ, ES DE MI EQUIPO / AHORA NO / NO ES DE AQUÍ, the
// open invitations, and each person's role, "Atiende por defecto" and Quitar.
// The server decides every read and change (admin only, titular protections,
// places); this page only carries its answers. Behind membershipJoin.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import Avatar from '@/app/components/ui/Avatar'
import Button from '@/app/components/ui/Button'
import ChoiceGroup, { type Choice } from '@/app/components/ui/ChoiceGroup'
import DialogActions from '@/app/components/ui/DialogActions'
import Modal from '@/app/components/ui/Modal'
import PhoneField, { validatePhone } from '@/app/components/ui/PhoneField'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { thumbnail } from '@/lib/imageUrl'
import { useMembershipJoinState } from '../inmobiliariaSwitches'
import {
  cancelInvite, changeRole, dayMonth, decide, invite, newIdempotencyKey, placesLine, readMine, readTeam,
  removeMember, roleLine, setDefault,
  type Answer, type InviteLink, type Role, type Team, type TeamMember,
} from '../services/membershipService'

export const PAGE_TITLE = 'Equipo'
const COLUMN = 'w-full max-w-[720px] px-4 sm:px-6'

type RoleChoice = 'asesor' | 'admin_attends' | 'admin'
const toArgs = (c: RoleChoice): { role: Role; attends: boolean } =>
  c === 'asesor' ? { role: 'asesor', attends: true } : { role: 'admin', attends: c === 'admin_attends' }
const fromMember = (m: { role: Role; attends: boolean }): RoleChoice =>
  m.role === 'asesor' ? 'asesor' : m.attends ? 'admin_attends' : 'admin'

function roleChoices(team: Team, current?: RoleChoice): Choice<RoleChoice>[] {
  const out: Choice<RoleChoice>[] = [
    { value: 'asesor', title: 'Asesor', description: 'Atiende compradores y publica.' },
    { value: 'admin_attends', title: 'Administrador que atiende', description: 'Maneja el equipo y también atiende compradores.' },
  ]
  if (team.canInviteNonAttendingAdmin || current === 'admin') {
    out.push({ value: 'admin', title: 'Administrador que no atiende', description: 'Maneja el equipo. No usa un lugar del plan.' })
  }
  return out
}

/** One key per action until it is answered: a retry after a lost answer is the same command. */
function useKeys() {
  const keys = useRef(new Map<string, string>())
  return {
    get: (what: string) => {
      let k = keys.current.get(what)
      if (!k) {
        k = newIdempotencyKey()
        keys.current.set(what, k)
      }
      return k
    },
    done: (what: string) => { keys.current.delete(what) },
  }
}

export default function EquipoInmobiliariaPage() {
  const on = useMembershipJoinState()
  useSetPageMeta({ title: PAGE_TITLE })
  const uid = useAuthStore((s: { firebaseUser: { uid: string } | null }) => s.firebaseUser?.uid ?? null)
  const [inm, setInm] = useState<{ inmId: string } | null | 'loading'>('loading')

  useEffect(() => {
    if (on !== true || !uid) return
    let live = true
    void readMine(uid).then((out) => {
      if (!live) return
      const m = out.ok ? out.mine.member : null
      setInm(m && m.admin ? { inmId: m.inmId } : null)
    })
    return () => { live = false }
  }, [on, uid])

  if (on === 'loading' || (on === true && inm === 'loading')) {
    return <div className={`${COLUMN} py-8`}><PageSkeleton rows={3} /></div>
  }
  if (!on || !inm || inm === 'loading') return <Navigate to="/app/profile" replace />
  return <TeamView inmId={inm.inmId} />
}

function TeamView({ inmId }: { inmId: string }) {
  const [team, setTeam] = useState<Team | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false)
  const [editing, setEditing] = useState<TeamMember | null>(null)
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const keys = useKeys()

  const load = useCallback(async () => {
    const out = await readTeam(inmId)
    if (out.ok) {
      setTeam(out.team)
      setLoadError(null)
    } else setLoadError(out.message)
  }, [inmId])

  useEffect(() => { void load() }, [load])

  async function answer(reqUid: string, a: Answer) {
    const what = `decide:${reqUid}:${a}`
    setBusy(what)
    setRowError(null)
    const out = await decide(inmId, reqUid, a, keys.get(what))
    setBusy(null)
    if (out.ok || !out.thrown) keys.done(what)
    if (!out.ok) {
      setRowError({ id: reqUid, text: out.message })
      if (!out.thrown) void load()
      return
    }
    void load()
  }

  async function cancel(inviteId: string) {
    const what = `cancel:${inviteId}`
    setBusy(what)
    setRowError(null)
    const out = await cancelInvite(inmId, inviteId, keys.get(what))
    setBusy(null)
    if (out.ok || !out.thrown) keys.done(what)
    if (!out.ok) setRowError({ id: inviteId, text: out.message })
    void load()
  }

  if (!team) {
    return (
      <div className={`${COLUMN} py-8`}>
        {loadError ? (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-base text-ink">{loadError}</p>
            <Button variant="outline" onClick={() => void load()}>Reintentar</Button>
          </div>
        ) : <PageSkeleton rows={3} />}
      </div>
    )
  }

  const canInviteSomeone = team.canInvite || team.canInviteNonAttendingAdmin
  const noPlaceReason = team.places.plan === 'negocio'
    ? 'No quedan lugares libres en tu plan. Cancela una invitación o quita a alguien para liberar uno.'
    : team.places.plan === 'paused'
      ? 'Tu plan está en pausa.'
      : 'Para sumar personas necesitas el plan Negocio.'

  return (
    <div className={`${COLUMN} flex flex-col gap-8 py-6`}>
      <section className="flex flex-col gap-4">
        <p className="text-base text-ink">
          {team.places.plan === 'negocio' ? placesLine(team.places) : noPlaceReason}
        </p>
        <div>
          <Button
            variant="main"
            onClick={() => setInviting(true)}
            disabled={!canInviteSomeone}
            reason={canInviteSomeone ? undefined : noPlaceReason}
          >
            Invitar
          </Button>
        </div>
      </section>

      {team.requests.length > 0 && (
        <section aria-labelledby="pedidos" className="flex flex-col gap-3">
          <h2 id="pedidos" className="font-sans text-sm font-medium uppercase text-ink">Piden entrar</h2>
          {team.requests.map((r) => (
            <div key={r.uid} className="rounded-card bg-white p-4">
              <div className="flex items-center gap-3">
                <Avatar name={r.name} photoUrl={r.photoKey ? thumbnail(r.photoKey) : undefined} />
                <div className="min-w-0">
                  <p className="break-words font-sans font-medium text-ink">{r.name}</p>
                  <p className="text-[15px] text-ink-secondary">
                    {r.expiresAt !== null ? `Su pedido vence el ${dayMonth(r.expiresAt)}` : 'Pidió entrar'}
                    {r.laterBy ? ` · ${r.laterBy} dijo «ahora no»` : ''}
                  </p>
                </div>
              </div>
              {rowError?.id === r.uid && <p role="alert" className="mt-3 text-[15px] text-error-strong">{rowError.text}</p>}
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button
                  variant="main"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => void answer(r.uid, 'yes')}
                  isLoading={busy === `decide:${r.uid}:yes`}
                  disabled={busy !== null || !team.canInvite}
                >
                  Sí, es de mi equipo
                </Button>
                <Button variant="ghost" size="sm" className="w-full sm:w-auto" onClick={() => void answer(r.uid, 'later')} isLoading={busy === `decide:${r.uid}:later`} disabled={busy !== null}>
                  Ahora no
                </Button>
                <Button variant="ghost" size="sm" className="w-full sm:w-auto" onClick={() => void answer(r.uid, 'no')} isLoading={busy === `decide:${r.uid}:no`} disabled={busy !== null}>
                  No es de aquí
                </Button>
              </div>
              {!team.canInvite && <p className="mt-2 text-[15px] text-ink-secondary">{noPlaceReason}</p>}
            </div>
          ))}
        </section>
      )}

      {team.invitations.length > 0 && (
        <section aria-labelledby="invitaciones" className="flex flex-col gap-3">
          <h2 id="invitaciones" className="font-sans text-sm font-medium uppercase text-ink">Invitaciones abiertas</h2>
          <ul className="flex flex-col divide-y divide-separator rounded-card bg-white">
            {team.invitations.map((i) => (
              <li key={i.inviteId} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-sans font-medium text-ink">{i.maskedPhone}</p>
                  <p className="text-[15px] text-ink-secondary">
                    {roleLine(i)}{i.expiresAt !== null ? ` · vence el ${dayMonth(i.expiresAt)}` : ''}
                  </p>
                  {rowError?.id === i.inviteId && <p role="alert" className="mt-1 text-[15px] text-error-strong">{rowError.text}</p>}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void cancel(i.inviteId)}
                  isLoading={busy === `cancel:${i.inviteId}`}
                  disabled={busy !== null}
                  aria-label={`Cancelar la invitación a ${i.maskedPhone}`}
                >
                  Cancelar
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="personas" className="flex flex-col gap-3">
        <h2 id="personas" className="font-sans text-sm font-medium uppercase text-ink">Personas</h2>
        <ul className="flex flex-col divide-y divide-separator rounded-card bg-white">
          {team.members.map((m) => (
            <li key={m.uid} className="flex items-center gap-3 p-4">
              <Avatar name={m.name} photoUrl={m.photoKey ? thumbnail(m.photoKey) : undefined} />
              <div className="min-w-0 flex-1">
                <p className="break-words font-sans font-medium text-ink">
                  {m.name}{m.uid === team.me.uid ? ' (tú)' : ''}
                </p>
                <p className="text-[15px] text-ink-secondary">
                  {[m.titular ? 'Titular' : null, roleLine(m, m.defaultAssignee)].filter(Boolean).join(' · ')}
                </p>
              </div>
              {m.uid !== team.me.uid && !m.titular && (
                <Button variant="ghost" size="sm" onClick={() => setEditing(m)} aria-label={`Cambiar a ${m.name}`}>
                  Cambiar
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <InviteSheet open={inviting} team={team} inmId={inmId} onClose={() => { setInviting(false); void load() }} />
      {editing && (
        <MemberSheet
          member={editing}
          team={team}
          inmId={inmId}
          onClose={(changed) => { setEditing(null); if (changed) void load() }}
        />
      )}
    </div>
  )
}

function InviteSheet({ open, team, inmId, onClose }: { open: boolean; team: Team; inmId: string; onClose: () => void }) {
  const [phone, setPhone] = useState('')
  const [choice, setChoice] = useState<RoleChoice>('asesor')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [made, setMade] = useState<InviteLink | null>(null)
  const [copied, setCopied] = useState(false)
  const key = useRef<string | null>(null)

  useEffect(() => {
    if (!open) return
    setPhone(''); setChoice('asesor'); setError(null); setMade(null); setCopied(false); key.current = null
  }, [open])

  const choices = roleChoices(team)
  // An attending role needs a free place; a non-attending admin does not.
  const needsPlace = choice !== 'admin'
  const blocked = needsPlace && !team.canInvite
  const phoneOk = validatePhone(phone) === null

  async function send() {
    if (!phoneOk || blocked || sending) return
    setSending(true)
    setError(null)
    key.current ??= newIdempotencyKey()
    const out = await invite(inmId, { phone, ...toArgs(choice) }, key.current)
    setSending(false)
    if (out.ok) {
      key.current = null
      setMade(out.invite)
      return
    }
    if (!out.thrown) key.current = null
    setError(out.message)
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setError('No pudimos copiar el enlace. Selecciónalo y cópialo a mano.')
    }
  }

  return (
    <Modal isOpen={open} onClose={onClose} placement="sheet" title={made ? 'Invitación lista' : 'Invitar a tu equipo'}>
      {made ? (
        <div className="flex flex-col gap-4">
          <p className="text-base text-ink">
            Envíala tú desde tu WhatsApp a {made.maskedPhone}.
            {made.expiresAt !== null ? ` Vence el ${dayMonth(made.expiresAt)}.` : ''}
          </p>
          <p className="break-all rounded-[14px] bg-surface-muted px-4 py-3 font-sans text-[15px] text-ink">{made.link}</p>
          {error && <p role="alert" className="text-[15px] text-error-strong">{error}</p>}
          <div className="flex flex-col gap-3">
            <a
              href={made.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center justify-center rounded-full bg-secondary px-6 font-sans text-base font-bold uppercase tracking-[1px] text-white hover:bg-green-d"
            >
              Abrir WhatsApp
            </a>
            <Button variant="outline" className="w-full" onClick={() => void copy(made.link)}>
              {copied ? 'Enlace copiado' : 'Copiar enlace'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <PhoneField label="Celular" value={phone} onValueChange={setPhone} />
          <ChoiceGroup wide label="Rol" options={choices} value={choice} onChange={setChoice} />
          <p className="text-[15px] leading-[21px] text-ink-secondary">
            {needsPlace
              ? 'La invitación guarda un lugar de tu plan por 7 días, hasta que la acepte o la canceles.'
              : 'Un administrador que no atiende no usa un lugar del plan.'}
          </p>
          {blocked && <p className="text-[15px] text-ink">No quedan lugares libres en tu plan. Cancela una invitación o quita a alguien para liberar uno.</p>}
          {error && <p role="alert" className="text-[15px] text-error-strong">{error}</p>}
          <DialogActions>
            <Button variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button variant="main" onClick={() => void send()} isLoading={sending} disabled={!phoneOk || blocked || sending}>
              Crear invitación
            </Button>
          </DialogActions>
        </div>
      )}
    </Modal>
  )
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name

function MemberSheet({ member, team, inmId, onClose }: {
  member: TeamMember; team: Team; inmId: string; onClose: (changed: boolean) => void
}) {
  const [choice, setChoice] = useState<RoleChoice>(fromMember(member))
  const [removing, setRemoving] = useState(false)
  const [assignTo, setAssignTo] = useState<string>('default')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const keys = useKeys()
  // Only the titular removes or changes another admin; the server says so too.
  const lockedAdmin = member.role === 'admin' && !team.me.titular
  const attendingOthers = team.members.filter((m) => m.attends && m.uid !== member.uid)
  // The server's fallback: the default asesor, else (she was the default) the longest-serving one.
  const defaultOther = attendingOthers.find((m) => m.defaultAssignee) ?? null
  const current = fromMember(member)

  async function run(what: string, fn: (key: string) => Promise<{ ok: boolean; thrown?: boolean; message?: string }>) {
    setBusy(what)
    setError(null)
    const out = await fn(keys.get(what))
    setBusy(null)
    if (out.ok || !out.thrown) keys.done(what)
    if (out.ok) onClose(true)
    else setError(out.message ?? null)
  }

  return (
    <Modal isOpen onClose={() => onClose(false)} placement="sheet" title={removing ? `Quitar a ${firstName(member.name)} del equipo` : member.name}>
      {removing ? (
        <div className="flex flex-col gap-4">
          <p className="text-base text-ink">
            {firstName(member.name)} deja {team.name || 'la inmobiliaria'}. Su perfil y sus calificaciones siguen siendo suyos.
          </p>
          <p aria-hidden="true" className="font-sans text-sm font-medium uppercase text-ink">¿Quién atiende sus publicaciones?</p>
          <ChoiceGroup
            wide
            label="¿Quién atiende sus publicaciones?"
            options={[
              { value: 'default', title: defaultOther ? `${defaultOther.name} (atiende por defecto)` : 'Quien lleva más tiempo en el equipo' },
              ...attendingOthers.filter((m) => m !== defaultOther).map((m) => ({ value: m.uid, title: m.name })),
            ]}
            value={assignTo}
            onChange={setAssignTo}
          />
          {error && <p role="alert" className="text-[15px] text-error-strong">{error}</p>}
          <DialogActions>
            <Button variant="ghost" onClick={() => setRemoving(false)} disabled={busy !== null}>Atrás</Button>
            <Button
              variant="destructive"
              isLoading={busy === 'remove'}
              disabled={busy !== null}
              onClick={() => void run('remove', (k) => removeMember(inmId, { uid: member.uid, assignTo: assignTo === 'default' ? null : assignTo }, k))}
            >
              Quitar del equipo
            </Button>
          </DialogActions>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {lockedAdmin ? (
            <p className="text-base text-ink">Solo el titular puede cambiar o quitar a un administrador.</p>
          ) : (
            <ChoiceGroup wide label="Rol" options={roleChoices(team, current)} value={choice} onChange={setChoice} />
          )}
          {error && <p role="alert" className="text-[15px] text-error-strong">{error}</p>}
          {!lockedAdmin && (
            <Button
              variant="main"
              disabled={choice === current || busy !== null}
              isLoading={busy === 'role'}
              onClick={() => void run('role', (k) => changeRole(inmId, { uid: member.uid, ...toArgs(choice) }, k))}
            >
              Guardar rol
            </Button>
          )}
          {member.attends && !member.defaultAssignee && (
            <Button
              variant="outline"
              disabled={busy !== null}
              isLoading={busy === 'default'}
              onClick={() => void run('default', (k) => setDefault(inmId, member.uid, k))}
            >
              Que atienda por defecto
            </Button>
          )}
          {!lockedAdmin && (
            <Button variant="destructive" disabled={busy !== null} onClick={() => setRemoving(true)}>
              Quitar del equipo
            </Button>
          )}
        </div>
      )}
    </Modal>
  )
}
