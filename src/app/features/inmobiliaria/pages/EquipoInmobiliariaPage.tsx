// NEG-17 — Equipo for an inmobiliaria's admins (concept w-team, the row menu
// w-x-membermenu, w-invite, w-agentremove; spec 03 §2.2, §2.4, §2.6). Built on
// ACC-05's commands; the server decides every read and change (admins only,
// the titular protections of ADR-086 #9, the places), this page only carries
// its answers.
//
//   The table   each person (role, «Atiende por defecto», propiedades,
//               distritos, desde) and each pending invitation (masked number,
//               when it was made, when it ends, COPIAR ENLACE, cancel).
//   Requests    SÍ, ES DE MI EQUIPO only with a free place; AHORA NO and
//               NO ES DE AQUÍ always. No price anywhere (NEG-41).
//   INVITAR     the invitation (and its held place) is made first, then
//               WhatsApp opens with the link ready, or the link is copied.
//   ⋯           Sus propiedades, Rol, Atiende por defecto, Quitar del equipo
//               (another admin: the titular only; the titular: nobody).
//
// Behind membershipJoin (with commandGateway and inmobiliarias), off on
// production. Roles read in the masculine generic: gender is not recorded.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import {
  Building2, Check, Copy, Ellipsis, Handshake, House, Link2, MessageCircle, Shield, TriangleAlert, UserMinus, UserPlus, UserRoundCheck, Users, X,
} from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { PhoneProActions, usePhonePro } from '@/app/components/shell/phonePro'
import Avatar from '@/app/components/ui/Avatar'
import Badge from '@/app/components/ui/Badge'
import Button from '@/app/components/ui/Button'
import Checkbox from '@/app/components/ui/Checkbox'
import ChoiceGroup, { type Choice } from '@/app/components/ui/ChoiceGroup'
import ConfirmDialog from '@/app/components/ui/ConfirmDialog'
import { DataRow, DataTable, TableLoadingRows } from '@/app/components/ui/DataTable'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import Menu, { type MenuEntry } from '@/app/components/ui/Menu'
import Modal from '@/app/components/ui/Modal'
import PhoneField, { validatePhone } from '@/app/components/ui/PhoneField'
import { FOCUS_RING } from '@/app/components/ui/states'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { thumbnail } from '@/lib/imageUrl'
import { useNegocioPages } from '@/app/features/negocio/negocioSwitches'
import { listCompanyListings, loadRows } from '@/app/features/negocio/services/negocioService'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useNegocioFreeSwitch } from '@/app/features/negocioFree/negocioFreeSwitch'
import { ClosesLine, GratisPlanCard, GratisRequestCard } from '@/app/features/negocioFree/components/GratisEquipo'
import { gratisTeamSubtitle } from '@/app/features/negocioFree/gratisWords'
import EquipoPills from '@/app/features/aiTeam/EquipoPills'
import StudioTeamCredits from '@/app/features/studioSettings/StudioTeamCredits'
import { useMembershipJoinState } from '../inmobiliariaSwitches'
import {
  cancelInvite, cedePlaceTo, changeRole, dayMonth, decide, invite, newIdempotencyKey, placesLine, readMine, readTeam,
  removeMember, setDefault,
  type Answer, type InviteLink, type Role, type Team, type TeamInvitation, type TeamMember, type TeamRequest,
} from '../services/membershipService'
import {
  ago, attendsToast, canSayYes, districtsLine, fallbackAssignee, firstName, forgetInviteLink, forgetInviteLinks, inviteSentLine, keepInviteLink,
  keptInviteLinks, lastPlaceWarning, listingsByPerson, removeListingsLine, requestPlaceLines, roleBadge, teamSubtitle,
  theirListings, type PersonListings,
} from '../lib/teamWords'

export const PAGE_TITLE = 'Equipo'
const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const ic = 'h-[19px] w-[19px]'

/** One key per action until it is answered: a retry after a lost answer is the same command. */
function useKeys() {
  const keys = useRef(new Map<string, string>())
  return useMemo(() => ({
    get: (what: string) => {
      let k = keys.current.get(what)
      if (!k) { k = newIdempotencyKey(); keys.current.set(what, k) }
      return k
    },
    done: (what: string) => { keys.current.delete(what) },
    /** After a fresh read: what was pending is now known, so the next press is a new command. */
    clear: () => { keys.current.clear() },
  }), [])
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
      // No longer an administrator here: the invitation links she kept go too.
      if (out.ok && !(m && m.admin)) forgetInviteLinks(uid)
      setInm(m && m.admin ? { inmId: m.inmId } : null)
    })
    return () => { live = false }
  }, [on, uid])

  if (on === 'loading' || (on === true && inm === 'loading')) {
    return <div className={PAGE}><PageSkeleton rows={3} /></div>
  }
  if (!on || !inm || inm === 'loading' || !uid) return <Navigate to="/app/profile" replace />
  return (
    <ToastProvider>
      <TeamView inmId={inm.inmId} uid={uid} />
    </ToastProvider>
  )
}

type Dialog =
  | { kind: 'invite' }
  | { kind: 'role'; member: TeamMember; promote: boolean }
  | { kind: 'remove'; member: TeamMember }
  | { kind: 'cancel'; invitation: TeamInvitation }
  | null

