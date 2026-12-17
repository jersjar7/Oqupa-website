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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronUp, Ellipsis, ExternalLink, FolderInput, Pause, UserRoundCheck, X } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import Avatar from '@/app/components/ui/Avatar'
import Checkbox from '@/app/components/ui/Checkbox'
import { FilterChip } from '@/app/components/ui/Chip'
import { DataRow, DataTable, TableLoadingRows } from '@/app/components/ui/DataTable'
import DestacadoBadge from '@/app/components/ui/DestacadoBadge'
import EmptyState from '@/app/components/ui/EmptyState'
import Menu from '@/app/components/ui/Menu'
import { FOCUS_RING } from '@/app/components/ui/states'
import { STATUS_DOT, statusLabel } from '@/app/components/ui/StatusChip'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { thumbnail } from '@/lib/imageUrl'
import { getPriceSuffix } from '@/lib/formatters'
import { PROPERTY_TYPE_LABELS, type PropertyType, type RentalDurationType } from '@/types/enums'
import { readTeam, type TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
import { fmt } from '@/app/features/analytics/words'
import AssignDialog, { type Asesor } from '../components/AssignDialog'
import MoveToGroupDialog from '../components/MoveToGroupDialog'
import NewGroupDialog, { type Pickable } from '../components/NewGroupDialog'
import {
  createGroup, listGroups, runBulk, summary, type BulkAction, type BulkOutcome, type Group,
} from '../services/groupsService'
import {
  chipStatus, firstName, matchesStatus, statusCounts, type StatusFilter,
} from '../lib/negocioNumbers'
import {
  assignAsesor, listCompanyListings, loadRows, LOAD_FAILED, newIdempotencyKey, type Row,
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

/** 'all', 'none' (Sin asesor) or a member's uid. */
type AsesorFilter = string

const feminine = (type: string | null) => type !== 'departamento' && type !== 'terreno' && type !== 'local'

function priceLine(r: Row): string {
  if (!r.price) return 'Sin precio'
  const symbol = r.price.currency === 'USD' ? 'US$' : 'S/'
  const suffix = getPriceSuffix(r.operationType ?? '', (r.rentalDurationType ?? undefined) as RentalDurationType | undefined)
  return `${symbol} ${Math.round(r.price.amount).toLocaleString('en-US')}${suffix}`
}

function placeLine(r: Row): string {
  const type = (r.propertyType && PROPERTY_TYPE_LABELS[r.propertyType as PropertyType]) || 'Propiedad'
  const where = [r.urbanizacion, r.district].filter(Boolean).join(', ')
  return where ? `${type} · ${where}` : type
}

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
  useSetPageMeta({ title: PAGE_TITLE, subtitle: `${inmName} · últimos 30 días` })
  const toast = useToast()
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
  // LST-05: groups and the one-request actions, an admin on Negocio only.
  const [plan, setPlan] = useState<string | null>(null)
  const groupsOn = admin && groupsSwitch && plan === 'negocio'
  const [groupList, setGroupList] = useState<Group[]>([])
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all')
  const [moving, setMoving] = useState<string[] | null>(null)
  const [creating, setCreating] = useState<string[] | null>(null)
  const [groupError, setGroupError] = useState<string | null>(null)
  const [pausing, setPausing] = useState(false)

  const load = useCallback(async () => {
    setLoadError(null)
    const [listed, team] = await Promise.all([listCompanyListings(inmId), admin ? readTeam(inmId) : Promise.resolve(null)])
    if (!listed.ok) { setLoadError(listed.message); return }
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
  const toggle = (id: string, on: boolean) => setSelected((s) => {
    const n = new Set(s)
    if (on) n.add(id)
    else n.delete(id)
    return n
  })

  const openOnOqupa = (id: string) => window.open(`/property/${id}`, '_blank', 'noopener')

  /** One bulk action; the keys stay until answered, so a retry is the same request. */
  async function bulk(what: string, ids: string[], action: BulkAction): Promise<BulkOutcome> {
    const base = keys.get(what)
    const out = await runBulk(inmId, ids, action, (i) => `${base}-${i}`)
    if (!out.lost) keys.done(what)
    return out
  }

  const appliedIds = (out: BulkOutcome) => out.items.filter((r) => r.applied && r.eventId).map((r) => r.eventId!)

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
    if (!out.lost && !refusedMessage) {
      setAssigning(null)
      setSelected(new Set())
      const n = assigning?.length ?? target.length
      toast.show({ kind: 'done', message: n === 1 ? `Asignada a ${name}` : `${fmt(n)} asignadas a ${name}`, action: undoOffer(appliedIds(out)) })
    } else {
      setAssignError(out.lost ? 'No pudimos completar esto. Vuelve a intentarlo.' : refusedMessage)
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
      setSelected(new Set())
      const one = assigning.length === 1
      toast.show({ kind: 'done', message: one ? `Asignada a ${name}` : `${assigning.length} asignadas a ${name}` })
    } else {
      // What the server said, once; a lost answer is retried with the same keys.
      setAssignError(lost ? 'No pudimos completar esto. Vuelve a intentarlo.' : refused[0]!)
    }
    void load()
  }

  async function move(groupId: string) {
    if (!moving) return
    setSaving(true)
    setGroupError(null)
    const target = moving.filter((id) => rows?.find((r) => r.id === id)?.groupId !== groupId)
    const out = await bulk(`move:${groupId}:${target.join(',')}`, target, { action: 'setGroup', groupId })
    setSaving(false)
    const { refusedMessage } = summary(out)
    if (!out.lost && !refusedMessage) {
      const n = moving.length
      setMoving(null)
      setSelected(new Set())
      toast.show({ kind: 'done', message: movedWords(n, groupById.get(groupId)?.name ?? 'el grupo'), action: undoOffer(appliedIds(out)) })
    } else {
      setGroupError(out.lost ? 'No pudimos completar esto. Vuelve a intentarlo.' : refusedMessage)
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
      setSelected(new Set())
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
    if (!out.lost && !refusedMessage) {
      setSelected(new Set())
      toast.show({ kind: 'done', message: pausedWords(applied), action: undoOffer(appliedIds(out)) })
    } else {
      toast.show({ kind: 'error', message: out.lost ? 'No pudimos completar esto. Vuelve a intentarlo.' : refusedMessage! })
    }
    void load()
  }

  if (loadError && !rows) {
    return (
      <div className={PAGE}>
        <EmptyState icon="offline" tone="muted" title={loadError} action={{ label: 'Reintentar', variant: 'outline', onClick: () => void load() }} className="py-16" />
      </div>
    )
  }

  const asesorLabel = asesor === 'all' ? null : asesor === 'none' ? 'Sin asesor' : firstName(byUid.get(asesor)?.name ?? 'Asesor')
  const missingNumbers = shown.some((r) => !r.numbers)
  const columns = [
    ...(admin ? [<Checkbox key="all" label="Elegir todas" hideLabel checked={allTicked ? true : someTicked ? 'mixed' : false} onChange={(on) => setSelected(on ? new Set(shown.map((r) => r.id)) : new Set())} />] : []),
    'Propiedad',
    ...(admin ? ['Asesor'] : []),
    ...(groupsOn ? ['Grupo'] : []),
    'Estado',
    'Se mostró',
    'La abrieron',
    'WhatsApp',
    <span key="menu" className="sr-only">Acciones</span>,
  ]

  return (
    <div className={PAGE}>
      <div className="flex flex-wrap items-center gap-2" data-testid="props-filters">
        {FILTERS.filter((f) => f.id !== 'rented' || counts.rented > 0).map((f) => (
          <FilterChip key={f.id} selected={status === f.id} onToggle={() => setStatus(f.id)}>
            {f.label} {rows ? fmt(counts[f.id]) : ''}
          </FilterChip>
        ))}
        {admin && (
          <Menu
            label="Asesor"
            panelClassName="w-[260px]"
            entries={[
              { id: 'all', label: 'Todos', checked: asesor === 'all', onSelect: () => setAsesor('all') },
              ...asesores.map((a) => ({ id: a.uid, label: a.name, checked: asesor === a.uid, onSelect: () => setAsesor(a.uid) })),
              { id: 'none', label: 'Sin asesor', checked: asesor === 'none', onSelect: () => setAsesor('none') },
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
              { id: 'all', label: 'Todos', checked: groupFilter === 'all', onSelect: () => setGroupFilter('all') },
              ...groupList.map((g) => ({ id: g.id, label: g.name, checked: groupFilter === g.id, onSelect: () => setGroupFilter(g.id) })),
              { id: 'none', label: 'Sin grupo', checked: groupFilter === 'none', onSelect: () => setGroupFilter('none') },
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

      {admin && selected.size > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[16px] bg-ink py-1.5 pl-4 pr-2 text-white" data-testid="props-bulk">
          {/* On a phone: the count and ✕ on the first line, the actions under them, from the left. */}
          <span className="font-sans text-[15px] font-medium">{selected.size === 1 ? '1 seleccionada' : `${fmt(selected.size)} seleccionadas`}</span>
          <span className="order-2 basis-full sm:order-none sm:basis-auto sm:flex-1" />
          <div className="order-3 -ml-3 flex flex-wrap items-center sm:order-none sm:ml-0 sm:contents">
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
          </div>
          <button
            type="button"
            aria-label="Quitar la selección"
            onClick={() => setSelected(new Set())}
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
                  {admin && (
                    <td className={`w-12 ${ticked ? 'bg-green-soft' : ''}`}>
                      <Checkbox label={`Elegir ${placeLine(r)}`} hideLabel checked={ticked} onChange={(on) => toggle(r.id, on)} />
                    </td>
                  )}
                  <td className={ticked ? 'bg-green-soft' : ''}>
                    <span className="flex min-w-[220px] items-center gap-3 py-2">
                      {r.photoKey
                        ? <img src={thumbnail(r.photoKey)} alt="" className="h-12 w-16 shrink-0 rounded-[9px] object-cover" />
                        : <span aria-hidden="true" className="h-12 w-16 shrink-0 rounded-[9px] bg-surface-strong" />}
                      <span className="min-w-0">
                        <span className="block font-sans font-bold text-ink">{priceLine(r)}</span>
                        <span className="block text-sm text-ink-secondary">{placeLine(r)}</span>
                        {r.boosted && <DestacadoBadge className="mt-1" />}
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
                  {groupsOn && (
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
                    <Menu
                      label="Opciones de la propiedad"
                      align="right"
                      entries={[
                        { id: 'open', label: 'Abrir en Oqupa', icon: <ExternalLink className="h-[19px] w-[19px]" />, onSelect: () => openOnOqupa(r.id) },
                        ...(admin ? [{
                          id: 'assign', label: 'Asignar asesor', icon: <UserRoundCheck className="h-[19px] w-[19px]" />,
                          onSelect: () => { setAssignError(null); setAssigning([r.id]) },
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
                  </td>
                </DataRow>
              )
            })}
          </DataTable>
        )}
        {rows && rows.length > 0 && (
          <p className="mt-3 text-sm text-ink-secondary">
            Números de los últimos 30 días, hasta ayer.{missingNumbers ? ' «—»: todavía sin números; aparecen el día después de publicarla.' : ''}
          </p>
        )}
      </div>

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
