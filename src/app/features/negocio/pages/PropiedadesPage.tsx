// NEG-20 — Propiedades for an inmobiliaria (concept w-props W-F14, the row
// menu w-x-rowmenu W-F15, «Asignar asesor» w-x-assign W-F17). Every listing of
// the inmobiliaria with its last 30 days — Se mostró, La abrieron, WhatsApp —
// the same days the Resumen adds up, so the rows add up to its totals. Tick
// several and «Asignar asesor» from the bar, or one from its ⋯ menu.
//
// An admin sees them all; an asesor sees the ones in her charge (the rules
// open only those numbers to her) and assigns nothing. Never ranked: newest
// first, as the server lists them.
//
// LST-05 (behind `listingGroups`, an admin on Negocio): the Grupo column and
// filter, and from the bar or the ⋯ menu «Mover a grupo» (w-x-movegroup,
// «Nuevo grupo» w-x-newgroup), «Asignar asesor» and «Pausar» — each ONE
// request to the server (listing.bulk), each listing its own change in
// Actividad, the toast's Deshacer undoing the whole batch.
//
// Batch 4 (2026-12-17), as the concept draws it now:
//   F38 w-props-partial  an action that went through for some says how many,
//                        DESHACER undoes those, and only the rest stay ticked,
//                        each with its reason on its row
//   H4  w-props-lapsed   the Negocio plan ended (plan 'paused'): a banner says
//                        why, and nothing can be ticked
//   F39 w-props-addto    «Agregar propiedades» from a group (?agregar=<id>):
//                        a strip names the group, one action moves into it
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronUp, CirclePause, Ellipsis, ExternalLink, FolderInput, Info, Pause, Plus, Undo2, UserRoundCheck, X } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { PhoneProActions, usePhonePro } from '@/app/components/shell/phonePro'
import Avatar from '@/app/components/ui/Avatar'
import Button from '@/app/components/ui/Button'
import Checkbox from '@/app/components/ui/Checkbox'
import ConfirmDialog from '@/app/components/ui/ConfirmDialog'
import { FilterChip } from '@/app/components/ui/Chip'
import { DataRow, DataTable, TableLoadingRows } from '@/app/components/ui/DataTable'
import DestacadoBadge from '@/app/components/ui/DestacadoBadge'
import EmptyState from '@/app/components/ui/EmptyState'
import Menu from '@/app/components/ui/Menu'
import Modal from '@/app/components/ui/Modal'
import { FOCUS_RING } from '@/app/components/ui/states'
import { STATUS_DOT, statusLabel } from '@/app/components/ui/StatusChip'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { thumbnail } from '@/lib/imageUrl'
import { readTeam, type TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
import { fmt } from '@/app/features/analytics/words'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { FIRST_VISIT_SWITCH } from '@/app/features/firstVisit/firstVisit'
import { pausedWhileOffline, reportOfflineFailure } from '@/app/features/firstVisit/offlineNotice'
import AssignDialog, { type Asesor } from '../components/AssignDialog'
import { placeLine, priceLine } from '../lib/rowWords'
import { LOST_NOTE, partialWords, rowNote } from '../lib/bulkWords'
import MoveToGroupDialog from '../components/MoveToGroupDialog'
import NewGroupDialog, { type Pickable } from '../components/NewGroupDialog'
import {
  createGroup, listGroups, runBulk, summary, type BulkAction, type BulkOutcome, type Group, type ItemResult,
} from '../services/groupsService'
import {
  chipStatus, firstName, matchesStatus, statusCounts, type StatusFilter,
} from '../lib/negocioNumbers'
import {
  assignAsesor, handBackListing, listCompanyListings, loadRows, LOAD_FAILED, newIdempotencyKey, type Row,
} from '../services/negocioService'

export const PAGE_TITLE = 'Propiedades'
const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const EMPTY: string[] = []

const FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'available', label: 'Disponibles' },
  { id: 'paused', label: 'Pausados' },
  { id: 'sold', label: 'Vendidos' },
  { id: 'rented', label: 'Alquilados' },
]

export const LAPSED_TITLE = 'Tu plan Oqupa Negocio terminó'
export const LAPSED_LINE = 'Los grupos y las acciones con varias propiedades a la vez están en pausa. Tus grupos se guardan como están y vuelven al renovar. Cada propiedad sigue con sus números.'
const ADD_LINE = 'Marca las propiedades que quieres sumar. Aquí ves las que no están en ningún grupo.'
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/

/** 'all', 'none' (Sin asesor) or a member's uid. */
type AsesorFilter = string

const feminine = (type: string | null) => type !== 'departamento' && type !== 'terreno' && type !== 'local'

export default function PropiedadesPage(props: { inmId: string; inmName: string; role: 'admin' | 'asesor'; groups?: boolean }) {
  return (
    <ToastProvider>
      <Propiedades {...props} />
    </ToastProvider>
  )
}

/** One key per listing and person until answered: a retry after a lost answer is the same command. */
function useKeys() {
  const keys = useRef(new Map<string, string>())
  return useMemo(() => ({
    get: (what: string) => {
      let k = keys.current.get(what)
      if (!k) { k = newIdempotencyKey(); keys.current.set(what, k) }
      return k
    },
    done: (what: string) => { keys.current.delete(what) },
  }), [])
}

/** 'all', 'none' (Sin grupo) or a group id. */
type GroupFilter = string

const pausedWords = (n: number) => (n === 1 ? 'Propiedad pausada' : `${fmt(n)} pausadas`)
const movedWords = (n: number, group: string) => (n === 1 ? `Movida a ${group}` : `${fmt(n)} movidas a ${group}`)