function TeamView({ inmId, uid }: { inmId: string; uid: string }) {
  const [team, setTeam] = useState<Team | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [listings, setListings] = useState<Map<string, PersonListings> | null | 'none'>(null)
  const [links, setLinks] = useState<Map<string, string>>(new Map())
  const [dialog, setDialog] = useState<Dialog>(null)
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const keys = useKeys()
  const toast = useToast()
  const navigate = useNavigate()
  const negocio = useNegocioPages()
  // «Sus propiedades» filters the business Propiedades — only there while it is on.
  const propiedadesOn = negocio.status === 'on'

  const pro = usePhonePro()
  // PRO-15 (F59/F60): a Gratis inmobiliaria's Equipo — one place, no INVITAR, requests answered with ACTIVAR NEGOCIO.
  const freeOn = useNegocioFreeSwitch()
  const cedeOn = useCapabilitySwitch('cedePlace')
  const studioIa = useCapabilitySwitch('estudioIA')
  const studioVideo = useCapabilitySwitch('estudioAutoVideo')
  const studioOn = studioIa === true && studioVideo === true
  const solo = freeOn === true && team?.places.plan === 'gratis'
  useSetPageMeta({ title: PAGE_TITLE, subtitle: team ? (solo ? gratisTeamSubtitle(team.members.length, team.requests.length) : teamSubtitle(team)) : undefined })

  const load = useCallback(async () => {
    const out = await readTeam(inmId)
    setNow(Date.now())
    if (out.ok) {
      keys.clear()
      setTeam(out.team)
      setLoadError(null)
      setLinks(keptInviteLinks(uid, out.team.invitations.map((i) => i.inviteId), Date.now()))
    } else setLoadError(out.message)
  }, [inmId, uid, keys])

  // Each person's listings and districts (Propiedades' own reads). Refused —
  // the company listings switch off — leaves the two columns as «—».
  const loadListings = useCallback(async () => {
    const listed = await listCompanyListings(inmId)
    // A cut list would undercount: then the numbers are unknown, not small.
    if (!listed.ok || listed.truncated) { setListings('none'); return }
    try {
      const rows = await loadRows(listed.listings, false)
      setListings(listingsByPerson(rows))
    } catch {
      setListings('none')
    }
  }, [inmId])

  useEffect(() => { void load() }, [load])
  useEffect(() => { void loadListings() }, [loadListings])

  async function answer(r: TeamRequest, a: Answer) {
    const what = `decide:${r.uid}:${a}`
    setBusy(what)
    setRowError(null)
    const out = await decide(inmId, r.uid, a, keys.get(what))
    setBusy(null)
    if (out.ok || !out.thrown) keys.done(what)
    if (!out.ok) {
      setRowError({ id: r.uid, text: out.message })
      if (!out.thrown) void load()
      return
    }
    const name = firstName(r.name)
    toast.show({ kind: 'done', message: a === 'yes' ? `${name} ya es parte de tu equipo` : a === 'no' ? 'Solicitud rechazada' : 'Quedó para después' })
    void load()
    if (a === 'yes') void loadListings()
  }

  /** F60: «Cederle mi lugar» — her place goes to the asesor who asked. */
  async function cede(r: TeamRequest) {
    const what = `cede:${r.uid}`
    setBusy(what)
    setRowError(null)
    const out = await cedePlaceTo(inmId, r.uid, keys.get(what))
    setBusy(null)
    if (out.ok || !out.thrown) keys.done(what)
    if (!out.ok) {
      setRowError({ id: r.uid, text: out.message })
      if (!out.thrown) void load()
      return
    }
    toast.show({ kind: 'done', message: `${firstName(r.name)} ya es parte de tu equipo` })
    void load()
    void loadListings()
  }

  async function makeDefault(m: TeamMember) {
    const what = `default:${m.uid}`
    setBusy(what)
    const out = await setDefault(inmId, m.uid, keys.get(what))
    setBusy(null)
    if (out.ok || !out.thrown) keys.done(what)
    if (out.ok) toast.show({ kind: 'done', message: `${firstName(m.name)} atiende por defecto` })
    else toast.show({ kind: 'error', message: out.message })
    void load()
  }

  async function copyKept(i: TeamInvitation) {
    const link = links.get(i.inviteId)
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      toast.show({ kind: 'done', message: 'Enlace copiado' })
    } catch {
      toast.show({ kind: 'error', message: 'No pudimos copiar el enlace.' })
    }
  }

  /** A pending invitation's ⋯ (A-I113): «Copiar enlace» only where the link is kept on this browser. */
  function inviteEntries(i: TeamInvitation): MenuEntry[] {
    return [
      ...(links.get(i.inviteId) ? [{
        id: 'copy', label: 'Copiar enlace', description: 'Para mandárselo tú por WhatsApp', wrapDescription: true, icon: <Copy className={ic} />,
        onSelect: () => void copyKept(i),
      }] : []),
      {
        id: 'cancel', label: 'Cancelar invitación', description: 'Libera el lugar al instante', wrapDescription: true, icon: <X className={ic} />, tone: 'danger' as const,
        onSelect: () => { setRowError(null); setDialog({ kind: 'cancel', invitation: i }) },
      },
    ]
  }

  /** «También atiende compradores» (A-I114): an administrador's own switch, saved at once. */
  async function setAttends(m: TeamMember, next: boolean) {
    const what = `attends:${m.uid}:${next}`
    setBusy(what)
    const out = await changeRole(inmId, { uid: m.uid, role: 'admin', attends: next }, keys.get(what))
    setBusy(null)
    if (out.ok || !out.thrown) keys.done(what)
    if (out.ok) toast.show({ kind: 'done', message: attendsToast(m.name, next) })
    else toast.show({ kind: 'error', message: out.message })
    void load()
  }

  if (!team) {
    return (
      <div className={PAGE}>
        {loadError ? (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-base text-ink">{loadError}</p>
            <Button variant="outline" onClick={() => void load()}>Reintentar</Button>
          </div>
        ) : <PageSkeleton rows={3} />}
      </div>
    )
  }

  const inmName = team.name || 'tu inmobiliaria'
  const canInviteSomeone = team.canInvite || team.canInviteNonAttendingAdmin
  const noPlaceReason = team.places.plan === 'negocio'
    ? 'No quedan lugares libres en tu plan. Cancela una invitación o quita a alguien para liberar uno.'
    : team.places.plan === 'paused'
      ? `${team.name || 'Tu inmobiliaria'} no puede sumar personas por ahora.`
      : `Para sumar asesores, ${team.name || 'tu inmobiliaria'} necesita Negocio.`
  const columns = ['Persona', 'Rol', 'Propiedades', 'Distritos', 'Desde', <span key="a" className="sr-only">Acciones</span>]

  return (
    <div className={PAGE}>
      <div className="mb-4 empty:hidden"><EquipoPills active="members" /></div>
      {pro ? (
        <>
          {!solo && (
            <PhoneProActions>
              <Button variant="main" size="sm" onClick={() => setDialog({ kind: 'invite' })} disabled={!canInviteSomeone}>
                <UserPlus aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} /> Invitar
              </Button>
            </PhoneProActions>
          )}
          {!solo && team.places.plan !== 'negocio' && team.requests.length === 0 && <p className="text-base text-ink">{noPlaceReason}</p>}
        </>
      ) : solo ? null : (
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="min-w-0 flex-1 text-base text-ink" data-testid="team-places">
          {team.places.plan === 'negocio' ? placesLine(team.places) : team.requests.length === 0 ? noPlaceReason : null}
        </p>
        <div className="shrink-0">
          <Button variant="main" onClick={() => setDialog({ kind: 'invite' })} disabled={!canInviteSomeone}>
            <UserPlus aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} /> Invitar
          </Button>
        </div>
      </div>
      )}

      {team.requests.length > 0 && (
        <section aria-label="Piden unirse" className="mt-5 flex flex-col gap-3">
          {team.requests.map((r) => solo ? (
            <GratisRequestCard
              key={r.uid}
              r={r}
              team={team}
              now={now}
              busy={busy}
              error={rowError?.id === r.uid ? rowError.text : null}
              cedeOn={cedeOn}
              onCede={() => void cede(r)}
              onNo={() => void answer(r, 'no')}
            />
          ) : (
            <RequestCard
              key={r.uid}
              r={r}
              team={team}
              now={now}
              busy={busy}
              error={rowError?.id === r.uid ? rowError.text : null}
              onAnswer={(a) => void answer(r, a)}
              pro={pro}
            />
          ))}
        </section>
      )}

      {pro ? (
        <ul aria-label="Equipo" className="mt-5 divide-y divide-separator rounded-[20px] border border-border bg-white px-4 shadow-light">
          {team.members.map((m) => {
            const mine = m.uid === team.me.uid
            const l = listings instanceof Map ? listings.get(m.uid) ?? { count: 0, districts: [] } : null
            const line = [roleBadge(m), l ? (l.count === 1 ? '1 propiedad' : `${l.count} propiedades`) : null].filter(Boolean).join(' · ')
            const marks = [m.defaultAssignee ? 'Atiende por defecto' : null].filter(Boolean).join(' · ')
            return (
              <li key={m.uid} className="flex items-center gap-3 py-3.5">
                <Avatar name={m.name} photoUrl={m.photoKey ? thumbnail(m.photoKey) : undefined} size={56} />
                <button type="button" onClick={() => setDialog(memberOpens(team, m))} className={`min-w-0 flex-1 rounded text-left ${FOCUS_RING}`}>
                  <span className="block break-words font-sans text-[18px] font-medium leading-tight text-ink">{m.name}{mine ? ' (tú)' : ''}</span>
                  <span className="mt-0.5 block text-[15px] leading-snug text-ink-secondary">{line}</span>
                  {marks && <span className="block text-[14px] text-ink-secondary">{marks}</span>}
                </button>
                <MemberMenu
                  team={team}
                  m={m}
                  propiedadesOn={propiedadesOn}
                  busy={busy !== null}
                  pro={pro}
                  onSus={() => navigate(`/app/listings?asesor=${encodeURIComponent(m.uid)}`)}
                  onRole={() => setDialog({ kind: 'role', member: m, promote: m.role === 'asesor' })}
                  onDefault={() => void makeDefault(m)}
                  onAttends={(next) => void setAttends(m, next)}
                  onRemove={() => setDialog({ kind: 'remove', member: m })}
                />
              </li>
            )
          })}
          {team.invitations.map((i) => {
            const line = inviteSentLine(i.expiresAt, now)
            return (
              <li key={i.inviteId} className="flex items-center gap-3 py-3.5">
                <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-surface-muted">
                  <Link2 className="h-[22px] w-[22px] text-ink-secondary" strokeWidth={2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-sans text-[18px] font-medium leading-tight text-ink">{i.maskedPhone}</span>
                  <span className="mt-0.5 block text-[15px] leading-snug text-ink-secondary">{line}</span>
                  {rowError?.id === i.inviteId && <span role="alert" className="mt-1 block text-[15px] text-error-strong">{rowError.text}</span>}
                </span>
                <Menu
                  label={`Opciones de la invitación a ${i.maskedPhone}`}
                  align="right"
                  panelClassName="w-[330px] max-w-[calc(100vw-32px)]"
                  entries={inviteEntries(i)}
                  renderTrigger={({ ref, open: _o, ...t }) => (
                    <button ref={ref} type="button" aria-label={`Opciones de la invitación a ${i.maskedPhone}`} {...t} className={MENU_BUTTON}>
                      <Ellipsis aria-hidden="true" className="h-5 w-5" />
                    </button>
                  )}
                />
              </li>
            )
          })}
        </ul>
      ) : (
      <div className="mt-5">
        {/* Below lg the table keeps Persona (role and count under the name)
            and ⋯, so it fits without sideways scroll — and with nothing to
            scroll, the card need not clip the row menus. */}
        <DataTable
          label="Equipo"
          columns={columns}
          className="!overflow-visible [&_table]:!min-w-0 lg:[&_table]:!min-w-[640px] max-lg:[&_th:nth-child(2)]:hidden max-lg:[&_th:nth-child(4)]:hidden max-lg:[&_th:nth-child(5)]:hidden max-lg:[&_[data-wide]]:hidden max-lg:[&_th:nth-child(3)]:hidden max-lg:[&_[data-mid]]:hidden"
        >
          {team.members.map((m) => {
            const mine = m.uid === team.me.uid
            const l = listings instanceof Map ? listings.get(m.uid) ?? { count: 0, districts: [] } : null
            const marks = [m.titular ? 'Titular' : null, m.defaultAssignee ? 'Atiende por defecto' : null].filter(Boolean).join(' · ')
            return (
              <DataRow key={m.uid} label={`${m.name}, ${roleBadge(m)}`} onOpen={() => setDialog(memberOpens(team, m))}>
                <td>
                  <span className="flex items-center gap-3 py-2 lg:min-w-[200px]">
                    <Avatar name={m.name} photoUrl={m.photoKey ? thumbnail(m.photoKey) : undefined} size={38} />
                    <span className="min-w-0">
                      <span className="block break-words font-sans font-medium text-ink">{m.name}{mine ? ' (tú)' : ''}</span>
                      {marks && <span className="block text-sm text-ink-secondary">{marks}</span>}
                      <span className="mt-1 block lg:hidden"><RoleBadge m={m} /></span>
                      {l && <span className="mt-1 block text-sm text-ink-secondary lg:hidden">{l.count === 1 ? '1 propiedad' : `${l.count} propiedades`}</span>}
                    </span>
                  </span>
                </td>
                <td data-wide="" className="whitespace-nowrap"><RoleBadge m={m} /></td>
                <td data-mid="" className="font-medium tabular-nums">{l ? l.count : <Unknown loading={listings === null} />}</td>
                <td data-wide="" className="min-w-[120px]">{l ? (l.districts.length ? districtsLine(l.districts) : '—') : <Unknown loading={listings === null} />}</td>
                <td data-wide="" className="tabular-nums">{m.since != null ? new Date(m.since).getFullYear() : '—'}</td>
                <td className="w-12">
                  <MemberMenu
                    team={team}
                    m={m}
                    propiedadesOn={propiedadesOn}
                    busy={busy !== null}
                    pro={pro}
                    onSus={() => navigate(`/app/listings?asesor=${encodeURIComponent(m.uid)}`)}
                    onRole={() => setDialog({ kind: 'role', member: m, promote: m.role === 'asesor' })}
                    onDefault={() => void makeDefault(m)}
                  onAttends={(next) => void setAttends(m, next)}
                    onRemove={() => setDialog({ kind: 'remove', member: m })}
                  />
                </td>
              </DataRow>
            )
          })}
          {team.invitations.map((i) => {
            const line = [inviteSentLine(i.expiresAt, now), roleBadge(i)].join(' · ')
            return (
              <tr key={i.inviteId} className="h-16 border-b border-border last:border-b-0 [&>td]:px-3 [&>td]:align-middle">
                <td>
                  <span className="flex items-center gap-3 py-2 lg:min-w-[200px]">
                    <span aria-hidden="true" className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-surface-muted">
                      <Link2 className="h-[18px] w-[18px] text-ink-secondary" strokeWidth={2} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-sans font-medium text-ink">{i.maskedPhone}</span>
                      <span className="mt-1 block lg:hidden"><TagBadge>Pendiente</TagBadge></span>
                      <span className="mt-1 block text-sm text-ink-secondary lg:hidden">{line}</span>
                    </span>
                  </span>
                </td>
                <td data-wide="" className="whitespace-nowrap"><TagBadge>Pendiente</TagBadge></td>
                <td data-mid="" className="lg:hidden" />
                <td data-wide="" colSpan={3} className="text-sm text-ink-secondary">
                  {line}
                  {rowError?.id === i.inviteId && <span role="alert" className="mt-1 block text-error-strong">{rowError.text}</span>}
                </td>
                <td className="w-12">
                  <span className="flex items-center justify-end gap-1">
                    <Menu
                      label={`Opciones de la invitación a ${i.maskedPhone}`}
                      align="right"
                      panelClassName="w-[330px] max-w-[calc(100vw-32px)]"
                      entries={inviteEntries(i)}
                      renderTrigger={({ ref, open: _o, ...t }) => (
                        <button ref={ref} type="button" aria-label={`Opciones de la invitación a ${i.maskedPhone}`} {...t} className={MENU_BUTTON}>
                          <Ellipsis aria-hidden="true" className="h-5 w-5" />
                        </button>
                      )}
                    />
                  </span>
                </td>
              </tr>
            )
          })}
          {team.members.length === 0 && <TableLoadingRows columns={columns.length} rows={1} />}
        </DataTable>
      </div>
      )}

      {solo && (team.requests.length > 0 ? <ClosesLine requests={team.requests} /> : <GratisPlanCard inmName={inmName} />)}

      {/* w-ea-equipo: who may spend the company's Estudio IA credits, while the studio's video is on and there is someone to decide about. */}
      {studioOn && team.members.some((m) => m.role !== 'admin') && (
        <div className="mt-5"><StudioTeamCredits inmId={inmId} myUid={uid} /></div>
      )}

      {dialog?.kind === 'invite' && (
        <InviteDialog
          team={team}
          inmId={inmId}
          inmName={inmName}
          onMade={(made) => keepInviteLink(uid, made.inviteId, made.link, made.expiresAt)}
          onClose={() => { setDialog(null); void load() }}
        />
      )}
      {dialog?.kind === 'role' && (
        <RoleDialog
          team={team}
          inmId={inmId}
          member={dialog.member}
          promote={dialog.promote}
          onClose={(changed) => {
            setDialog(null)
            if (changed) toast.show({ kind: 'done', message: `Rol de ${firstName(dialog.member.name)} cambiado` })
            // Any close re-reads the team: a refusal or a lost answer may mean it changed meanwhile.
            void load()
          }}
        />
      )}
      {dialog?.kind === 'remove' && (
        <RemoveDialog
          team={team}
          inmId={inmId}
          inmName={inmName}
          member={dialog.member}
          listings={listings instanceof Map ? listings.get(dialog.member.uid)?.count ?? 0 : null}
          onClose={(removed) => {
            setDialog(null)
            if (removed) toast.show({ kind: 'done', message: `${firstName(dialog.member.name)} ya no está en tu equipo` })
            // Any close re-reads: after a refusal or a lost answer the team may have changed.
            void load()
            void loadListings()
          }}
        />
      )}
      {dialog?.kind === 'cancel' && (
        <CancelInviteDialog
          inmId={inmId}
          invitation={dialog.invitation}
          onClose={(cancelled) => {
            setDialog(null)
            if (cancelled) {
              forgetInviteLink(uid, dialog.invitation.inviteId)
              toast.show({ kind: 'done', message: 'Invitación cancelada' })
            }
            void load()
          }}
        />
      )}
    </div>
  )
}

