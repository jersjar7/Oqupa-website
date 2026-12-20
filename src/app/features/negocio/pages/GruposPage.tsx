// NEG-37 — Grupos (concept w-groups W-F18) for an inmobiliaria's admins on
// Negocio, behind `listingGroups`: each group with its listings, three photos
// and its last 30 days — the sum of its listings' own 30 days, the numbers of
// Propiedades' rows, so the groups and «Sin grupo» add up to the Resumen.
// «Nuevo grupo» (w-x-newgroup W-F19) names one and moves the ticked listings
// in, one request. «Ver números del grupo» opens w-x-groupnums.
//
// Batch 4: no group yet is the empty card of w-groups-empty (F40); on a phone
// (m-w-groups L79) a way back to the inmobiliaria's list (m-w-negocio L78).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowRight, Folder, FolderPlus } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { PhoneProActions, usePhonePro } from '@/app/components/shell/phonePro'
import BackLink from '@/app/components/ui/BackLink'
import Button from '@/app/components/ui/Button'
import EmptyState, { PageSkeleton } from '@/app/components/ui/EmptyState'
import { FOCUS_RING } from '@/app/components/ui/states'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { thumbnail } from '@/lib/imageUrl'
import { fmt } from '@/app/features/analytics/words'
import { readTeam, type TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
import GroupEmptyCard from '../components/GroupEmptyCard'
import NewGroupDialog, { type Pickable } from '../components/NewGroupDialog'
import { groupCards, type GroupCard } from '../lib/groupNumbers'
import { propiedades } from '../lib/negocioNumbers'
import { placeLine, priceLine } from '../lib/rowWords'
import { createGroup, listGroups, runBulk, summary, type Group } from '../services/groupsService'
import { listCompanyListings, loadRows, newIdempotencyKey, type Row } from '../services/negocioService'

export const GROUPS_TITLE = 'Grupos'
export const GROUPS_LINE = 'Junta propiedades para verlas y medirlas juntas: un proyecto, una zona, los alquileres.'
/** VAR-60 (m-w-groups): the line as drawn on a phone. */
export const GROUPS_LINE_PHONE = 'Junta propiedades para verlas y medirlas juntas.'
const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'
const FAILED = 'No pudimos completar esto. Vuelve a intentarlo.'
const EMPTY: string[] = []

const movedWords = (n: number, group: string) => (n === 1 ? `Movida a ${group}` : `${fmt(n)} movidas a ${group}`)

export default function GruposPage(props: { inmId: string; inmName: string }) {
  return (
    <ToastProvider>
      <Grupos {...props} />
    </ToastProvider>
  )
}

interface Loaded {
  plan: string | null
  members: TeamMember[]
  groups: Group[]
  rows: Row[]
  /** The server listed only its first listings: the cards are not the whole. */
  truncated: boolean
}

/** Grupos' data: the plan, the groups, every listing with its 30 days. 'error' when any read failed. */
async function loadAll(inmId: string): Promise<Loaded | 'error'> {
  const [team, groups, listed] = await Promise.all([readTeam(inmId), listGroups(inmId, newIdempotencyKey()), listCompanyListings(inmId)])
  if (!team.ok) return 'error'
  // A plan no longer on Negocio: the server refuses groups — the page is not hers now.
  if (team.team.places.plan !== 'negocio') return { plan: team.team.places.plan, members: [], groups: [], rows: [], truncated: false }
  if (!groups.ok || !listed.ok) return 'error'
  try {
    return { plan: 'negocio', members: team.team.members, groups: groups.groups, rows: await loadRows(listed.listings, true), truncated: listed.truncated }
  } catch {
    return 'error'
  }
}

function Grupos({ inmId, inmName }: { inmId: string; inmName: string }) {
  const pro = usePhonePro()
  useSetPageMeta({ title: GROUPS_TITLE, subtitle: pro ? GROUPS_LINE_PHONE : GROUPS_LINE })
  const toast = useToast()
  const [data, setData] = useState<Loaded | 'error' | null>(null)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // One key per request until answered: a retry after a lost answer is the same request.
  const keys = useRef(new Map<string, string>())
  // A group made whose move was not answered: a retry with the same name only moves (never a second group).
  const made = useRef(new Map<string, string>())
  const keyFor = (what: string) => {
    let k = keys.current.get(what)
    if (!k) { k = newIdempotencyKey(); keys.current.set(what, k) }
    return k
  }

  const load = useCallback(async () => { setData(await loadAll(inmId)) }, [inmId])
  useEffect(() => { void load() }, [load])

  const ready = data && data !== 'error' ? data : null
  const cards = useMemo(() => (ready ? groupCards(ready.groups, ready.rows) : []), [ready])
  const byUid = useMemo(() => new Map((ready?.members ?? []).map((m) => [m.uid, m.name])), [ready])
  const pickables: Pickable[] = useMemo(() => (ready?.rows ?? []).map((r) => ({
    id: r.id,
    title: placeLine(r),
    line: priceLine(r),
    searchText: [placeLine(r), r.asesorUid ? byUid.get(r.asesorUid) ?? '' : ''].join(' '),
    photoUrl: r.photoKey ? thumbnail(r.photoKey) : null,
  })), [ready, byUid])

  async function create(name: string, ids: string[]) {
    setSaving(true)
    setError(null)
    const what = `create:${name}`
    let groupId = made.current.get(name)
    if (!groupId) {
      const out = await createGroup(inmId, name, keyFor(what))
      if (!out.ok) {
        if (!out.thrown) keys.current.delete(what)
        setSaving(false)
        setError(out.message)
        return
      }
      keys.current.delete(what)
      groupId = out.groupId
      made.current.set(name, groupId)
    }
    if (ids.length === 0) {
      made.current.delete(name)
      setSaving(false)
      setCreating(false)
      toast.show({ kind: 'done', message: `Grupo ${name} creado` })
      void load()
      return
    }
    const moveKey = `move:${groupId}:${ids.join(',')}`
    const base = keyFor(moveKey)
    const out = await runBulk(inmId, ids, { action: 'setGroup', groupId }, (i) => `${base}-${i}`)
    if (!out.lost) { keys.current.delete(moveKey); made.current.delete(name) }
    setSaving(false)
    const { refusedMessage } = summary(out)
    // A lost answer keeps the window open: «Crear» again retries the same move.
    if (out.lost) { setError(FAILED); void load(); return }
    setCreating(false)
    if (!out.lost && !refusedMessage) toast.show({ kind: 'done', message: movedWords(ids.length, name) })
    // The group exists now: what failed is moving them, from Propiedades' «Mover a grupo».
    else toast.show({ kind: 'error', message: out.lost ? FAILED : refusedMessage! })
    void load()
  }

  if (data === null) return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (data === 'error') {
    return (
      <div className={PAGE}>
        <EmptyState icon="offline" tone="muted" title="No pudimos cargar tus grupos." action={{ label: 'Reintentar', variant: 'outline', onClick: () => { setData(null); void load() } }} className="py-16" />
      </div>
    )
  }
  if (data.plan !== 'negocio') return <Navigate to="/app/listings" replace />

  const startNew = () => { setError(null); setCreating(true) }
  const empty = cards.length === 0
  return (
    <div className={PAGE}>
      {/* VAR-60: with the phone shell, NUEVO GRUPO is in the title row and the header goes back. */}
      {pro && !empty && (
        <PhoneProActions>
          <Button variant="main" size="sm" onClick={startNew}>
            <FolderPlus aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} /> Nuevo grupo
          </Button>
        </PhoneProActions>
      )}
      {!pro && (
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* On a phone there is no side menu: back to her inmobiliaria's list (L79). */}
        <span className="flex min-h-11 items-center md:hidden"><BackLink to="/app/negocio">{inmName}</BackLink></span>
        {!empty && (
          <Button variant="main" size="sm" className="ml-auto" onClick={startNew}>
            <FolderPlus aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} /> Nuevo grupo
          </Button>
        )}
      </div>
      )}
      {empty && (
        <div className="mt-4 md:mt-0">
          <GroupEmptyCard
            icon={<Folder className="h-[34px] w-[34px]" strokeWidth={1.8} />}
            title="Aún no tienes grupos"
            line="Crea uno y elige sus propiedades. Aquí verás cuántas veces se mostraron y cuántas las abrieron, sumadas."
            action={(
              <Button variant="main" onClick={startNew}>
                <FolderPlus aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} /> Nuevo grupo
              </Button>
            )}
          />
        </div>
      )}
      {cards.length > 0 && (
        <ul className="mt-4 grid gap-4 lg:grid-cols-2" aria-label="Grupos" data-testid="groups-list">
          {cards.map((c) => <GroupTile key={c.id} card={c} />)}
        </ul>
      )}
      {data.truncated && <p className="mt-3 text-sm text-ink-secondary">Solo contamos tus primeras propiedades: tienes más de las que esta página puede sumar.</p>}
      <NewGroupDialog
        open={creating}
        listings={pickables}
        initial={EMPTY}
        saving={saving}
        error={error}
        onCancel={() => setCreating(false)}
        onCreate={(name, ids) => void create(name, ids)}
      />
    </div>
  )
}