function Propiedades({ inmId, inmName, role, groups: groupsSwitch = false }: { inmId: string; inmName: string; role: 'admin' | 'asesor'; groups?: boolean }) {
  const admin = role === 'admin'
  // VAR-60 (m-w-props): the drawn phone page has no line under the title (its numbers are on Resumen).
  const proMeta = usePhonePro()
  useSetPageMeta({ title: PAGE_TITLE, subtitle: proMeta ? undefined : `${inmName} · últimos 30 días` })
  const toast = useToast()
  const offlineBarOn = useCapabilitySwitch(FIRST_VISIT_SWITCH)
  const keys = useKeys()

  const [rows, setRows] = useState<Row[] | null>(null)
  const [members, setMembers] = useState<TeamMember[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [status, setStatus] = useState<StatusFilter>('all')
  // NEG-17: Equipo's «Sus propiedades» opens the page filtered to one person.
  const [params] = useSearchParams()
  const [asesor, setAsesor] = useState<AsesorFilter>(() => (admin && /^[A-Za-z0-9]{1,128}$/.test(params.get('asesor') ?? '') ? params.get('asesor')! : 'all'))
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [assigning, setAssigning] = useState<string[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [assignError, setAssignError] = useState<string | null>(null)
  // FIX-Q-w-team: «Devolver a <inmobiliaria>» (A-I115 to A-I117) and who takes the house, as the server names her.
  const [attendee, setAttendee] = useState<string | null>(null)
  const [handing, setHanding] = useState<{ id: string; refusal: string | null; error: string | null } | null>(null)
  const [handSaving, setHandSaving] = useState(false)
  // LST-05: groups and the one-request actions, an admin on Negocio only.
  const [plan, setPlan] = useState<string | null>(null)
  const groupsOn = admin && groupsSwitch && plan === 'negocio'
  // H4: an admin whose Negocio ended — why, and no ticking (the server refuses bulk on her plan).
  const lapsed = admin && groupsSwitch && plan === 'paused'
  const canTick = admin && !lapsed
  // VAR-60 (m-w-props): the drawn phone list, behind `phonePro`.
  const pro = usePhonePro()
  const [groupList, setGroupList] = useState<Group[]>([])
  // NEG-37: a group's «Agregar propiedades» opens the page on «Sin grupo» (?grupo=none).
  const [groupFilter, setGroupFilter] = useState<GroupFilter>(() => (/^[A-Za-z0-9_-]{1,128}$/.test(params.get('grupo') ?? '') ? params.get('grupo')! : 'all'))
  const [moving, setMoving] = useState<string[] | null>(null)
  const [creating, setCreating] = useState<string[] | null>(null)
  const [groupError, setGroupError] = useState<string | null>(null)
  const [pausing, setPausing] = useState(false)
  // F38: the listings that stayed ticked after an action, each with its reason.
  const [notes, setNotes] = useState<Map<string, string>>(new Map())
  // F39: «Agregar propiedades» from a group carries the group here.
  const addToId = ID_RE.test(params.get('agregar') ?? '') ? params.get('agregar') : null

  const load = useCallback(async () => {
    setLoadError(null)
    const [listed, team] = await Promise.all([listCompanyListings(inmId), admin ? readTeam(inmId) : Promise.resolve(null)])
    if (!listed.ok) { setLoadError(listed.message); return }
    setAttendee(listed.defaultAttendeeName ?? null)
    if (team && team.ok) {
      setMembers(team.team.members)
      setPlan(team.team.places.plan)
    }
    try {
      const mine = admin ? listed.listings : listed.listings.filter((l) => l.aTuCargo)
      setRows(await loadRows(mine, true))
    } catch {
      setLoadError(LOAD_FAILED)
    }
  }, [inmId, admin])

  useEffect(() => { void load() }, [load])

  const loadGroups = useCallback(async () => {
    const out = await listGroups(inmId, newIdempotencyKey())
    if (out.ok) setGroupList(out.groups)
  }, [inmId])
  useEffect(() => { if (groupsOn) void loadGroups() }, [groupsOn, loadGroups])
  const groupById = useMemo(() => new Map(groupList.map((g) => [g.id, g])), [groupList])
  const addTo = groupsOn && groupFilter === 'none' && addToId ? groupById.get(addToId) ?? null : null

  const byUid = useMemo(() => new Map(members.map((m) => [m.uid, m])), [members])
  const counts = useMemo(() => statusCounts((rows ?? []).map((r) => r.status)), [rows])
  const shown = useMemo(() => (rows ?? []).filter((r) => matchesStatus(r.status, status)
    && (asesor === 'all' || (asesor === 'none' ? r.asesorUid === null : r.asesorUid === asesor))
    && (!groupsOn || groupFilter === 'all' || (groupFilter === 'none' ? !r.groupId : r.groupId === groupFilter))), [rows, status, asesor, groupsOn, groupFilter])
  const asesores: Asesor[] = useMemo(() => members
    .filter((m) => m.attends)
    .map((m) => ({ uid: m.uid, name: m.name, inCharge: (rows ?? []).filter((r) => r.asesorUid === m.uid).length }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' })), [members, rows])

  // «Nuevo grupo»: every listing of the page, found by zone or asesor.
  const pickables: Pickable[] = useMemo(() => (rows ?? []).map((r) => {
    const who = r.asesorUid ? byUid.get(r.asesorUid)?.name ?? '' : ''
    return {
      id: r.id,
      title: placeLine(r),
      line: priceLine(r),
      searchText: [placeLine(r), who].join(' '),
      photoUrl: r.photoKey ? thumbnail(r.photoKey) : null,
    }
  }), [rows, byUid])

  // Ticks follow what is on screen: a filter change drops the ones it hides.
  useEffect(() => {
    setSelected((s) => {
      const ids = new Set(shown.map((r) => r.id))
      const kept = new Set([...s].filter((id) => ids.has(id)))
      return kept.size === s.size ? s : kept
    })
  }, [shown])

  const allTicked = shown.length > 0 && shown.every((r) => selected.has(r.id))
  const someTicked = shown.some((r) => selected.has(r.id))
  const toggle = (id: string, on: boolean) => {
    setSelected((s) => {
      const n = new Set(s)
      if (on) n.add(id)
      else n.delete(id)
      return n
    })
    if (!on) dropNote(id)
  }
  const dropNote = (id: string) => setNotes((m) => {
    if (!m.has(id)) return m
    const n = new Map(m)
    n.delete(id)
    return n
  })
  const clearSelection = () => { setSelected(new Set()); setNotes(new Map()) }

  const openOnOqupa = (id: string) => window.open(`/property/${id}`, '_blank', 'noopener')

  /** One bulk action; the keys stay until answered, so a retry is the same request. */
  async function bulk(what: string, ids: string[], action: BulkAction): Promise<BulkOutcome> {
    const base = keys.get(what)
    const out = await runBulk(inmId, ids, action, (i) => `${base}-${i}`)
    if (!out.lost) keys.done(what)
    return out
  }

  const appliedIds = (out: BulkOutcome) => out.items.filter((r) => r.applied && r.eventId).map((r) => r.eventId!)

  /**
   * F38: after an answered action, only the listings it did not change stay
   * ticked, each with its reason. True when at least one went through (then
   * the caller says how many, with Deshacer for those).
   */
  function settle(out: BulkOutcome, target: string[]): { someApplied: boolean; refused: ItemResult[] } {
    const answered = new Map(out.items.map((r) => [r.id, r]))
    // A part of a long batch went unanswered: those stay ticked, to send again.
    const unanswered = (id: string): ItemResult => ({ id, applied: false, code: 'lost', eventId: null, message: LOST_NOTE })
    const refused = target.map((id) => answered.get(id) ?? (out.lost ? unanswered(id) : undefined)).filter((r): r is ItemResult => !!r && !r.applied)
    const someApplied = out.items.some((r) => r.applied)
    setNotes(new Map(refused.map((r) => [r.id, rowNote(r)])))
    if (someApplied) setSelected(new Set(refused.map((r) => r.id)))
    return { someApplied, refused }
  }

  /** Deshacer of a whole batch: one request with its changes. */
  function undoOffer(eventIds: string[]) {
    if (eventIds.length === 0) return undefined
    return {
      label: 'Deshacer',
      onClick: () => {
        void (async () => {
          const out = await bulk(`undo:${eventIds.join(',')}`, eventIds, { action: 'undo' })
          const { refusedMessage } = summary(out)
          if (out.lost || refusedMessage) toast.show({ kind: 'error', message: out.lost ? 'No pudimos completar esto. Vuelve a intentarlo.' : refusedMessage! })
          void load()
          void loadGroups()
        })()
      },
    }
  }

  async function assignMany(uid: string, target: string[]) {
    const out = await bulk(`assign:${uid}:${target.join(',')}`, target, { action: 'assign', asesorUid: uid })
    setSaving(false)
    const { refusedMessage } = summary(out)
    const name = firstName(byUid.get(uid)?.name ?? '')
    if (out.lost && !out.items.some((r) => r.applied)) {
      setAssignError('No pudimos completar esto. Vuelve a intentarlo.')
    } else {
      const { someApplied, refused } = settle(out, target)
      if (someApplied || target.length === 0) {
        setAssigning(null)
        // Already with her count as done: what the person asked for is true of them.
        const n = (assigning?.length ?? target.length) - refused.length
        toast.show({ kind: 'done', message: partialWords(n === 1 ? `Asignada a ${name}` : `${fmt(n)} asignadas a ${name}`, refused), action: undoOffer(appliedIds(out)) })
      } else {
        setAssignError(refusedMessage)
      }
    }
    void load()
  }

  async function assign(uid: string) {
    if (!assigning) return
    setSaving(true)
    setAssignError(null)
    const target = assigning.filter((id) => rows?.find((r) => r.id === id)?.asesorUid !== uid)
    if (groupsOn) { await assignMany(uid, target); return }
    const refused: string[] = []
    let lost = false
    for (const id of target) {
      const what = `${id}:${uid}`
      const out = await assignAsesor(inmId, id, uid, keys.get(what))
      if (out.ok || !out.thrown) keys.done(what)
      if (!out.ok) {
        if (out.thrown) lost = true
        else refused.push(out.message)
      }
    }
    setSaving(false)
    const name = firstName(byUid.get(uid)?.name ?? '')
    if (refused.length === 0 && !lost) {
      setAssigning(null)
      clearSelection()
      const one = assigning.length === 1
      toast.show({ kind: 'done', message: one ? `Asignada a ${name}` : `${assigning.length} asignadas a ${name}` })
    } else {
      // What the server said, once; a lost answer is retried with the same keys.
      setAssignError(lost ? 'No pudimos completar esto. Vuelve a intentarlo.' : refused[0]!)
    }
    void load()
  }

  async function handBack() {
    if (!handing || handSaving) return
    const id = handing.id
    const what = `handback:${id}`
    setHandSaving(true)
    const out = await handBackListing(inmId, id, keys.get(what))
    setHandSaving(false)
    if (out.ok || !out.thrown) keys.done(what)
    if (out.ok) {
      setHanding(null)
      toast.show({ kind: 'done', message: `Devolviste la casa a ${inmName}` })
      void load()
    } else if (out.thrown) {
      // A lost answer: the question stays, the retry is the same command.
      setHanding({ id, refusal: null, error: out.message })
    } else {
      // The server's own sentence (no titular): the same sheet with the red line and ENTENDIDO.
      setHanding({ id, refusal: out.message, error: null })
    }
  }

  async function move(groupId: string) {
    if (!moving) return
    setSaving(true)
    setGroupError(null)
    const target = moving.filter((id) => rows?.find((r) => r.id === id)?.groupId !== groupId)
    const out = await bulk(`move:${groupId}:${target.join(',')}`, target, { action: 'setGroup', groupId })
    setSaving(false)
    const { refusedMessage } = summary(out)
    if (out.lost && !out.items.some((r) => r.applied)) {
      setGroupError('No pudimos completar esto. Vuelve a intentarlo.')
    } else {
      const { someApplied, refused } = settle(out, target)
      if (someApplied || target.length === 0) {
        const n = moving.length - refused.length
        setMoving(null)
        toast.show({ kind: 'done', message: partialWords(movedWords(n, groupById.get(groupId)?.name ?? 'el grupo'), refused), action: undoOffer(appliedIds(out)) })
      } else {
        setGroupError(refusedMessage)
      }
    }
    void load()
    void loadGroups()
  }

  async function create(name: string, ids: string[]) {
    if (!creating) return
    setSaving(true)
    setGroupError(null)
    const what = `create:${name}`
    const made = await createGroup(inmId, name, keys.get(what))
    if (!made.ok) {
      if (!made.thrown) keys.done(what)
      setSaving(false)
      setGroupError(made.message)
      return
    }
    keys.done(what)
    if (ids.length === 0) {
      setSaving(false)
      setCreating(null)
      toast.show({ kind: 'done', message: `Grupo ${name} creado` })
      void loadGroups()
      return
    }
    const out = await bulk(`move:${made.groupId}:${ids.join(',')}`, ids, { action: 'setGroup', groupId: made.groupId })
    setSaving(false)
    const { refusedMessage } = summary(out)
    void load()
    void loadGroups()
    if (!out.lost && !refusedMessage) {
      setCreating(null)
      clearSelection()
      toast.show({ kind: 'done', message: movedWords(ids.length, name), action: undoOffer(appliedIds(out)) })
    } else {
      // The group exists now: what failed is moving them, from «Mover a grupo».
      setCreating(null)
      toast.show({ kind: 'error', message: out.lost ? 'No pudimos completar esto. Vuelve a intentarlo.' : refusedMessage! })
    }
  }

  /** «Pausar» acts at once on the ticked ones that are available; Deshacer undoes them all. */
  async function pauseTicked() {
    const target = (rows ?? []).filter((r) => selected.has(r.id) && r.status === 'active')
    if (target.length === 0) return
    setPausing(true)
    const expected = Object.fromEntries(target.map((r) => [r.id, { version: r.version ?? 0, status: r.status }]))
    const ids = target.map((r) => r.id)
    const out = await bulk(`pause:${ids.join(',')}`, ids, { action: 'pause', expected })
    setPausing(false)
    const { applied, refusedMessage } = summary(out)
    if (out.lost && !out.items.some((r) => r.applied)) {
      // GAP-01 (w-offline): with no connection, the computer's offline bar says it; they stay ticked.
      if (!(offlineBarOn && reportOfflineFailure(pausedWhileOffline(ids.length)))) {
        toast.show({ kind: 'error', message: 'No pudimos completar esto. Vuelve a intentarlo.' })
      }
    } else {
      const { someApplied, refused } = settle(out, ids)
      // The ticked ones that were not available were left as they are: unticked with the done ones.
      if (someApplied) toast.show({ kind: 'done', message: partialWords(pausedWords(applied), refused), action: undoOffer(appliedIds(out)) })
      else toast.show({ kind: 'error', message: refusedMessage! })
    }
    void load()
  }

  /** F39: the ticked ones into the group «Agregar propiedades» came from, one request. */
  async function addTicked() {
    if (!addTo) return
    const ids = (rows ?? []).filter((r) => selected.has(r.id) && r.groupId !== addTo.id).map((r) => r.id)
    if (ids.length === 0) return
    setPausing(true)
    const out = await bulk(`move:${addTo.id}:${ids.join(',')}`, ids, { action: 'setGroup', groupId: addTo.id })
    setPausing(false)
    const { applied, refusedMessage } = summary(out)
    if (out.lost && !out.items.some((r) => r.applied)) {
      toast.show({ kind: 'error', message: 'No pudimos completar esto. Vuelve a intentarlo.' })
    } else {
      const { someApplied, refused } = settle(out, ids)
      if (someApplied) toast.show({ kind: 'done', message: partialWords(movedWords(applied, addTo.name), refused), action: undoOffer(appliedIds(out)) })
      else toast.show({ kind: 'error', message: refusedMessage! })
    }
    void load()
    void loadGroups()
  }

  if (loadError && !rows) {
    return (
      <div className={PAGE}>
        <EmptyState icon="offline" tone="muted" title={loadError} action={{ label: 'Reintentar', variant: 'outline', onClick: () => void load() }} className="py-16" />
      </div>
    )
  }

  const rowMenu = (r: Row) => (
  <Menu
    label="Opciones de la propiedad"
    align="right"
    entries={[
      { id: 'open', label: 'Abrir en Oqupa', icon: <ExternalLink className="h-[19px] w-[19px]" />, onSelect: () => openOnOqupa(r.id) },
      ...(admin ? [{
        id: 'assign', label: 'Asignar asesor', icon: <UserRoundCheck className="h-[19px] w-[19px]" />,
        onSelect: () => { setAssignError(null); setAssigning([r.id]) },
      }] : []),
      ...(r.aTuCargo ? [{
        id: 'handback', label: `Devolver a ${inmName}`, description: 'Dejas de estar a cargo', wrapDescription: true, icon: <Undo2 className="h-[19px] w-[19px]" />,
        onSelect: () => setHanding({ id: r.id, refusal: null, error: null }),
      }] : []),
      ...(groupsOn ? [{
        id: 'move', label: 'Mover a grupo', icon: <FolderInput className="h-[19px] w-[19px]" />,
        onSelect: () => { setGroupError(null); if (groupList.length === 0) setCreating([r.id]); else setMoving([r.id]) },
      }] : []),
    ]}
    renderTrigger={({ ref, open: _o, ...t }) => (
      <button
        ref={ref}
        type="button"
        aria-label={`Opciones de ${placeLine(r)}`}
        {...t}
        className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface-muted ${FOCUS_RING}`}
      >
        <Ellipsis aria-hidden="true" className="h-5 w-5" />
      </button>
    )}
  />
  )

  const asesorLabel = asesor === 'all' ? null : asesor === 'none' ? 'Sin asesor' : firstName(byUid.get(asesor)?.name ?? 'Asesor')
  const missingNumbers = shown.some((r) => !r.numbers)
  const columns = [
    ...(canTick ? [<Checkbox key="all" label="Elegir todas" hideLabel checked={allTicked ? true : someTicked ? 'mixed' : false} onChange={(on) => { if (on) setSelected(new Set(shown.map((r) => r.id))); else clearSelection() }} />] : []),
    'Propiedad',
    ...(admin ? ['Asesor'] : []),
    ...(groupsOn && !addTo ? ['Grupo'] : []),
    'Estado',
    'Se mostró',
    'La abrieron',
    'WhatsApp',
    <span key="menu" className="sr-only">Acciones</span>,
  ]

  return (
    <div className={PAGE}>
      {lapsed && (
        <section aria-labelledby="props-lapsed-title" className="mb-5 flex items-start gap-3.5 rounded-[20px] bg-surface-muted px-4 py-4 sm:px-5" data-testid="props-lapsed">
          <CirclePause aria-hidden="true" className="mt-0.5 h-[26px] w-[26px] shrink-0 text-ink" strokeWidth={1.75} />
          <div className="min-w-0">
            <h2 id="props-lapsed-title" className="font-sans text-base font-medium text-ink">{LAPSED_TITLE}</h2>
            <p className="mt-0.5 text-[15px] leading-[21px] text-ink">{LAPSED_LINE}</p>
          </div>
        </section>
      )}
      {addTo && (
        <section aria-labelledby="props-addto-title" className="mb-5 flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-[20px] bg-green-soft px-4 py-3.5 sm:flex-nowrap sm:px-5" data-testid="props-addto">
          <FolderInput aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-green-d" strokeWidth={2} />
          <div className="min-w-0 flex-1">
            <h2 id="props-addto-title" className="break-words font-sans text-base font-medium text-green-d">Agregar a {addTo.name}</h2>
            <p className="text-[15px] leading-[21px] text-green-d">{ADD_LINE}</p>
          </div>
          <Link to={`/app/grupos/${addTo.id}`} className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-1 font-sans text-[15px] font-medium text-green-d underline underline-offset-[3px] ${FOCUS_RING}`}>
            Volver al grupo
          </Link>
        </section>
      )}
      {pro && (
        <PhoneProActions>
          <Link to="/app/listings/new" className={`inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-5 font-sans text-[15px] font-bold uppercase tracking-[1px] text-white hover:bg-primary-hover ${FOCUS_RING}`}>
            <Plus aria-hidden="true" className="h-5 w-5" strokeWidth={2.4} /> Publicar
          </Link>
        </PhoneProActions>
      )}
      <div className={pro ? '-mx-4 flex flex-nowrap items-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&>*]:shrink-0' : 'flex flex-wrap items-center gap-2'} data-testid="props-filters">
        {FILTERS.filter((f) => f.id !== 'rented' || counts.rented > 0).map((f) => (
          <FilterChip key={f.id} noCheck={pro} selected={status === f.id} onToggle={() => { setStatus(f.id); clearSelection() }}>
            {f.label} {rows ? fmt(counts[f.id]) : ''}
          </FilterChip>
        ))}
        {admin && (
          <Menu
            label="Asesor"
            panelClassName="w-[260px]"
            entries={[
              { id: 'all', label: 'Todos', checked: asesor === 'all', onSelect: () => { setAsesor('all'); clearSelection() } },
              ...asesores.map((a) => ({ id: a.uid, label: a.name, checked: asesor === a.uid, onSelect: () => { setAsesor(a.uid); clearSelection() } })),
              { id: 'none', label: 'Sin asesor', checked: asesor === 'none', onSelect: () => { setAsesor('none'); clearSelection() } },
            ]}
            renderTrigger={({ ref, open, ...t }) => (
              <button
                ref={ref}
                type="button"
                {...t}
                aria-label={asesorLabel ? `Asesor: ${asesorLabel}` : 'Asesor'}
                className={`inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 font-sans text-[15px] font-medium leading-none ${
                  asesorLabel ? 'bg-secondary text-white' : `bg-white text-ink hover:bg-surface-muted ${open ? 'inset-ring-2 inset-ring-secondary' : 'inset-ring-1 inset-ring-border'}`
                } ${FOCUS_RING}`}
              >
                {asesorLabel ?? 'Asesor'}
                {open ? <ChevronUp aria-hidden="true" className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
              </button>
            )}
          />
        )}
        {groupsOn && (
          <Menu
            label="Grupo"
            panelClassName="w-[280px]"
            entries={[
              { id: 'all', label: 'Todos', checked: groupFilter === 'all', onSelect: () => { setGroupFilter('all'); clearSelection() } },
              ...groupList.map((g) => ({ id: g.id, label: g.name, checked: groupFilter === g.id, onSelect: () => { setGroupFilter(g.id); clearSelection() } })),
              { id: 'none', label: 'Sin grupo', checked: groupFilter === 'none', onSelect: () => { setGroupFilter('none'); clearSelection() } },
            ]}
            renderTrigger={({ ref, open, ...t }) => {
              const label = groupFilter === 'all' ? null : groupFilter === 'none' ? 'Sin grupo' : groupById.get(groupFilter)?.name ?? 'Grupo'
              return (
                <button
                  ref={ref}
                  type="button"
                  {...t}
                  aria-label={label ? `Grupo: ${label}` : 'Grupo'}
                  className={`inline-flex h-10 max-w-[260px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 font-sans text-[15px] font-medium leading-none ${
                    label ? 'bg-secondary text-white' : `bg-white text-ink hover:bg-surface-muted ${open ? 'inset-ring-2 inset-ring-secondary' : 'inset-ring-1 inset-ring-border'}`
                  } ${FOCUS_RING}`}
                >
                  <span className="truncate">{label ?? 'Grupo'}</span>
                  {open ? <ChevronUp aria-hidden="true" className="h-4 w-4 shrink-0" /> : <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />}
                </button>
              )
            }}
          />
        )}
      </div>

      {pro && canTick && selected.size > 0 && (
        <div
          data-testid="props-bulk"
          className="fixed inset-x-3 bottom-[calc(var(--phone-tabbar,62px)+10px)] z-30 flex items-stretch justify-between gap-1 rounded-[28px] bg-ink px-2 py-2.5 text-white shadow-float"
        >
          {addTo ? (
            <button type="button" disabled={pausing} onClick={() => void addTicked()} className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-2xl px-0.5 font-sans text-[14px] font-medium disabled:opacity-60 ${FOCUS_RING}`}>
              <FolderInput aria-hidden="true" className="h-6 w-6" /> Agregar a {addTo.name}
            </button>
          ) : (
            <>
              {groupsOn && (
                <button type="button" onClick={() => { setGroupError(null); if (groupList.length === 0) setCreating([...selected]); else setMoving([...selected]) }} className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-2xl px-0.5 font-sans text-[14px] font-medium ${FOCUS_RING}`}>
                  <FolderInput aria-hidden="true" className="h-6 w-6" /> Mover a grupo
                </button>
              )}
              <button type="button" onClick={() => { setAssignError(null); setAssigning([...selected]) }} className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-2xl px-0.5 font-sans text-[14px] font-medium ${FOCUS_RING}`}>
                <UserRoundCheck aria-hidden="true" className="h-6 w-6" /> Asignar asesor
              </button>
              {groupsOn && (rows ?? []).some((r) => selected.has(r.id) && r.status === 'active') && (
                <button type="button" disabled={pausing} onClick={() => void pauseTicked()} className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-2xl px-0.5 font-sans text-[14px] font-medium disabled:opacity-60 ${FOCUS_RING}`}>
                  <Pause aria-hidden="true" className="h-6 w-6" /> Pausar
                </button>
              )}
            </>
          )}
          <span aria-hidden="true" className="my-1 w-px bg-white/25" />
          <button type="button" aria-label="Quitar la selección" onClick={clearSelection} className={`flex min-h-12 w-12 shrink-0 items-center justify-center rounded-full ${FOCUS_RING}`}>
            <X aria-hidden="true" className="h-6 w-6" />
          </button>
        </div>
      )}
      {!pro && canTick && selected.size > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[16px] bg-ink py-1.5 pl-4 pr-2 text-white" data-testid="props-bulk">
          {/* On a phone: the count and ✕ on the first line, the actions under them, from the left. */}
          <span className="font-sans text-[15px] font-medium">{selected.size === 1 ? '1 seleccionada' : `${fmt(selected.size)} seleccionadas`}</span>
          <span className="order-2 basis-full sm:order-none sm:basis-auto sm:flex-1" />
          <div className="order-3 -ml-3 flex flex-wrap items-center sm:order-none sm:ml-0 sm:contents">
          {addTo ? (
            <button
              type="button"
              disabled={pausing}
              onClick={() => void addTicked()}
              className={`inline-flex h-11 min-w-0 cursor-pointer items-center gap-2 rounded-full px-3 font-sans text-sm font-medium hover:bg-white/10 disabled:cursor-default disabled:opacity-60 ${FOCUS_RING}`}
            >
              <FolderInput aria-hidden="true" className="h-[18px] w-[18px] shrink-0" /> <span className="min-w-0 break-words text-left">Agregar a {addTo.name}</span>
            </button>
          ) : <>
          {groupsOn && (
            <button
              type="button"
              onClick={() => { setGroupError(null); if (groupList.length === 0) setCreating([...selected]); else setMoving([...selected]) }}
              className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-3 font-sans text-sm font-medium hover:bg-white/10 ${FOCUS_RING}`}
            >
              <FolderInput aria-hidden="true" className="h-[18px] w-[18px]" /> Mover a grupo
            </button>
          )}
          <button
            type="button"
            onClick={() => { setAssignError(null); setAssigning([...selected]) }}
            className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-3 font-sans text-sm font-medium hover:bg-white/10 ${FOCUS_RING}`}
          >
            <UserRoundCheck aria-hidden="true" className="h-[18px] w-[18px]" /> Asignar asesor
          </button>
          {groupsOn && (rows ?? []).some((r) => selected.has(r.id) && r.status === 'active') && (
            <button
              type="button"
              disabled={pausing}
              onClick={() => void pauseTicked()}
              className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-3 font-sans text-sm font-medium hover:bg-white/10 disabled:cursor-default disabled:opacity-60 ${FOCUS_RING}`}
            >
              <Pause aria-hidden="true" className="h-[18px] w-[18px]" /> Pausar
            </button>
          )}
          </>}
          </div>
          <button
            type="button"
            aria-label="Quitar la selección"
            onClick={clearSelection}
            className={`order-1 ml-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-white/10 sm:order-none sm:ml-0 ${FOCUS_RING}`}
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
      )}

      <div className="mt-4">
        {rows && rows.length === 0 ? (
          <EmptyState
            icon="house"
            title={admin ? `${inmName} aún no tiene propiedades` : 'Aún no tienes propiedades a tu cargo'}
            line="Se publican desde la app de Oqupa."
            className="rounded-card bg-white py-12 shadow-card"
          />
        ) : pro ? (
          <>
            {canTick && shown.length > 0 && (
              <div className="mb-1 flex min-h-11 items-center justify-between gap-3 font-sans text-[17px] font-medium text-secondary">
                <span>{selected.size === 0 ? '' : selected.size === 1 ? '1 seleccionada' : `${fmt(selected.size)} seleccionadas`}</span>
                <button type="button" onClick={() => { if (allTicked) clearSelection(); else setSelected(new Set(shown.map((r) => r.id))) }} className={`rounded px-1 ${FOCUS_RING}`}>
                  {allTicked ? 'Quitar todas' : 'Seleccionar todas'}
                </button>
              </div>
            )}
            <ul aria-label="Propiedades" className={`divide-y divide-separator border-y border-separator ${selected.size > 0 ? 'mb-28' : ''}`}>
              {!rows ? <li className="py-10 text-center text-[15px] text-ink-secondary">Cargando…</li> : shown.length === 0 ? (
                <li className="py-10 text-center text-[15px] text-ink-secondary">Ninguna propiedad con estos filtros.</li>
              ) : shown.map((r) => {
                const member = r.asesorUid ? byUid.get(r.asesorUid) : undefined
                const st = chipStatus(r.status)
                const word = statusLabel(st, feminine(r.propertyType) ? 'f' : 'm')
                const ticked = selected.has(r.id)
                return (
                  <li key={r.id} data-testid="prop-card" data-row={r.id} className="flex items-center gap-3 py-3">
                    {canTick && <Checkbox label={`Elegir ${placeLine(r)}`} hideLabel checked={ticked} onChange={(on) => toggle(r.id, on)} />}
                    <button type="button" onClick={() => openOnOqupa(r.id)} className={`flex min-w-0 flex-1 items-center gap-3 rounded-[14px] text-left ${FOCUS_RING}`}>
                      {r.photoKey
                        ? <img src={thumbnail(r.photoKey)} alt="" className="h-[88px] w-[88px] shrink-0 rounded-[14px] object-cover" />
                        : <span aria-hidden="true" className="h-[88px] w-[88px] shrink-0 rounded-[14px] bg-surface-strong" />}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-sans text-[20px] font-bold leading-tight text-ink">{priceLine(r)}</span>
                        <span className="block truncate text-[17px] text-ink-secondary">{placeLine(r)}</span>
                        <span className="mt-1 flex items-center gap-1.5 text-[15px] text-ink-secondary">
                          {admin && r.asesorUid && <Avatar name={member?.name ?? 'Asesor'} photoUrl={member?.photoKey ? thumbnail(member.photoKey) : undefined} size={24} />}
                          <span className="flex min-w-0 flex-wrap gap-x-1">
                            {admin ? <>{r.asesorUid ? (member ? firstName(member.name) : 'Fuera del equipo') : 'Sin asesor'} · </> : null}
                            <span className={r.status === 'active' ? 'text-secondary' : ''}>{word}</span>
                          </span>
                        </span>
                        {r.boosted && <DestacadoBadge className="mt-1" />}
                        {ticked && notes.has(r.id) && (
                          <span className="mt-1.5 flex items-start gap-1.5 rounded-[9px] bg-yellow-soft px-2 py-[3px] text-[13px] leading-[18px] text-ink" data-note="">
                            <Info aria-hidden="true" className="mt-px h-[14px] w-[14px] shrink-0" strokeWidth={2} />
                            <span className="min-w-0">{notes.get(r.id)}</span>
                          </span>
                        )}
                      </span>
                    </button>
                    <span className="shrink-0 self-start">{rowMenu(r)}</span>
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          <DataTable label="Propiedades" columns={columns}>
            {!rows ? <TableLoadingRows columns={columns.length} /> : shown.length === 0 ? (
              <tr><td colSpan={columns.length} className="px-3 py-10 text-center text-[15px] text-ink-secondary">Ninguna propiedad con estos filtros.</td></tr>
            ) : shown.map((r) => {
              const member = r.asesorUid ? byUid.get(r.asesorUid) : undefined
              const word = statusLabel(chipStatus(r.status), feminine(r.propertyType) ? 'f' : 'm')
              const ticked = selected.has(r.id)
              return (
                <DataRow key={r.id} label={`${placeLine(r)}, ${priceLine(r)}`} onOpen={() => openOnOqupa(r.id)}>
                  {canTick && (
                    <td className={`w-12 ${ticked ? 'bg-green-soft' : ''}`}>
                      <Checkbox label={`Elegir ${placeLine(r)}`} hideLabel checked={ticked} onChange={(on) => toggle(r.id, on)} />
                    </td>
                  )}
                  <td className={ticked ? 'bg-green-soft' : ''}>
                    <span className="flex min-w-[220px] items-center gap-3 py-2">
                      {r.photoKey
                        ? <img src={thumbnail(r.photoKey)} alt="" className="h-12 w-16 shrink-0 rounded-[9px] object-cover" />
                        : <span aria-hidden="true" className="h-12 w-16 shrink-0 rounded-[9px] bg-surface-strong" />}
                      <span className="min-w-0" data-row={r.id}>
                        <span className="block font-sans font-bold text-ink">{priceLine(r)}</span>
                        <span className="block text-sm text-ink-secondary">{placeLine(r)}</span>
                        {r.boosted && <DestacadoBadge className="mt-1" />}
                        {ticked && notes.has(r.id) && (
                          <span className="mt-1.5 flex w-max max-w-[280px] items-start gap-1.5 rounded-[9px] bg-yellow-soft px-2 py-[3px] text-[13px] leading-[18px] text-ink" data-note="">
                            <Info aria-hidden="true" className="mt-px h-[14px] w-[14px] shrink-0" strokeWidth={2} />
                            <span className="min-w-0">{notes.get(r.id)}</span>
                          </span>
                        )}
                      </span>
                    </span>
                  </td>
                  {admin && (
                    <td className={`whitespace-nowrap ${ticked ? 'bg-green-soft' : ''}`}>
                      {r.asesorUid ? (
                        <span className="inline-flex items-center gap-2">
                          <Avatar name={member?.name ?? 'Asesor'} photoUrl={member?.photoKey ? thumbnail(member.photoKey) : undefined} size={24} />
                          {member ? firstName(member.name) : 'Fuera del equipo'}
                        </span>
                      ) : <span className="text-ink-secondary">Sin asesor</span>}
                    </td>
                  )}
                  {groupsOn && !addTo && (
                    <td className={ticked ? 'bg-green-soft' : ''}>
                      {r.groupId && groupById.get(r.groupId) ? (
                        <span className="inline-flex h-[30px] max-w-[200px] items-center rounded-full bg-white px-3 font-sans text-[13px] font-medium text-ink inset-ring-1 inset-ring-border">
                          <span className="truncate">{groupById.get(r.groupId)!.name}</span>
                        </span>
                      ) : <span className="text-ink-secondary">—</span>}
                    </td>
                  )}
                  <td className={`whitespace-nowrap ${ticked ? 'bg-green-soft' : ''}`}>
                    <span className="inline-flex items-center gap-2 font-sans text-sm font-medium uppercase tracking-[0.6px]">
                      <span aria-hidden="true" className={`size-[9px] rounded-full ${STATUS_DOT[chipStatus(r.status)]}`} />
                      {word}
                    </span>
                  </td>
                  {(['shown', 'seen', 'whatsapp'] as const).map((k) => {
                    const v = r.numbers ? r.numbers.totals[k] : null
                    return (
                      <td key={k} data-num={k} className={`text-right font-medium tabular-nums ${ticked ? 'bg-green-soft' : ''}`}>
                        {v === null ? <span className="text-ink-tertiary">—</span> : fmt(v)}
                      </td>
                    )
                  })}
                  <td className={`w-12 ${ticked ? 'bg-green-soft' : ''}`}>
                    {rowMenu(r)}
                  </td>
                </DataRow>
              )
            })}
          </DataTable>
        )}
        {!pro && rows && rows.length > 0 && (
          <p className="mt-3 text-sm text-ink-secondary">
            Números de los últimos 30 días, hasta ayer.{missingNumbers ? ' «—»: todavía sin números; aparecen el día después de publicarla.' : ''}
          </p>
        )}
      </div>

      <HandBackDialog
        inmName={inmName}
        attendee={attendee}
        state={handing}
        saving={handSaving}
        onConfirm={() => void handBack()}
        onClose={() => setHanding(null)}
      />
      {admin && (
        <AssignDialog
          open={assigning !== null}
          count={assigning?.length ?? 0}
          asesores={asesores}
          current={assigning?.length === 1 ? rows?.find((r) => r.id === assigning[0])?.asesorUid ?? null : undefined}
          saving={saving}
          error={assignError}
          onCancel={() => setAssigning(null)}
          onAssign={(uid) => void assign(uid)}
        />
      )}
      {groupsOn && (
        <>
          <MoveToGroupDialog
            open={moving !== null}
            count={moving?.length ?? 0}
            groups={groupList}
            current={moving?.length === 1 ? rows?.find((r) => r.id === moving[0])?.groupId ?? null : undefined}
            saving={saving}
            error={groupError}
            onCancel={() => setMoving(null)}
            onMove={(gid) => void move(gid)}
            onNewGroup={() => { setGroupError(null); setCreating(moving ?? []); setMoving(null) }}
          />
          <NewGroupDialog
            open={creating !== null}
            listings={pickables}
            initial={creating ?? EMPTY}
            saving={saving}
            error={groupError}
            onCancel={() => setCreating(null)}
            onCreate={(name, ids) => void create(name, ids)}
          />
        </>
      )}
    </div>
  )
}

/** «Devolver a Sol del Norte» (A-I116) and, when the server refuses, the same sheet with the red line and ENTENDIDO only (A-I117). */
function HandBackDialog({ inmName, attendee, state, saving, onConfirm, onClose }: {
  inmName: string; attendee: string | null; state: { refusal: string | null; error: string | null } | null
  saving: boolean; onConfirm: () => void; onClose: () => void
}) {
  const title = `Devolver a ${inmName}`
  const sentence = attendee
    ? `Dejas de estar a cargo. La casa sigue publicada y pasa a ${attendee}, la asesora que atiende por defecto.`
    : 'Dejas de estar a cargo. La casa sigue publicada y pasa a quien atiende por defecto.'
  if (state?.refusal) {
    return (
      <Modal isOpen onClose={onClose} title={title} placement="sheet" grabber>
        <p className="text-base text-ink">{sentence}</p>
        <p role="alert" className="mt-3 rounded-[12px] bg-red-soft px-3 py-2.5 text-[15px] text-error-strong">{state.refusal}</p>
        <Button variant="main" className="mt-4 w-full" onClick={onClose}>Entendido</Button>
      </Modal>
    )
  }
  return (
    <ConfirmDialog
      open={state !== null}
      tone="main"
      title={title}
      body={sentence}
      confirmLabel="Devolver"
      saving={saving}
      error={state?.error ?? null}
      onConfirm={onConfirm}
      onCancel={onClose}
      stacked
    />
  )
}