/** Clicking a person's row: her role, when the admin may change it; else nothing. */
function memberOpens(team: Team, m: TeamMember): Dialog {
  return mayChange(team, m) ? { kind: 'role', member: m, promote: false } : null
}

/** ADR-086 #9: nobody changes the titular or herself here; only the titular changes another admin. */
const mayChange = (team: Team, m: TeamMember) =>
  !m.titular && m.uid !== team.me.uid && (m.role !== 'admin' || team.me.titular)

const MENU_BUTTON = `flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface-muted ${FOCUS_RING}`

function Unknown({ loading }: { loading: boolean }) {
  return loading
    ? <span aria-label="Cargando" className="block h-3 w-8 rounded-md bg-surface-strong" />
    : <span className="text-ink-tertiary">—</span>
}

function TagBadge({ children, tone = 'neutral' }: { children: string; tone?: 'neutral' | 'green' }) {
  return (
    <Badge className={`whitespace-nowrap px-3 py-1 font-sans text-[13px] font-medium uppercase tracking-[0.6px] ${tone === 'green' ? '!bg-green-soft !text-green-d' : '!text-ink'}`}>
      {children}
    </Badge>
  )
}

function RoleBadge({ m }: { m: { role: Role; attends: boolean } }) {
  return <TagBadge tone={m.role === 'admin' && m.attends ? 'green' : 'neutral'}>{roleBadge(m)}</TagBadge>
}