function GroupTile({ card }: { card: GroupCard }) {
  return (
    <li className={`${CARD} p-4 sm:p-[18px]`} data-group={card.id}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex min-w-0 items-start gap-2.5">
          <Folder aria-hidden="true" className="mt-px h-[22px] w-[22px] shrink-0 text-secondary" />
          <span className="min-w-0 break-words font-serif text-[20px] font-normal leading-tight text-ink">{card.name}</span>
        </h2>
        <span className="shrink-0 pt-1 text-sm text-ink-secondary" data-num="count">{propiedades(card.count)}</span>
      </div>
      {card.photoKeys.length > 0 && (
        <div className="mt-3.5 grid grid-cols-3 gap-1.5" aria-hidden="true">
          {card.photoKeys.map((k) => <img key={k} src={thumbnail(k)} alt="" className="h-[72px] w-full rounded-[12px] object-cover sm:h-[90px]" />)}
        </div>
      )}
      {/* L79: on a phone «Ver números» sits beside the numbers; on a computer under a line (W-F18). */}
      <div className="mt-3.5 flex items-end justify-between gap-3 md:block">
      <dl className="flex gap-4 sm:gap-7">
        <div className="flex flex-col-reverse">
          <dt className="mt-1 whitespace-nowrap text-sm text-ink-secondary">Se mostraron</dt>
          <dd className="font-serif text-[22px] font-normal leading-none text-ink [font-variant-numeric:lining-nums]" data-num="shown">{fmt(card.shown)}</dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className="mt-1 whitespace-nowrap text-sm text-ink-secondary">Las abrieron</dt>
          <dd className="font-serif text-[22px] font-normal leading-none text-ink [font-variant-numeric:lining-nums]" data-num="seen">{fmt(card.seen)}</dd>
        </div>
      </dl>
      <div className="hidden border-t border-separator md:mt-3.5 md:block" />
      <Link
        to={`/app/grupos/${card.id}`}
        aria-label={`Ver números del grupo ${card.name}`}
        className={`-mx-1 -mb-1.5 inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-1 font-sans text-[15px] font-medium text-secondary underline-offset-[3px] hover:underline ${FOCUS_RING}`}
      >
        <span className="md:hidden">Ver números</span><span className="hidden md:inline">Ver números del grupo</span> <ArrowRight aria-hidden="true" className="h-4 w-4" />
      </Link>
      </div>
    </li>
  )
}
