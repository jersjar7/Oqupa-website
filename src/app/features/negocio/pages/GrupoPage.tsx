// NEG-37 — a group's numbers (concept w-x-groupnums W-F20), from «Ver números
// del grupo» in Grupos. Its listings' own nightly records added up: the four
// cards of the period, «Las abrieron, por semana» — weeks that split the
// period's days with none left out, so the bars add up to the «Las abrieron»
// card (the plan's gate) — and «Las que más abrieron», its listings by opens
// (listings, never people). «Agregar propiedades» opens Propiedades on
// «Sin grupo», where «Mover a grupo» moves them in (W-F14/W-F16).
//
// Batch 4 (2026-12-17): «Agregar propiedades» carries the group to Propiedades
// (w-props-addto F39); «Renombrar» (w-x-renamegroup F43/F44); a group with no
// listings (F41) and one whose numbers come tomorrow, with its listings (F42).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ChevronDown, ChevronUp, FolderPlus, Moon, Pencil, Plus } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import BackLink from '@/app/components/ui/BackLink'
import BarChart from '@/app/components/ui/BarChart'
import { CHIP, CHIP_IDLE } from '@/app/components/ui/Chip'
import EmptyState, { PageSkeleton } from '@/app/components/ui/EmptyState'
import Menu from '@/app/components/ui/Menu'
import { FOCUS_RING } from '@/app/components/ui/states'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { thumbnail } from '@/lib/imageUrl'
import type { PeriodKey } from '@/app/features/analytics/types'
import { TotalsCards } from '@/app/features/analytics/components/ListingNumbers'
import { fmt } from '@/app/features/analytics/words'
import { readTeam, type TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
import { groupBlock, oneNight, opensByListing, periodWeeks, type ListingRecord } from '../lib/groupNumbers'
import { firstName, propiedades, type TeamNumbers } from '../lib/negocioNumbers'
import { priceLine, typeWord } from '../lib/rowWords'
import GroupEmptyCard from '../components/GroupEmptyCard'
import RenameGroupDialog from '../components/RenameGroupDialog'
import { listGroups, renameGroup, type Group } from '../services/groupsService'
import {
  listCompanyListings, loadRows, newIdempotencyKey, readListingRecords, readTeamNumbers, type Row,
} from '../services/negocioService'

const PAGE = 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'
const TOP = 4

const PERIODS: Array<{ key: PeriodKey; label: string }> = [
  { key: '7', label: '7 días' },
  { key: '30', label: '30 días' },
  { key: '90', label: '90 días' },
]

interface Loaded {
  plan: string | null
  group: Group | null
  /** All her groups: Renombrar compares the new name with the others. */
  groups: Group[]
  members: TeamMember[]
  rows: Row[]
  records: Map<string, ListingRecord>
  missing: number
  /** The server listed only its first listings (listing.list's cap): the sums are not the whole. */
  truncated: boolean
  since: TeamNumbers['countingSince'] | null
}

async function loadGroup(inmId: string, groupId: string): Promise<Loaded | 'error'> {
  const [team, groups, listed] = await Promise.all([readTeam(inmId), listGroups(inmId, newIdempotencyKey()), listCompanyListings(inmId)])
  if (!team.ok) return 'error'
  const none = { groups: [], members: [], rows: [], records: new Map(), missing: 0, truncated: false, since: null }
  if (team.team.places.plan !== 'negocio') return { plan: team.team.places.plan, group: null, ...none }
  if (!groups.ok || !listed.ok) return 'error'
  const group = groups.groups.find((g) => g.id === groupId) ?? null
  if (!group) return { plan: 'negocio', group: null, ...none }
  try {
    const all = await loadRows(listed.listings, false)
    const rows = all.filter((r) => r.groupId === groupId)
    const [raw, team30] = await Promise.all([readListingRecords(rows.map((r) => r.id)), readTeamNumbers(inmId)])
    const night = oneNight(rows.map((r) => raw.get(r.id) ?? null), typeof team30 === 'object' ? team30.today : null)
    return {
      plan: 'negocio',
      group,
      groups: groups.groups,
      members: team.team.members,
      rows,
      records: new Map(night.records.map((r) => [r.id, r])),
      missing: night.missing,
      truncated: listed.truncated,
      // When counting began (the cards say it when there is no period before): the team page's, if readable.
      since: typeof team30 === 'object' ? team30.countingSince : null,
    }
  } catch {
    return 'error'
  }
}

export default function GrupoPage(props: { inmId: string; groupId: string }) {
  return (
    <ToastProvider>
      <Grupo {...props} />
    </ToastProvider>
  )
}

function Grupo({ inmId, groupId }: { inmId: string; groupId: string }) {
  const toast = useToast()
  const [renaming, setRenaming] = useState(false)
  const [renameSaving, setRenameSaving] = useState(false)
  const [renameError, setRenameError] = useState<string | null>(null)
  // One key per name until answered: a retry after a lost answer is the same request.
  const renameKeys = useRef(new Map<string, string>())
  const [data, setData] = useState<Loaded | 'error' | null>(null)
  const [period, setPeriod] = useState<PeriodKey>('30')
  const [all, setAll] = useState(false)
  const load = useCallback(async () => { setData(await loadGroup(inmId, groupId)) }, [inmId, groupId])
  useEffect(() => { void load() }, [load])

  const ready = data && data !== 'error' && data.group ? data : null
  const records = useMemo(() => [...(ready?.records.values() ?? [])], [ready])
  const block = useMemo(() => groupBlock(records, period), [records, period])
  const weeks = useMemo(() => (block ? periodWeeks(records, block.from, block.to) : []), [records, block])
  const byUid = useMemo(() => new Map((ready?.members ?? []).map((m) => [m.uid, m.name])), [ready])
  const rowById = useMemo(() => new Map((ready?.rows ?? []).map((r) => [r.id, r])), [ready])
  const opens = useMemo(() => (ready ? opensByListing(ready.rows.map((r) => r.id), ready.records, period) : []), [ready, period])

  const periodLabel = PERIODS.find((p) => p.key === period)!.label
  useSetPageMeta({
    title: ready?.group?.name ?? 'Grupos',
    subtitle: ready ? (ready.rows.length === 0 ? propiedades(0) : `${propiedades(ready.rows.length)} · últimos ${periodLabel}`) : undefined,
  })

  async function rename(name: string) {
    setRenameSaving(true)
    setRenameError(null)
    let key = renameKeys.current.get(name)
    if (!key) { key = newIdempotencyKey(); renameKeys.current.set(name, key) }
    const out = await renameGroup(inmId, groupId, name, key)
    if (out.ok || !out.thrown) renameKeys.current.delete(name)
    setRenameSaving(false)
    if (!out.ok) { setRenameError(out.message); return }
    setRenaming(false)
    toast.show({ kind: 'done', message: 'Grupo renombrado' })
    void load()
  }

  if (data === null) return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (data === 'error') {
    return (
      <div className={PAGE}>
        <EmptyState icon="offline" tone="muted" title="No pudimos cargar los números del grupo." action={{ label: 'Reintentar', variant: 'outline', onClick: () => { setData(null); void load() } }} className="py-16" />
      </div>
    )
  }
  if (data.plan !== 'negocio') return <Navigate to="/app/listings" replace />
  // A group that is not (or no longer) one of hers: back to Grupos.
  if (!ready) return <Navigate to="/app/grupos" replace />

  const shownRows = all ? opens : opens.slice(0, TOP)
  const hasListings = ready.rows.length > 0
  const addHref = `/app/listings?grupo=none&agregar=${encodeURIComponent(groupId)}`
  const others = data.groups.filter((g) => g.id !== groupId).map((g) => g.name)

  return (
    <div className={`${PAGE} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink to="/app/grupos">Grupos</BackLink>
        <div className="flex flex-wrap items-center gap-2.5">
          {hasListings && (
            <Link to={addHref} className={`${CHIP} ${CHIP_IDLE} ${FOCUS_RING}`}>
              <Plus aria-hidden="true" className="h-[15px] w-[15px]" /> Agregar propiedades
            </Link>
          )}
          <button type="button" onClick={() => { setRenameError(null); setRenaming(true) }} className={`${CHIP} ${CHIP_IDLE} ${FOCUS_RING}`}>
            <Pencil aria-hidden="true" className="h-[15px] w-[15px]" /> Renombrar
          </button>
          {hasListings && <Menu
            label="Periodo"
            align="right"
            panelClassName="w-[200px]"
            entries={PERIODS.map((p) => ({ id: p.key, label: p.label, checked: period === p.key, onSelect: () => setPeriod(p.key) }))}
            renderTrigger={({ ref, open, ...t }) => (
              <button
                ref={ref}
                type="button"
                {...t}
                aria-label={`Periodo: ${periodLabel}`}
                className={`${CHIP} ${CHIP_IDLE} ${open ? 'inset-ring-2 inset-ring-secondary' : ''} ${FOCUS_RING}`}
              >
                {periodLabel}
                {open ? <ChevronUp aria-hidden="true" className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
              </button>
            )}
          />}
        </div>
      </div>

      {!hasListings && (
        <GroupEmptyCard
          icon={<FolderPlus className="h-[34px] w-[34px]" strokeWidth={1.8} />}
          title="Este grupo aún no tiene propiedades"
          line="Agrégalas y aquí verás sus números sumados."
          action={(
            <Link to={addHref} className={`inline-flex h-[52px] items-center justify-center gap-2 rounded-full bg-secondary px-[22px] font-sans text-button font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d ${FOCUS_RING}`}>
              <Plus aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2.4} /> Agregar propiedades
            </Link>
          )}
        />
      )}

      {block && (
        <TotalsCards
          many
          block={block}
          period={period}
          countingSince={data.since?.counts ?? null}
          whatsappSince={data.since?.whatsapp ?? null}
          publishedDay={null}
          isAll={false}
        />
      )}

      {hasListings && !block && (
        <>
          <section className={`${CARD} flex items-start gap-3.5 p-5 sm:p-6`}>
            <Moon aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-secondary" strokeWidth={2} />
            <div className="min-w-0">
              <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Tus números aparecen mañana</h2>
              <p className="mt-1 text-[15px] text-ink-secondary">Los preparamos cada noche, con los días completos hasta ayer.</p>
            </div>
          </section>
          <section className={`${CARD} px-5 pb-3 sm:px-6 lg:max-w-[640px]`} data-testid="group-listings-tomorrow">
            <h2 className="pb-1 pt-5 font-sans text-base font-medium text-ink sm:pt-6">En este grupo</h2>
            <ListingsTable label="En este grupo" rows={ready.rows.map((r) => ({ id: r.id, seen: null }))} rowById={rowById} byUid={byUid} />
          </section>
          <p className="text-sm text-ink-secondary">«—»: todavía sin números; aparecen el día después de sumarla al grupo.</p>
        </>
      )}

      {block && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <section className={`${CARD} p-5 sm:p-6`} data-testid="group-weeks">
            <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Las abrieron, por semana</h2>
            <div className="mt-5">
              <BarChart
                label="Veces que las abrieron, por semana"
                data={weeks.map((w) => ({ label: w.label, value: w.value }))}
                notEnoughData={weeks.length === 0}
                height={170}
                tone="solid"
                fill
                labelled
              />
            </div>
          </section>
          <section className={`${CARD} px-5 pb-3 sm:px-6`} data-testid="group-listings">
            <div className="flex min-h-11 items-center justify-between gap-3 pb-1 pt-5 sm:pt-6">
              <h2 className="font-serif text-[22px] font-normal leading-tight text-ink">Las que más abrieron</h2>
              {!all && opens.length > TOP && (
                <button type="button" onClick={() => setAll(true)} className={`inline-flex min-h-11 cursor-pointer items-center rounded-full px-1 font-sans text-[15px] font-medium text-secondary underline-offset-[3px] hover:underline ${FOCUS_RING}`}>
                  Ver las {fmt(opens.length)}
                </button>
              )}
            </div>
            <ListingsTable label="Las que más abrieron" rows={shownRows} rowById={rowById} byUid={byUid} />
          </section>
        </div>
      )}
      {data.truncated && <p className="text-sm text-ink-secondary">Solo contamos tus primeras propiedades: tienes más de las que esta página puede sumar.</p>}
      {block && shownRows.some((r) => r.seen === null) && (
        <p className="text-sm text-ink-secondary">«—»: todavía sin números; aparecen el día después de publicarla.</p>
      )}
      <RenameGroupDialog
        open={renaming}
        current={ready.group!.name}
        otherNames={others}
        saving={renameSaving}
        error={renameError}
        onCancel={() => setRenaming(false)}
        onSave={(name) => void rename(name)}
      />
    </div>
  )
}

/** A group's listings: photo, price and type; who attends; how many opened it («—» for none yet). */
function ListingsTable({ label, rows: shownRows, rowById, byUid }: {
  label: string
  rows: Array<{ id: string; seen: number | null }>
  rowById: Map<string, Row>
  byUid: Map<string, string>
}) {
  return (
    <table className="w-full table-fixed border-collapse font-sans text-[14.5px] text-ink" aria-label={label}>
      <thead>
        <tr>
          {['Propiedad', 'Asesor', 'La abrieron'].map((c, i) => (
            <th key={c} scope="col" className={`whitespace-nowrap border-b border-border py-2.5 font-sans text-[13px] font-medium uppercase tracking-[0.6px] text-ink-secondary ${i === 0 ? 'text-left' : i === 1 ? 'hidden w-[24%] text-left sm:table-cell' : 'w-[112px] text-right sm:w-[22%]'}`}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {shownRows.map(({ id, seen }) => {
          const r = rowById.get(id)!
          const who = r.asesorUid ? byUid.get(r.asesorUid) : null
          const asesorWord = who ? firstName(who) : r.asesorUid ? 'Fuera del equipo' : 'Sin asesor'
          return (
            <tr key={id} className="border-b border-separator last:border-b-0" data-listing={id}>
              <td className="py-2 pr-3">
                <span className="flex min-w-0 items-center gap-2.5">
                  {r.photoKey
                    ? <img src={thumbnail(r.photoKey)} alt="" className="h-[34px] w-11 shrink-0 rounded-[7px] object-cover" />
                    : <span aria-hidden="true" className="h-[34px] w-11 shrink-0 rounded-[7px] bg-surface-strong" />}
                  {/* The price first, never cut; under it the type (and on a phone, who attends: no Asesor column there). */}
                  <span className="min-w-0">
                    <span className="block whitespace-nowrap">{priceLine(r)}</span>
                    <span className="block truncate text-sm text-ink-secondary">{typeWord(r)}<span className="sm:hidden"> · {asesorWord}</span></span>
                  </span>
                </span>
              </td>
              <td className="hidden truncate py-2 pr-2 sm:table-cell">
                {who ? asesorWord : <span className="text-ink-secondary">{asesorWord}</span>}
              </td>
              <td className="py-2 text-right font-medium tabular-nums" data-num="seen">
                {seen === null ? <span className="text-ink-tertiary">—</span> : fmt(seen)}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