function MemberMenu({ team, m, propiedadesOn, busy, pro = false, onSus, onRole, onDefault, onAttends, onRemove }: {
  team: Team; m: TeamMember; propiedadesOn: boolean; busy: boolean; pro?: boolean
  onSus: () => void; onRole: () => void; onDefault: () => void; onAttends: (next: boolean) => void; onRemove: () => void
}) {
  const change = mayChange(team, m)
  const entries: MenuEntry[] = []
  if (propiedadesOn && m.attends) entries.push({ id: 'props', label: 'Sus propiedades', icon: <House className={ic} />, onSelect: onSus })
  const second: MenuEntry[] = []
  if (change) {
    second.push({
      id: 'role',
      label: pro ? 'Cambiar rol' : m.role === 'asesor' ? 'Rol: hacer administrador' : 'Rol: cambiar',
      icon: <Shield className={ic} />,
      onSelect: onRole,
    })
  }
  // A-I114: an administrador's own switch, saved at once; «Atiende por defecto» only while it is on.
  if (change && m.role === 'admin') {
    second.push({
      id: 'attends',
      label: 'También atiende compradores',
      description: 'Recibe los mensajes de WhatsApp de las casas que le asignes.',
      wrapDescription: true,
      icon: <MessageCircle className={ic} />,
      trailing: m.attends ? <Check aria-hidden="true" className="h-[18px] w-[18px] text-secondary" strokeWidth={2.4} /> : undefined,
      onSelect: () => { if (!busy) onAttends(!m.attends) },
    })
  }
  if (m.attends) {
    second.push({
      id: 'default',
      label: 'Atiende por defecto',
      icon: <UserRoundCheck className={ic} />,
      trailing: m.defaultAssignee ? <Check aria-hidden="true" className="h-[18px] w-[18px] text-secondary" strokeWidth={2.4} /> : undefined,
      onSelect: () => { if (!m.defaultAssignee && !busy) onDefault() },
    })
  }
  if (second.length) {
    if (entries.length) entries.push({ kind: 'separator', id: 's1' })
    entries.push(...second)
  }
  if (change) {
    if (entries.length) entries.push({ kind: 'separator', id: 's2' })
    entries.push({ id: 'remove', label: 'Quitar del equipo', icon: <UserMinus className={ic} />, tone: 'danger', onSelect: onRemove })
  }
  if (entries.length === 0) return null
  if (pro) return <MemberSheet m={m} entries={entries} />
  return (
    <Menu
      label={`Opciones de ${m.name}`}
      align="right"
      panelClassName="w-[320px] max-w-[calc(100vw-32px)]"
      entries={entries}
      renderTrigger={({ ref, open: _o, ...t }) => (
        <button ref={ref} type="button" aria-label={`Opciones de ${m.name}`} {...t} className={MENU_BUTTON}>
          <Ellipsis aria-hidden="true" className="h-5 w-5" />
        </button>
      )}
    />
  )
}

/** W-L132 (m-w-team-menu): on a phone a member's ⋯ opens a bottom sheet: who she is, the rows, CANCELAR. */
function MemberSheet({ m, entries }: { m: TeamMember; entries: MenuEntry[] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-label={`Opciones de ${m.name}`} aria-haspopup="dialog" onClick={() => setOpen(true)} className={MENU_BUTTON}>
        <Ellipsis aria-hidden="true" className="h-5 w-5" />
      </button>
      <Modal isOpen={open} onClose={() => setOpen(false)} placement="sheet" grabber hideClose ariaLabel={`Opciones de ${m.name}`}>
        <div className="flex items-center gap-3">
          <Avatar name={m.name} photoUrl={m.photoKey ? thumbnail(m.photoKey) : undefined} size={44} />
          <div className="min-w-0">
            <p className="break-words font-serif text-[18px] font-normal leading-tight text-ink">{m.name}</p>
            <p className="text-[14px] leading-5 text-ink-secondary">{m.role === 'admin' ? 'Administrador' : 'Asesor'}</p>
          </div>
        </div>
        <div className="mt-3">
          {entries.map((e) => {
            if (e.kind === 'separator') return <div key={e.id} role="separator" className="mx-1 my-1 h-px bg-border" />
            if (e.kind === 'heading' || e.kind === 'custom') return null
            return (
              <button
                key={e.id}
                type="button"
                onClick={() => { setOpen(false); e.onSelect() }}
                className={`flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-[12px] px-1 text-left font-sans text-base ${e.tone === 'danger' ? 'text-error-strong' : 'text-ink'} ${FOCUS_RING}`}
              >
                {e.icon && <span aria-hidden="true" className="flex shrink-0 items-center">{e.icon}</span>}
                <span className="min-w-0 flex-1">
                  {e.label}
                  {e.description && <span className="block text-[14px] leading-5 text-ink-secondary">{e.description}</span>}
                </span>
                {e.trailing && <span className="shrink-0">{e.trailing}</span>}
              </button>
            )
          })}
        </div>
        <Button variant="outline" className="mt-3 w-full" onClick={() => setOpen(false)}>Cancelar</Button>
      </Modal>
    </>
  )
}

function RequestCard({ r, team, now, busy, error, onAnswer, pro = false }: {
  r: TeamRequest; team: Team; now: number; busy: string | null; error: string | null; onAnswer: (a: Answer) => void; pro?: boolean
}) {
  const yes = canSayYes(team)
  const places = requestPlaceLines(team, r)
  const meta = [
    r.requestedAt !== null ? ago(r.requestedAt, now) : null,
    r.laterBy ? `${firstName(r.laterBy)} dijo «ahora no»` : null,
    r.expiresAt !== null ? `su pedido vence el ${dayMonth(r.expiresAt)}` : null,
  ].filter(Boolean).join(' · ')
  // m-w-team: «Asesor · hace 1 hora», the answers under it (the first full width, the other two side by side).
  const metaLine = pro ? ['Asesor', r.requestedAt !== null ? ago(r.requestedAt, now) : null, r.laterBy ? `${firstName(r.laterBy)} dijo «ahora no»` : null].filter(Boolean).join(' · ') : meta
  return (
    <div data-request="" className="flex flex-col gap-4 rounded-card bg-green-soft p-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <Avatar name={r.name} photoUrl={r.photoKey ? thumbnail(r.photoKey) : undefined} size={40} />
        <div className="min-w-0">
          <p className="break-words font-sans font-medium text-ink">{r.name} pide unirse</p>
          {metaLine && <p className="text-[15px] text-ink">{metaLine.charAt(0).toUpperCase() + metaLine.slice(1)}</p>}
          {places.map((t) => <p key={t} className="mt-0.5 text-[15px] text-ink-secondary">{t}</p>)}
          {error && <p role="alert" className="mt-1 text-[15px] text-error-strong">{error}</p>}
        </div>
      </div>
      <div className={pro ? 'grid grid-cols-2 gap-2' : 'flex flex-col gap-2 sm:flex-row sm:flex-wrap lg:shrink-0'}>
        {yes && (
          <Button variant="main" size="sm" className={`w-full sm:w-auto ${pro ? 'col-span-2' : ''}`} onClick={() => onAnswer('yes')} isLoading={busy === `decide:${r.uid}:yes`} disabled={busy !== null}>
            Sí, es de mi equipo
          </Button>
        )}
        <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => onAnswer('later')} isLoading={busy === `decide:${r.uid}:later`} disabled={busy !== null}>
          Ahora no
        </Button>
        <Button variant="ghost" size="sm" className="w-full sm:w-auto" onClick={() => onAnswer('no')} isLoading={busy === `decide:${r.uid}:no`} disabled={busy !== null}>
          No es de aquí
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// INVITAR (w-invite)
// ---------------------------------------------------------------------------

type Kind = 'asesor' | 'admin'

function InviteDialog({ team, inmId, inmName, onMade, onClose }: {
  team: Team; inmId: string; inmName: string; onMade: (made: InviteLink) => void; onClose: () => void
}) {
  // m-w-invite: on a phone, a bottom sheet — WhatsApp first, then the link, one plan line.
  const pro = usePhonePro()
  const [phone, setPhone] = useState('')
  const [kind, setKind] = useState<Kind>(team.canInvite ? 'asesor' : 'admin')
  const [attends, setAttends] = useState(false)
  const [sending, setSending] = useState<'wa' | 'copy' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [made, setMade] = useState<InviteLink | null>(null)
  const [copied, setCopied] = useState(false)
  const [lost, setLost] = useState(false)
  const key = useRef<string | null>(null)

  const options: Choice<Kind>[] = [
    { value: 'asesor', title: 'Asesor', description: `Publica a nombre de ${inmName} y atiende sus propiedades` },
    { value: 'admin', title: 'Administrador', description: 'Además maneja el equipo, la página y el plan' },
  ]
  // Attending buyers holds a place of the plan; an admin who does not attend holds none.
  const holdsPlace = kind === 'asesor' || attends
  const blocked = holdsPlace ? !team.canInvite : !team.canInviteNonAttendingAdmin
  const phoneOk = validatePhone(phone) === null
  const warning = lastPlaceWarning(team, holdsPlace)
  const args = { phone, role: kind as Role, attends: kind === 'asesor' ? true : attends }

  async function create(): Promise<InviteLink | null> {
    setError(null)
    key.current ??= newIdempotencyKey()
    const out = await invite(inmId, args, key.current)
    if (out.ok) {
      key.current = null
      onMade(out.invite)
      setMade(out.invite)
      return out.invite
    }
    if (!out.thrown) key.current = null
    // A lost answer may have made the invitation: the number and role stay as sent.
    setLost(out.thrown)
    setError(out.message)
    return null
  }

  // The window opens on the click itself (a browser blocks one opened later),
  // and goes to WhatsApp only once the invitation — and its place — exist.
  async function openWhatsApp() {
    if (!phoneOk || blocked || sending) return
    setSending('wa')
    const w = window.open('', '_blank')
    const got = await create()
    setSending(null)
    if (!got || !got.whatsappUrl) { w?.close(); return }
    if (w) {
      w.opener = null
      w.location.href = got.whatsappUrl
    }
  }

  async function copyNew() {
    if (!phoneOk || blocked || sending) return
    setSending('copy')
    let got: InviteLink | null = null
    try {
      // Safari keeps the click's permission only for a write started now.
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const blob = create().then((g) => {
          got = g
          if (!g) throw new Error('not made')
          return new Blob([g.link], { type: 'text/plain' })
        })
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
      } else {
        got = await create()
        if (got) await navigator.clipboard.writeText(got.link)
      }
      if (got) setCopied(true)
    } catch {
      // Made but not copied: the link shows below, with its own button.
    }
    setSending(null)
  }

  async function copyAgain(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setError('No pudimos copiar el enlace. Selecciónalo y cópialo a mano.')
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={made ? 'Invitación lista' : 'Invitar a tu equipo'} {...(pro ? { placement: 'sheet' as const, grabber: true } : {})}>
      {made ? (
        <div className="flex flex-col gap-4">
          <p className="text-base text-ink">
            Envíala tú desde tu WhatsApp a {made.maskedPhone}.
            {made.expiresAt !== null ? ` Le guardamos su lugar hasta el ${dayMonth(made.expiresAt)}.` : ''}
          </p>
          <p className="break-all rounded-[14px] bg-surface-muted px-4 py-3 font-sans text-[15px] text-ink">{made.link}</p>
          {copied && <p className="text-[15px] text-secondary">Enlace copiado</p>}
          {error && <p role="alert" className="text-[15px] text-error-strong">{error}</p>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <Button variant="outline" className="w-full sm:flex-1" onClick={() => void copyAgain(made.link)}>
              <Copy aria-hidden="true" className="h-[17px] w-[17px]" strokeWidth={2} /> Copiar enlace
            </Button>
            <a
              href={made.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-secondary px-[22px] font-sans text-button font-bold uppercase tracking-[1px] text-white hover:bg-green-d sm:flex-1 ${FOCUS_RING}`}
            >
              Abrir WhatsApp
            </a>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {lost ? (
            <p className="text-base text-ink">{phone} · {roleBadge(args)}</p>
          ) : (
            <>
              <PhoneField label="Celular de la persona" value={phone} onValueChange={setPhone} />
              <ChoiceGroup wide label="Qué puede hacer" options={options} value={kind} onChange={setKind} />
            </>
          )}
          {kind === 'admin' && !lost && (
            <Checkbox label="También atiende compradores" checked={attends} onChange={setAttends} />
          )}
          <p className="text-[15px] leading-[21px] text-ink-secondary">
            {pro && holdsPlace && team.places.plan === 'negocio'
              ? `Tu plan tiene ${team.places.seats} lugares: ${team.places.used} en uso, ${team.places.held} guardado${team.places.held === 1 ? '' : 's'} para ${team.places.held === 1 ? 'una invitación' : 'invitaciones'}, ${team.places.free} libre${team.places.free === 1 ? '' : 's'}. Le guardamos un lugar durante 7 días.`
              : holdsPlace
                ? 'Guardamos un lugar de tu plan para esta persona durante 7 días. Un administrador que no atiende compradores no usa lugar.'
                : 'Un administrador que no atiende compradores no usa lugar.'}
          </p>
          {warning && (
            <div className="flex items-start gap-2.5 rounded-[14px] bg-yellow-soft px-3 py-2.5">
              <TriangleAlert aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ink" strokeWidth={2} />
              <span className="text-[15px] text-ink">{warning}</span>
            </div>
          )}
          {blocked && (
            <p className="text-[15px] text-ink">
              {holdsPlace
                ? 'No quedan lugares libres en tu plan. Cancela una invitación o quita a alguien para liberar uno.'
                : 'Ya hay 2 administradores que no atienden compradores.'}
            </p>
          )}
          {error && <p role="alert" className="text-[15px] text-error-strong">{error}</p>}
          {!pro && <p className="text-[15px] text-ink-secondary">Se abre tu WhatsApp con la invitación lista.</p>}
          <div className={`flex gap-3 ${pro ? 'flex-col' : 'flex-col-reverse sm:flex-row'}`}>
            {pro && (
              <Button variant="main" className="w-full" onClick={() => void openWhatsApp()} isLoading={sending === 'wa'} disabled={!phoneOk || blocked || sending !== null}>
                <MessageCircle aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.2} /> Abrir WhatsApp
              </Button>
            )}
            <Button variant="outline" className="w-full sm:flex-1" onClick={() => void copyNew()} isLoading={sending === 'copy'} disabled={!phoneOk || blocked || sending !== null}>
              <Copy aria-hidden="true" className="h-[17px] w-[17px]" strokeWidth={2} /> Copiar enlace
            </Button>
            {!pro && (
              <Button variant="main" className="w-full sm:flex-1" onClick={() => void openWhatsApp()} isLoading={sending === 'wa'} disabled={!phoneOk || blocked || sending !== null}>
                Abrir WhatsApp
              </Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Rol (w-x-membermenu «Rol: …»)
// ---------------------------------------------------------------------------

function RoleDialog({ team, inmId, member, promote, onClose }: {
  team: Team; inmId: string; member: TeamMember; promote: boolean; onClose: (changed: boolean) => void
}) {
  // Opened from the row: her role as it is (nothing changes on Enter). From «Rol: hacer administrador»: that.
  const [kind, setKind] = useState<Kind>(promote ? 'admin' : member.role)
  const [attends, setAttends] = useState(member.attends)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef<string | null>(null)
  const [lost, setLost] = useState(false)
  const next = { role: kind as Role, attends: kind === 'asesor' ? true : attends }
  const unchanged = next.role === member.role && next.attends === member.attends
  const gainsPlace = next.attends && !member.attends
  const noPlace = gainsPlace && !(team.places.plan === 'negocio' && team.places.free > 0)

  async function save() {
    if (unchanged || saving) return
    setSaving(true)
    setError(null)
    key.current ??= newIdempotencyKey()
    const out = await changeRole(inmId, { uid: member.uid, ...next }, key.current)
    setSaving(false)
    if (out.ok) { onClose(true); return }
    if (!out.thrown) key.current = null
    setLost(out.thrown)
    setError(out.message)
  }

  const lines: string[] = []
  if (next.role === 'admin' && member.role !== 'admin') lines.push(`Podrá manejar el equipo, la página y el plan de ${team.name || 'tu inmobiliaria'}.`)
  if (gainsPlace) lines.push('Usará un lugar del plan.')
  if (!next.attends && member.attends) lines.push('Deja de atender compradores: sus publicaciones pasan a quien atiende por defecto, y su lugar queda libre.')

  return (
    <ConfirmDialog
      open
      tone="main"
      title={`Rol de ${firstName(member.name)}`}
      subtitle={`${member.name} · ${roleBadge(member)}`}
      leading={<Avatar name={member.name} photoUrl={member.photoKey ? thumbnail(member.photoKey) : undefined} size={48} />}
      confirmLabel="Guardar"
      saving={saving}
      error={error ?? (noPlace ? 'No quedan lugares libres en tu plan.' : null)}
      onCancel={() => onClose(false)}
      onConfirm={() => { if (!unchanged && !noPlace) void save() }}
      extra={(
        <div className="flex flex-col gap-3">
          {lost ? (
            <p className="text-base text-ink">{roleBadge(next)}</p>
          ) : <ChoiceGroup
            wide
            label="Qué puede hacer"
            options={[
              { value: 'asesor', title: 'Asesor', description: `Publica a nombre de ${team.name || 'tu inmobiliaria'} y atiende sus propiedades` },
              { value: 'admin', title: 'Administrador', description: 'Además maneja el equipo, la página y el plan' },
            ]}
            value={kind}
            onChange={setKind}
          />}
          {kind === 'admin' && !lost && <Checkbox label="También atiende compradores" checked={attends} onChange={setAttends} />}
          {lines.map((t) => <p key={t} className="text-[15px] text-ink-secondary">{t}</p>)}
        </div>
      )}
    />
  )
}

// ---------------------------------------------------------------------------
// Quitar del equipo (w-agentremove; 03 §2.4 "Removal")
// ---------------------------------------------------------------------------

function RemoveDialog({ team, inmId, inmName, member, listings, onClose }: {
  team: Team; inmId: string; inmName: string; member: TeamMember; listings: number | null; onClose: (removed: boolean) => void
}) {
  const others = team.members.filter((m) => m.attends && m.uid !== member.uid)
  const fallback = fallbackAssignee(team.members, member.uid)
  const [pick, setPick] = useState<string>(fallback?.uid ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef<string | null>(null)
  const [lost, setLost] = useState(false)
  const chosen = others.find((m) => m.uid === pick) ?? null
  const first = firstName(member.name)

  async function remove() {
    if (saving) return
    setSaving(true)
    setError(null)
    key.current ??= newIdempotencyKey()
    const out = await removeMember(inmId, { uid: member.uid, assignTo: chosen ? chosen.uid : null }, key.current)
    setSaving(false)
    if (out.ok) { onClose(true); return }
    if (!out.thrown) key.current = null
    // A lost answer may have applied: the pick stays as sent, so a retry is the same command.
    setLost(out.thrown)
    setError(out.message)
  }

  // Nothing of hers to hand over (counted, not cut): the pick only names the new default.
  const pickQuestion = listings === 0 ? '¿Quién atiende por defecto ahora?' : `¿Quién atiende ahora ${theirListings(listings)}?`
  const facts: Array<[typeof Building2, string]> = [[Building2, removeListingsLine(listings, inmName)]]
  if (member.attends) facts.push([Users, 'Su lugar del plan queda libre.'])
  facts.push([Handshake, 'Los dueños de las propiedades que lo eligieron deciden si siguen con él.'])

  return (
    <ConfirmDialog
      open
      title={`Quitar a ${first} del equipo`}
      subtitle={`${member.name} · ${roleBadge(member)}`}
      leading={<Avatar name={member.name} photoUrl={member.photoKey ? thumbnail(member.photoKey) : undefined} size={48} />}
      confirmLabel="Quitar"
      saving={saving}
      error={error}
      onCancel={() => onClose(false)}
      onConfirm={() => void remove()}
      extra={(
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col gap-3 rounded-[14px] bg-surface-muted p-4">
            {facts.map(([Icon, t]) => (
              <li key={t} className="flex items-start gap-2.5">
                <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
                <span className="text-[15px] text-ink">{t}</span>
              </li>
            ))}
          </ul>
          {listings === 0 && !member.defaultAssignee ? null : others.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="font-sans text-sm font-medium uppercase text-ink">{pickQuestion}</p>
              {lost ? (
                <p className="text-base text-ink">{chosen ? chosen.name : ''}</p>
              ) : (
                <div className="max-h-[34vh] overflow-y-auto p-0.5">
                  <ChoiceGroup
                    wide
                    label={pickQuestion}
                    options={others.map((m) => ({
                      value: m.uid,
                      title: m.uid === team.me.uid ? `${m.name} (tú)` : m.name,
                      description: m.defaultAssignee ? 'Atiende por defecto' : undefined,
                    }))}
                    value={pick}
                    onChange={setPick}
                  />
                </div>
              )}
              {chosen && (
                <p className="text-[15px] text-ink-secondary">
                  Los mensajes nuevos irán a {firstName(chosen.name)}, que confirma sus visitas.
                  {member.defaultAssignee && !chosen.defaultAssignee ? ` ${firstName(chosen.name)} también pasa a atender por defecto.` : ''}
                </p>
              )}
            </div>
          ) : (
            <p className="text-[15px] text-ink">Nadie más del equipo atiende compradores: sus publicaciones quedarán sin asesor hasta que asignes a alguien.</p>
          )}
        </div>
      )}
    />
  )
}

function CancelInviteDialog({ inmId, invitation, onClose }: { inmId: string; invitation: TeamInvitation; onClose: (cancelled: boolean) => void }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef<string | null>(null)
  async function run() {
    if (saving) return
    setSaving(true)
    setError(null)
    key.current ??= newIdempotencyKey()
    const out = await cancelInvite(inmId, invitation.inviteId, key.current)
    setSaving(false)
    if (out.ok) { onClose(true); return }
    if (!out.thrown) key.current = null
    setError(out.message)
  }
  return (
    <ConfirmDialog
      open
      title="Cancelar la invitación"
      body={`El enlace enviado a ${invitation.maskedPhone} deja de funcionar y su lugar queda libre.`}
      confirmLabel="Cancelar invitación"
      cancelLabel="Atrás"
      saving={saving}
      error={error}
      onCancel={() => onClose(false)}
      onConfirm={() => void run()}
    />
  )
}

