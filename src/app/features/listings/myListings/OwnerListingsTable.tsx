// PUB-14 — Mis propiedades as a table (concept w-misprops; ⋯ w-x-ownermenu;
// the status popover w-status; at phone width m-w-misprops). Behind the
// `misPropiedadesTable` server switch with the command gateway; off
// (production) the page keeps its cards.
//
// One row per listing: photo, price and place; the status chip that changes
// the status in one click (Disponible, Reservada, Pausada, Vendida or
// Alquilada); the nightly numbers (Se mostró, La abrieron, La guardaron) for
// the chosen period; VER NÚMEROS as the main button and ⋯ with Editar,
// Compartir, Destacar, Ver como la ven and Eliminar. A boosted row reads
// "Destacado · hasta el …" — the end date, never days counting down.
//
// Numbers are only what the server measured (ADR-058): a listing the nightly
// build has not reached shows «—», and 0 stays 0.
//
// PUB-23 — on a house others offer too (LST-02/03): «Lo ofrecen N» and
// «Confirmada hace N días» under the chip, the menu's «Solo tu oferta…» lines,
// choosing Disponible again answers «sigue disponible», and the
// «¿Sigue disponible?» email's SÍ / NO links land here (lib sharedLines.ts).
//
// PUB-21b — the question as a card above the table (E18 w-stillavail), and
// «Lo ofrecen 2 · Miguel y tú», which opens «Quiénes la ofrecen» (E19).
//
// RE-01 — a listing the Oqupa team took down (E15 w-misprops-held, behind
// `webConceptAlign`): «En revisión» with no status she can change, the row
// spanning the numbers' columns with the reason and what to do, CORREGIR in
// place of VER NÚMEROS. Never red.
import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Ellipsis, Eye, EyeOff, Handshake, Pencil, Share2, Star, Trash2, Users } from 'lucide-react'
import Menu, { type MenuEntry } from '@/app/components/ui/Menu'
import StatusChip, { statusDoneMessage, statusLabel } from '@/app/components/ui/StatusChip'
import { DataRow } from '@/app/components/ui/DataTable'
import ConfirmDialog from '@/app/components/ui/ConfirmDialog'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useToast } from '@/app/components/ui/Toast'
import ShareFormatModal from '@/components/ShareFormatModal'
import CloseSurveyModal from '@/app/features/dashboard/components/CloseSurveyModal'
import BoostPurchaseFlow from '@/app/features/boost/components/BoostPurchaseFlow'
import QuitarDialog from '@/app/features/papelera/components/QuitarDialog'
import { PAPELERA_SWITCH } from '@/app/features/papelera/papeleraSwitch'
import { ASESOR_COPY } from '@/app/features/asesores/lib/asesorChoice'
import type { OwnerListing, PeriodKey } from '@/app/features/analytics/types'
import type { AnalyticsState } from '@/app/features/analytics/useOwnerAnalytics'
import { fmt } from '@/app/features/analytics/words'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useConceptAlign } from '@/lib/conceptAlign'
import { HELD_WORDS, heldReasonLine } from './heldListingWords'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useDeleteListing, useSetRealtorHelp } from '@/hooks/useListings'
import { invalidateListingQueries } from '@/lib/listingQueries'
import { isBoostLive } from '@/lib/boostState'
import { imageUrl } from '@/lib/imageUrl'
import { getPriceSuffix } from '@/lib/formatters'
import { agentHelpOffer } from '@/lib/agentHelp'
import { realtorHelpDisableWarning } from '@/lib/realtorHelpWarning'
import { CURRENCY_SYMBOLS, PROPERTY_TYPE_LABELS } from '@/types/enums'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import { useAuthStore } from '@/stores/authStore'
import {
  asksFirst, boostUntilLine, chipStatusOf, genderOf, NUMBERS_STATUSES, statusOptions, stepsFor, type ChipStatus,
} from './ownerTable'
import { newIdempotencyKey, runStatusSteps } from './listingStatusService'
import { confirmedAtOf, confirmedLine, emailLinkOf, offeredByLine, offersOnSide, othersOn, yourLine, ESTADO_PARAM, SIGUE_PARAM, type EmailLink } from './sharedLines'
import { usePhoneMisPropiedades } from './phoneMisPropiedades'
import { useSharedHouses, type HouseSummary } from './useSharedHouses'
import { usePendingCheck } from './usePendingCheck'
import { SharedWhoDialog, StillAvailableCard } from './SharedHouseBits'
import { answerSharedCheck } from './sharedCheckService'
import { ConfirmWithDniButton, WaitingDniChip, WaitingDniLines, WholeHouseReservedLines } from '@/app/features/sharedHouseOwner/OwnerRowParts'
import OwnerDniDialog from '@/app/features/sharedHouseOwner/OwnerDniDialog'
import StillReservedBlock from '@/app/features/sharedHouseOwner/StillReservedBlock'
import { callOwnerHouse, type OwnerHouseAnswer } from '@/app/features/sharedHouseOwner/ownerHouseService'
import { OWNER_HOUSE_KEY, useOwnerHouseStates } from '@/app/features/sharedHouseOwner/useOwnerHouseStates'
import { askAgainLine, deadlineLine, reservedWholeToast, wholeHouseReservedLine } from '@/app/features/sharedHouseOwner/ownerWords'

const ShareWindow = lazy(() => import('@/app/features/share/ShareWindow'))

export type Item = { listing: Listing; property: Property }

/** The three numbers of a row, as the concept names them (ADR-054 words). */
const NUMBER_COLUMNS = [
  { key: 'shown', label: 'Se mostró' },
  { key: 'seen', label: 'La abrieron' },
  { key: 'saved', label: 'La guardaron' },
] as const

const ic = 'h-[19px] w-[19px]'

/** PUB-23: what the page says when an email's link cannot be used here. */
export const LINK_WORDS = {
  bad: 'Este enlace no es válido. Elige el estado de tu propiedad aquí.',
  notYours: 'Este enlace es de otra cuenta. Entra con la cuenta que recibió el correo.',
} as const

/** The account a listing's commands are sent for: its inmobiliaria's, else her own. */
const accountKeyOf = (l: Listing, uid: string) => (l.inmId ? `inm_${l.inmId}` : uid)

/** VER NÚMEROS: the row's main button — green, white, bold, tracked (UI-03). */
const MAIN_BUTTON =
  `inline-flex h-11 items-center justify-center whitespace-nowrap rounded-full bg-secondary px-3.5 font-sans text-[12.5px] font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d ${FOCUS_RING}`

function formatPrice(listing: Listing, property: Property): string {
  const symbol = CURRENCY_SYMBOLS[listing.price.currency as keyof typeof CURRENCY_SYMBOLS] ?? listing.price.currency
  const suffix = getPriceSuffix(property.operationType, property.rentalDurationType)
  return `${symbol} ${listing.price.amount.toLocaleString('en-US')}${suffix ? ` ${suffix}` : ''}`
}

function placeLine(property: Property): string {
  const type = PROPERTY_TYPE_LABELS[property.propertyType] ?? 'Propiedad'
  const where = [property.location.urbanizacion, property.location.distrito].filter(Boolean).join(', ')
  return where ? `${type} · ${where}` : type
}

function photoOf(property: Property): string | null {
  const photos = property.media.photoKeys ?? property.media.propertyPhotoUrls ?? []
  return photos[0] ?? null
}

/** The row's numbers for the period, or null while the nightly build has not reached it. */
function numbersOf(row: OwnerListing | undefined, period: PeriodKey): Record<'shown' | 'seen' | 'saved', number | null> | null {
  const t = row?.totals?.[period]
  if (!t) return null
  return { shown: t.shown, seen: t.seen, saved: typeof t.saved === 'number' ? t.saved : null }
}

interface TableProps {
  items: Item[]
  analytics: AnalyticsState
  period: PeriodKey
  /** PUB-16: the full name of the asesor she works with, when known. */
  asesorNameOf?: (l: Listing) => string | undefined
}

/** The table at computer width, a list of rows on a phone. */
export default function OwnerListingsTable({ items, analytics, period, asesorNameOf }: TableProps) {
  // Below 1024 px the sidebar leaves too little room for six columns: rows
  // stack, and nothing ever scrolls sideways.
  const wide = useMediaQuery('(min-width: 1024px)')
  const phoneCard = usePhoneMisPropiedades()
  const byId = new Map((analytics.status === 'ready' ? analytics.data.listings : []).map((l) => [l.id, l]))
  const loadingNumbers = analytics.status === 'loading'
  const missing = !loadingNumbers && items.some(({ listing }) => !numbersOf(byId.get(listing.id), period) && listing.status !== 'draft')
  const houses = useSharedHouses(items.map((i) => i.listing))
  const emailMenu = useEmailLink(items)
  const ask = useStillAvailable(items, houses)
  // PUB-41: «Esperando tu DNI» and the confirmed owner's whole-house Reservada (off with `sharedHouseOwner`).
  const ownerStates = useOwnerHouseStates(items.map((i) => i.listing), houses)
  const openMenu = ask.menu ?? emailMenu

  const rows = items.map((item) => (
    <OwnerRow
      key={item.listing.id}
      {...item}
      wide={wide}
      phoneCard={phoneCard && !wide}
      numbers={numbersOf(byId.get(item.listing.id), period)}
      loadingNumbers={loadingNumbers}
      asesorName={asesorNameOf?.(item.listing)}
      house={item.listing.houseId ? houses.get(item.listing.houseId) : undefined}
      menuOpenKey={openMenu?.listingId === item.listing.id ? openMenu.n : undefined}
      ownerState={ownerStates.get(item.listing.id)}
    />
  ))

  return (
    <div className="mt-6">
      {ask.card}
      <StillReservedBlock items={items} states={ownerStates} describe={(i) => ({ photo: photoOf(i.property), price: formatPrice(i.listing, i.property) })} />
      {wide ? (
        <div className="w-full rounded-card bg-white shadow-card inset-ring-1 inset-ring-border/70" data-testid="owner-table">
          <table aria-label="Mis propiedades" className="w-full border-collapse font-sans text-[14.5px] text-ink">
            <thead>
              <tr>
                {['Propiedad', 'Estado', ...NUMBER_COLUMNS.map((c) => c.label)].map((c, i) => (
                  <th
                    key={c}
                    scope="col"
                    className={`whitespace-nowrap border-b border-border px-3 py-3 font-sans text-[13px] font-medium uppercase tracking-[0.4px] text-ink-secondary ${i > 1 ? 'text-right' : 'text-left'}`}
                  >
                    {c}
                  </th>
                ))}
                <th scope="col" className="border-b border-border px-3 py-3"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>{rows}</tbody>
          </table>
        </div>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Mis propiedades" data-testid="owner-list">{rows}</ul>
      )}
      <p className="mt-3 text-sm text-ink-secondary">
        Números hasta ayer.{missing ? ' «—»: todavía sin números; aparecen el día después de publicarla.' : ''}
      </p>
    </div>
  )
}

/**
 * PUB-21b (E18) — the «¿Sigue disponible?» card: the offer whose question waits
 * for her. SÍ answers it (as the email's SÍ, without a link); NO opens that
 * row's status menu. Answered here, the card goes at once.
 */
function useStillAvailable(items: Item[], houses: Map<string, HouseSummary>): { card: ReactNode; menu: { listingId: string; n: number } | null } {
  const uid = useAuthStore().user?.id
  const toast = useToast()
  const queryClient = useQueryClient()
  const pending = usePendingCheck(uid, items.map((i) => i.listing))
  const [answered, setAnswered] = useState<Set<string>>(() => new Set())
  const [saving, setSaving] = useState(false)
  const [menu, setMenu] = useState<{ listingId: string; n: number } | null>(null)
  const it = pending && !answered.has(pending) ? items.find((i) => i.listing.id === pending) : undefined
  if (!it || !uid) return { card: null, menu }
  const { listing, property } = it
  const type = PROPERTY_TYPE_LABELS[property.propertyType] ?? 'Propiedad'
  const offers = offersOnSide(listing.houseId ? houses.get(listing.houseId) : undefined, property.operationType)
  const summary = [
    property.location.distrito ? `${type} en ${property.location.distrito}` : type,
    formatPrice(listing, property),
    offers >= 2 ? `Lo\u00a0ofrecen\u00a0${offers}` : null,
  ].filter(Boolean).join(' · ')
  const yes = async () => {
    if (saving) return
    setSaving(true)
    const out = await answerSharedCheck({ listingId: listing.id, uid, accountKey: accountKeyOf(listing, uid) })
    setSaving(false)
    void invalidateListingQueries(queryClient, listing.id)
    if (out.ok) {
      setAnswered((a) => new Set(a).add(listing.id))
      toast.show({ kind: 'done', message: confirmedLine(new Date(), genderOf(property.propertyType))! })
    } else {
      toast.show({ kind: 'error', message: out.message })
    }
  }
  return {
    card: (
      <StillAvailableCard
        photo={photoOf(property)}
        summary={summary}
        saving={saving}
        onYes={() => void yes()}
        onNo={() => setMenu((m) => ({ listingId: listing.id, n: (m?.n ?? 0) + 1 }))}
      />
    ),
    menu,
  }
}

/**
 * PUB-23 — the «¿Sigue disponible?» email's links (sharedLines.ts emailLinkOf),
 * read once when the page opens. SÍ answers «sigue disponible» for the
 * signed-in person, with the link (the server checks it is hers); NO, or a SÍ
 * that cannot be used, opens that row's status menu. Nothing else is ever sent.
 * The address is cleaned afterwards, so a reload does not answer again.
 * Returns which row's menu to open (n changes to open it again).
 */
function useEmailLink(items: Item[]): { listingId: string; n: number } | null {
  const [params, setParams] = useSearchParams()
  const toast = useToast()
  const queryClient = useQueryClient()
  const uid = useAuthStore().user?.id
  const [link] = useState<EmailLink | null>(() => emailLinkOf(params))
  const mine = (id: string | null) => (id ? items.find((i) => i.listing.id === id) : undefined)
  const [open, setOpen] = useState<{ listingId: string; n: number } | null>(null)
  const done = useRef(false)

  useEffect(() => {
    // Wait for the account and for the rows: the link is answered once, when both are here.
    if (done.current || !link || !uid || items.length === 0) return
    done.current = true
    const clean = () => setParams((p) => {
      const next = new URLSearchParams(p)
      next.delete(SIGUE_PARAM)
      next.delete(ESTADO_PARAM)
      return next
    }, { replace: true })
    const it = mine(link.listingId)
    if (link.listingId && !it) {
      toast.show({ kind: 'error', message: LINK_WORDS.notYours })
      clean()
      return
    }
    if (link.kind === 'bad') {
      toast.show({ kind: 'error', message: LINK_WORDS.bad })
      if (it) setOpen({ listingId: it.listing.id, n: 0 })
      clean()
      return
    }
    if (link.kind === 'no' || !it) {
      if (it) setOpen({ listingId: it.listing.id, n: 0 })
      clean()
      return
    }
    // The token leaves the address bar before the call (analytics, history).
    clean()
    void answerSharedCheck({ listingId: it.listing.id, uid, accountKey: accountKeyOf(it.listing, uid), link: link.link }).then((out) => {
      void invalidateListingQueries(queryClient, it.listing.id)
      if (out.ok) {
        toast.show({ kind: 'done', message: confirmedLine(new Date(), genderOf(it.property.propertyType))! })
      } else {
        toast.show({ kind: 'error', message: out.message })
        setOpen((o) => ({ listingId: it.listing.id, n: (o?.n ?? 0) + 1 }))
      }
    })
  // Once: as soon as the account and the rows are both here (the rows may arrive after the page opens).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, uid, items])

  return open
}

interface RowProps extends Item {
  wide: boolean
  /** VAR-09: the phone card as drawn (m-w-misprops). */
  phoneCard?: boolean
  numbers: Record<'shown' | 'seen' | 'saved', number | null> | null
  loadingNumbers: boolean
  asesorName?: string
  /** PUB-23: the house this listing is an offer on, when readable. */
  house?: HouseSummary
  /** PUB-23: set (and changed) to open this row's status menu — from the email's links. */
  menuOpenKey?: number
  /** PUB-41: her state as the owner of a shared house, when she has one. */
  ownerState?: OwnerHouseAnswer
}

/** One listing: its look at either width, its status chip, its ⋯ and the windows they open. */
function OwnerRow({ listing, property, wide, phoneCard, numbers, loadingNumbers, asesorName, house, menuOpenKey, ownerState }: RowProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const uid = useAuthStore().user?.id
  const reservedOn = useCapabilitySwitch('listingAvailability')
  const shareKitSwitch = useCapabilitySwitch('shareKit')
  const papeleraOn = useCapabilitySwitch(PAPELERA_SWITCH)
  const conceptAlign = useConceptAlign()
  const deleteListing = useDeleteListing()
  const setRealtorHelp = useSetRealtorHelp()

  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState<ChipStatus | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [survey, setSurvey] = useState(false)
  const [share, setShare] = useState<null | 'kit' | 'old'>(null)
  const [quitar, setQuitar] = useState(false)
  const [oldDelete, setOldDelete] = useState(false)
  const [help, setHelp] = useState<null | 'on' | 'off'>(null)
  const [who, setWho] = useState(false)
  const [dni, setDni] = useState(false)
  // One request key per change until it is answered: a retry after a lost
  // answer is the same request, never a second change.
  const keys = useRef(new Map<string, string[]>())

  const gender = genderOf(property.propertyType)
  const isRental = property.operationType === 'alquiler'
  // PUB-41: waiting for her DNI (a draft the server holds off the map), or the confirmed owner of the house.
  const waitingDni = ownerState?.state === 'waiting' && listing.status === 'draft'
  const ownerConfirmed = ownerState?.state === 'confirmed' && listing.status === 'active' && house?.ownerListingId === listing.id
  const houseReserved = ownerConfirmed && !!ownerState?.reserved
  const chip = houseReserved ? 'reserved' : chipStatusOf(listing)
  const boostLive = listing.status === 'active' && isBoostLive(listing)
  const active = listing.status === 'active'
  const hasAcceptedAsesor = !!listing.assignedRealtorId && listing.assignmentStatus === 'accepted'
  const showAgents = active && (listing.wantsRealtorHelp || !!listing.assignedRealtorId)
  const numbersPath = NUMBERS_STATUSES.has(listing.status) ? `/app/listings/${listing.id}/numeros` : null
  const editPath = `/app/listings/${listing.id}/edit`
  const price = formatPrice(listing, property)
  const place = placeLine(property)
  const photo = photoOf(property)
  const canDelete = papeleraOn || listing.status !== 'active'
  // PUB-23: a house others offer too (two or more on the pin, her side).
  const offers = offersOnSide(house, property.operationType)
  const shared = offers >= 2
  // PUB-41: a waiting offer is on no pin, and the owner's whole-house Reservada says when she is asked again instead.
  const confirmedWords = shared && !waitingDni && !houseReserved && (chip === 'available' || chip === 'reserved')
    ? confirmedLine(confirmedAtOf(listing), gender)
    : null

  type Base = Pick<Listing, 'status' | 'availability'> & { version: number }

  /** Runs one change; null when done, else the server's sentence (already shown unless `quiet`). */
  async function change(base: Base, to: ChipStatus, opts: { undo?: boolean; quiet?: boolean } = {}): Promise<string | null> {
    if (!uid) return null
    const steps = stepsFor(base, to)
    if (steps.length === 0) return null
    const keyFor = `${base.version}:${base.status}:${base.availability ?? ''}:${to}`
    let k = keys.current.get(keyFor)
    if (!k) { k = steps.map(() => newIdempotencyKey()); keys.current.set(keyFor, k) }
    setSaving(true)
    const out = await runStatusSteps({ listingId: listing.id, uid, version: base.version, steps, keys: k })
    setSaving(false)
    if (out.ok || out.code !== 'error') keys.current.delete(keyFor)
    void invalidateListingQueries(queryClient, listing.id)
    if (!out.ok) {
      if (!opts.quiet) toast.show({ kind: 'error', message: out.message })
      return out.message
    }
    const from = chipStatusOf(base)
    const after: Base = {
      status: to === 'available' || to === 'reserved' ? 'active' : to === 'paused' ? 'deactivated' : to,
      availability: to === 'reserved' ? 'reserved' : undefined,
      version: out.version,
    }
    toast.show({
      kind: 'done',
      message: statusDoneMessage(to, gender),
      // Deshacer puts back what she had — the same commands, the other way.
      ...(from && !opts.undo && stepsFor(after, from).length > 0
        ? { action: { label: 'Deshacer', onClick: () => { void change(after, from, { undo: true }) } } }
        : {}),
    })
    return null
  }

  const current: Base = { status: listing.status, availability: listing.availability, version: listing.version ?? 0 }

  /** The confirmed owner's Reservada covers the whole house; «Disponible» ends it (the server tells the others). */
  async function wholeHouse(on: boolean) {
    if (saving) return
    setSaving(true)
    const out = await callOwnerHouse(on ? 'reserve' : 'release', listing.id)
    setSaving(false)
    void queryClient.invalidateQueries({ queryKey: [OWNER_HOUSE_KEY] })
    void invalidateListingQueries(queryClient, listing.id)
    if (!out.ok) { toast.show({ kind: 'error', message: out.message }); return }
    const word = (PROPERTY_TYPE_LABELS[property.propertyType] ?? 'propiedad').toLowerCase()
    toast.show({
      kind: 'done',
      message: on
        ? reservedWholeToast(word, gender, others.filter((o) => o.kind !== 'owner').map((o) => o.short))
        : statusDoneMessage('available', gender),
    })
  }

  function choose(to: ChipStatus) {
    if (ownerConfirmed && to === 'reserved') { void wholeHouse(true); return }
    if (ownerConfirmed && houseReserved && to === 'available') { void wholeHouse(false); return }
    const ask = asksFirst(to, boostLive)
    if (ask) { setConfirmError(null); setConfirm(to); return }
    void change(current, to)
  }

  async function confirmed() {
    if (!confirm) return
    const to = confirm
    setConfirmError(null)
    const failed = await change(current, to, { quiet: true })
    if (failed) { setConfirmError(failed); return }
    setConfirm(null)
    if (to === 'sold' || to === 'rented') setSurvey(true)
  }

  /** PUB-23: Disponible chosen again on a shared house = «Sí, sigue disponible». */
  async function confirmAvailable() {
    if (!uid || saving) return
    setSaving(true)
    const out = await answerSharedCheck({ listingId: listing.id, uid, accountKey: accountKeyOf(listing, uid) })
    setSaving(false)
    void invalidateListingQueries(queryClient, listing.id)
    toast.show(out.ok ? { kind: 'done', message: confirmedLine(new Date(), gender)! } : { kind: 'error', message: out.message })
  }

  const statusChip = waitingDni ? <WaitingDniChip /> : chip ? (
    <StatusChip
      key={menuOpenKey === undefined ? 'chip' : `chip-open-${menuOpenKey}`}
      status={chip}
      gender={gender}
      options={statusOptions(chip, isRental, reservedOn || ownerConfirmed)}
      saving={saving}
      onChange={choose}
      shared={shared}
      onConfirmSame={shared && chip === 'available' ? () => void confirmAvailable() : undefined}
      defaultOpen={menuOpenKey !== undefined}
      align={phoneCard ? 'right' : 'left'}
    />
  ) : null

  // PUB-21b: «· Miguel y tú» opens «Quiénes la ofrecen» (E18, E19).
  const others = shared ? othersOn(house, listing.id, property.operationType) : []
  const byLine = offeredByLine(others.map((o) => o.short))
  // Always stacked, under the chip (concept w-misprops), at every width.
  const sharedLines = shared && !waitingDni ? (
    <span className="flex flex-col items-start gap-1">
      {confirmedWords && <span className="text-[12.5px] text-ink-secondary">{confirmedWords}</span>}
      <span className="inline-flex flex-wrap items-center gap-x-1.5 text-sm font-medium text-ink">
        <Users aria-hidden="true" className="h-4 w-4 text-secondary" strokeWidth={2} />
        {`Lo ofrecen ${offers}`}
        {byLine && (
          <>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setWho(true) }}
              aria-haspopup="dialog"
              className={`-my-1.5 inline-flex min-h-11 cursor-pointer items-center rounded-sm text-left text-secondary underline underline-offset-[3px] hover:text-green-d ${FOCUS_RING}`}
            >
              {byLine}
            </button>
          </>
        )}
      </span>
    </span>
  ) : null
  const ownerLines = waitingDni
    ? <WaitingDniLines deadline={deadlineLine(ownerState?.deadline)} />
    : houseReserved && ownerState?.reserved
      ? (
        <WholeHouseReservedLines
          line={wholeHouseReservedLine((PROPERTY_TYPE_LABELS[property.propertyType] ?? 'propiedad').toLowerCase(), gender)}
          askAgain={askAgainLine(ownerState.reserved.askAgain)}
        />
      )
      : null
  const whoDialog = byLine ? (
    <SharedWhoDialog
      open={who}
      onClose={() => setWho(false)}
      count={offers}
      place={property.location.distrito ? `Tu ${(PROPERTY_TYPE_LABELS[property.propertyType] ?? 'propiedad').toLowerCase()} en ${property.location.distrito}` : `Tu ${(PROPERTY_TYPE_LABELS[property.propertyType] ?? 'propiedad').toLowerCase()}`}
      you={yourLine({ role: listing.role, price: listing.price, operationType: property.operationType })}
      others={others}
    />
  ) : null

  const badge = boostLive && listing.boostedUntil ? (
    <span className={phoneCard
      ? 'inline-flex items-center self-start rounded-full bg-boost px-3 py-1.5 font-sans text-[12.5px] font-bold uppercase tracking-wide text-ink'
      : 'inline-flex items-center self-start rounded-md bg-boost px-2 py-1 font-sans text-[11px] font-bold uppercase tracking-wide text-ink'}>
      {boostUntilLine(listing.boostedUntil)}
    </span>
  ) : null

  const withAsesor = active && hasAcceptedAsesor && asesorName
    ? <span className="text-sm text-ink-secondary">{ASESOR_COPY.withAsesor(asesorName)}</span>
    : null

  const openShare = () => setShare(shareKitSwitch ? 'kit' : 'old')

  const menu = (openBoost: (() => void) | null) => {
    const entries: MenuEntry[] = [
      { id: 'edit', label: 'Editar', icon: <Pencil className={ic} />, onSelect: () => navigate(editPath) },
      ...(active ? [{ id: 'share', label: 'Compartir', icon: <Share2 className={ic} />, onSelect: openShare }] : []),
      ...(openBoost ? [{ id: 'boost', label: 'Destacar', icon: <Star className={ic} />, onSelect: openBoost }] : []),
      { id: 'preview', label: 'Ver como la ven', icon: <Eye className={ic} />, onSelect: () => navigate(`/property/${listing.id}`) },
      ...(showAgents ? [{
        id: 'asesores', label: ASESOR_COPY.menuEntry(listing.currentClaimsCount ?? 0), icon: <Users className={ic} />,
        onSelect: () => navigate(`/app/listings/${listing.id}/agents`),
      }] : []),
      // PUB-00: the help choice stays in Mis propiedades (hidden once an asesor is chosen, PUB-16).
      ...(active && !hasAcceptedAsesor ? [{
        id: 'help',
        label: listing.wantsRealtorHelp ? 'No quiero ayuda de asesores' : 'Quiero ayuda de asesores',
        icon: <Handshake className={ic} />,
        onSelect: () => setHelp(listing.wantsRealtorHelp ? 'off' : 'on'),
      }] : []),
      ...(canDelete ? [
        { kind: 'separator' as const, id: 'sep' },
        {
          id: 'delete', label: 'Eliminar', icon: <Trash2 className={ic} />, tone: 'danger' as const,
          onSelect: () => (papeleraOn ? setQuitar(true) : setOldDelete(true)),
        },
      ] : []),
    ]
    return (
      <Menu
        label={`Opciones de ${place}`}
        align="right"
        panelClassName="w-[min(300px,calc(100vw-32px))]"
        entries={entries}
        renderTrigger={({ ref, open: _o, ...t }) => (
          <button
            ref={ref}
            type="button"
            aria-label={`Más opciones de ${place}`}
            {...t}
            className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface-muted ${FOCUS_RING}`}
          >
            <Ellipsis aria-hidden="true" className="h-5 w-5" />
          </button>
        )}
      />
    )
  }

  // Destacar is offered on an available listing that is not boosted now.
  const actions = (
    <div className="flex items-center justify-end gap-1.5">
      {waitingDni
        ? <ConfirmWithDniButton onClick={() => setDni(true)} />
        : numbersPath
          ? <Link to={numbersPath} className={MAIN_BUTTON}>Ver números</Link>
          : <Link to={editPath} className={MAIN_BUTTON}>Editar</Link>}
      {active && !boostLive
        ? <BoostPurchaseFlow listingId={listing.id} placement="my_listings">{(open) => menu(open)}</BoostPurchaseFlow>
        : menu(null)}
    </div>
  )

  const numberCell = (k: 'shown' | 'seen' | 'saved') => {
    // «Ceros en los números porque no se ve en el mapa» (E24).
    if (waitingDni) return '0'
    if (loadingNumbers) return <span aria-hidden="true" className="inline-block h-3 w-8 rounded-md bg-surface-strong" />
    const v = numbers ? numbers[k] : null
    return v === null ? <span className="text-ink-tertiary">—</span> : fmt(v)
  }

  // RE-01: held by the Oqupa team → «En revisión» (the photo in grey).
  const heldBy = conceptAlign && listing.moderationHold ? listing.moderationHold : null
  const thumb = photo
    ? <img src={imageUrl.thumbnail(photo)} alt="" className={`h-[54px] w-[72px] shrink-0 rounded-[10px] object-cover ${heldBy ? 'opacity-75 grayscale-[.6]' : ''}`} />
    : <span aria-hidden="true" className="h-[54px] w-[72px] shrink-0 rounded-[10px] bg-surface-strong" />

  const windows = (
    <Windows
      listing={listing}
      property={property}
      isRental={isRental}
      gender={gender}
      price={price}
      place={place}
      boostLive={boostLive}
      confirm={confirm}
      confirmError={confirmError}
      saving={saving}
      onConfirm={() => void confirmed()}
      onCancelConfirm={() => setConfirm(null)}
      survey={survey}
      onSurveyClose={() => setSurvey(false)}
      share={share}
      onShareClose={() => setShare(null)}
      quitar={quitar}
      onQuitarClose={() => setQuitar(false)}
      oldDelete={oldDelete}
      deleting={deleteListing.isPending}
      onOldDelete={() => deleteListing.mutate({ listingId: listing.id, propertyId: listing.propertyId }, { onSuccess: () => setOldDelete(false) })}
      onOldDeleteCancel={() => setOldDelete(false)}
      help={help}
      helpSaving={setRealtorHelp.isPending}
      onHelp={() => setRealtorHelp.mutate({ listingId: listing.id, on: help === 'on' }, { onSuccess: () => setHelp(null) })}
      onHelpCancel={() => setHelp(null)}
      shared={shared}
    />
  )
  const dniDialog = ownerState ? (
    <OwnerDniDialog
      open={dni}
      listingId={listing.id}
      houseId={listing.houseId ?? ownerState.houseId}
      onClose={() => setDni(false)}
      onConfirmed={() => {
        void queryClient.invalidateQueries({ queryKey: [OWNER_HOUSE_KEY] })
        void invalidateListingQueries(queryClient, listing.id)
        void queryClient.invalidateQueries({ queryKey: ['sharedHouses'] })
      }}
    />
  ) : null
  const windowsAll = <>{windows}{whoDialog}{dniDialog}</>

  if (heldBy) {
    const reason = heldReasonLine(heldBy.reason)
    const pill = (
      <span className="inline-flex h-8 items-center gap-1.5 self-start rounded-full bg-surface-strong px-3 font-sans text-[12.5px] font-medium uppercase tracking-[0.6px] text-ink">
        <EyeOff aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
        {HELD_WORDS.pill}
      </span>
    )
    // «¿Crees que es un error? Escríbenos» never breaks: the link is never left alone on a line (design review).
    const writeUs = (
      <span className="whitespace-nowrap">
        {HELD_WORDS.errorQuestion}{' '}
        <Link
          to={HELD_WORDS.helpPath}
          onClick={(e) => e.stopPropagation()}
          className={`rounded-sm font-medium text-secondary underline-offset-[3px] hover:underline ${FOCUS_RING}`}
        >
          {HELD_WORDS.writeUs}
        </Link>
      </span>
    )
    const heldActions = (
      <div className="flex items-center justify-end gap-1.5">
        <Link to={editPath} onClick={(e) => e.stopPropagation()} className={MAIN_BUTTON}>{HELD_WORDS.fix}</Link>
        {menu(null)}
      </div>
    )
    if (wide) {
      return (
        <DataRow label={`${place}, ${price}`} onOpen={() => navigate(editPath)}>
          <td>
            <span className="flex min-w-[200px] items-center gap-3 py-3">
              {thumb}
              <span className="min-w-0">
                <span className="block font-sans font-bold text-ink">{price}</span>
                <span className="line-clamp-2 text-sm text-ink-secondary">{place}</span>
              </span>
            </span>
          </td>
          <td colSpan={1 + NUMBER_COLUMNS.length}>
            <span className="flex flex-col items-start gap-1.5 py-3" data-testid="held-row">
              {pill}
              <span className="text-[14.5px] text-ink">
                <span className="font-medium">{HELD_WORDS.title}</span>
                {reason ? ` ${reason}` : ''}
              </span>
              <span className="text-sm text-ink-secondary">
                {HELD_WORDS.notDeleted} {writeUs}
              </span>
            </span>
          </td>
          <td className="w-[1%]">
            {heldActions}
            {windowsAll}
          </td>
        </DataRow>
      )
    }
    return (
      <li className="rounded-card bg-white p-3 shadow-card inset-ring-1 inset-ring-border/70" data-testid="owner-row">
        <div className="flex gap-3">
          {thumb}
          <div className="min-w-0 flex-1">
            <p className="font-sans text-[15.5px] font-bold text-ink">{price}</p>
            <p className="truncate text-sm text-ink-secondary">{place}</p>
          </div>
        </div>
        <div className="mt-2.5 flex">{pill}</div>
        <div className="mt-3 rounded-xl bg-surface-muted px-3.5 py-3" data-testid="held-row">
          <p className="font-sans text-[15px] font-medium text-ink">{HELD_WORDS.title}</p>
          <p className="mt-1 text-sm text-ink">
            {reason ? `${reason} ` : ''}{HELD_WORDS.notDeleted}
          </p>
        </div>
        <div className="mt-3 flex items-center gap-2 [&>div]:w-full [&_a]:flex-1">{heldActions}</div>
        <p className="mt-2 text-center text-sm text-ink-secondary">{writeUs}</p>
        {windowsAll}
      </li>
    )
  }

  if (wide) {
    return (
      <DataRow label={`${place}, ${price}`} onOpen={() => navigate(numbersPath ?? `/property/${listing.id}`)}>
        <td>
          <span className="flex min-w-[200px] items-center gap-3 py-3">
            {thumb}
            <span className="min-w-0">
              <span className="block font-sans font-bold text-ink">{price}</span>
              <span className="line-clamp-2 text-sm text-ink-secondary">{place}</span>
            </span>
          </span>
        </td>
        <td>
          {/* One chip width down the column, so the chevrons line up. */}
          <span className="flex flex-col items-start gap-1.5 py-3 [&_button[aria-haspopup=menu]]:min-w-[160px] [&_button[aria-haspopup=menu]]:justify-start [&_button[aria-haspopup=menu]>svg:last-child]:ml-auto">
            {statusChip}
            {ownerLines}
            {sharedLines}
            {badge}
            {withAsesor}
          </span>
        </td>
        {NUMBER_COLUMNS.map((c) => (
          <td key={c.key} data-num={c.key} className="text-right font-medium tabular-nums">{numberCell(c.key)}</td>
        ))}
        <td className="w-[1%]">
          {actions}
          {windowsAll}
        </td>
      </DataRow>
    )
  }

  if (phoneCard) {
    // m-w-misprops: price and the status (dot + word, no box) on one line, the
    // place under it, the amber badge, then the three numbers; VER NÚMEROS and ⋯
    // stay below so the card keeps every action.
    return (
      <li className="rounded-card bg-white p-4 shadow-card inset-ring-1 inset-ring-border/70" data-testid="owner-row" data-phone-card="">
        <div className="flex gap-3">
          <span className="shrink-0 [&>img]:h-[72px] [&>img]:w-[88px] [&>span]:h-[72px] [&>span]:w-[88px]">{thumb}</span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <p className="whitespace-nowrap font-sans text-[17px] font-bold text-ink">{price}</p>
              <span className="ml-auto shrink-0 [&_button[aria-haspopup=menu]]:-mr-2 [&_button[aria-haspopup=menu]]:bg-transparent [&_button[aria-haspopup=menu]]:px-2 [&_button[aria-haspopup=menu]]:text-[13px] [&_button[aria-haspopup=menu]]:inset-ring-0 [&_button[aria-haspopup=menu]>svg:last-child]:hidden">{statusChip}</span>
            </div>
            <p className="truncate text-[15px] text-ink-secondary">{place}</p>
            {badge}
            {withAsesor}
          </div>
        </div>
        {ownerLines}
        {sharedLines && <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">{sharedLines}</div>}
        <dl className="mt-3 grid grid-cols-3 border-t border-border pt-3">
          {NUMBER_COLUMNS.map((c, i) => (
            <div key={c.key} className={`flex min-w-0 flex-col ${i ? 'border-l border-border pl-3' : ''}`}>
              <dd className="order-1 font-sans text-[22px] font-medium tabular-nums text-ink" data-num={c.key}>{numberCell(c.key)}</dd>
              <dt className="order-2 text-[14px] text-ink-secondary">{c.label}</dt>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex items-center gap-2 [&>div]:w-full [&_a]:flex-1">{actions}</div>
        {windowsAll}
      </li>
    )
  }

  return (
    <li className="rounded-card bg-white p-3 shadow-card inset-ring-1 inset-ring-border/70" data-testid="owner-row">
      <div className="flex gap-3">
        {thumb}
        <div className="min-w-0 flex-1">
          <p className="font-sans text-[15.5px] font-bold text-ink">{price}</p>
          <p className="truncate text-sm text-ink-secondary">{place}</p>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {statusChip}
        {badge}
        {withAsesor}
      </div>
      {ownerLines}
      {sharedLines && <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">{sharedLines}</div>}
      <dl className="mt-3 grid grid-cols-3 border-t border-border pt-2.5">
        {NUMBER_COLUMNS.map((c, i) => (
          <div key={c.key} className={`flex min-w-0 flex-col ${i ? 'border-l border-border pl-2.5' : ''}`}>
            <dd className="order-1 font-sans text-[17px] font-medium tabular-nums text-ink" data-num={c.key}>{numberCell(c.key)}</dd>
            <dt className="order-2 text-[12.5px] text-ink-secondary">{c.label}</dt>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex items-center gap-2 [&>div]:w-full [&_a]:flex-1">{actions}</div>
      {windowsAll}
    </li>
  )
}

interface WindowsProps {
  listing: Listing
  property: Property
  isRental: boolean
  gender: 'f' | 'm'
  price: string
  place: string
  boostLive: boolean
  confirm: ChipStatus | null
  confirmError: string | null
  saving: boolean
  onConfirm: () => void
  onCancelConfirm: () => void
  survey: boolean
  onSurveyClose: () => void
  share: null | 'kit' | 'old'
  onShareClose: () => void
  quitar: boolean
  onQuitarClose: () => void
  oldDelete: boolean
  deleting: boolean
  onOldDelete: () => void
  onOldDeleteCancel: () => void
  help: null | 'on' | 'off'
  helpSaving: boolean
  onHelp: () => void
  onHelpCancel: () => void
  /** PUB-23: a house others offer too — closing tells them, and can be undone for 3 days. */
  shared?: boolean
}

/** Everything a row opens: the one confirmation a status asks, the share window, Eliminar, the help choice. */
function Windows(p: WindowsProps): ReactNode {
  const { listing, property, isRental, gender } = p
  const closing = p.confirm === 'sold' || p.confirm === 'rented'
  const word = gender === 'f' ? 'la' : 'lo'
  const closedWord = closing ? statusLabel(p.confirm as ChipStatus, gender).toLowerCase() : ''
  const type = (PROPERTY_TYPE_LABELS[property.propertyType] ?? 'propiedad').toLowerCase()
  return (
    <>
      <ConfirmDialog
        open={p.confirm !== null}
        title={closing ? `Marcar como ${closedWord}` : `¿Pausar tu ${type}?`}
        body={closing
          ? (p.shared
            ? `Deja de recibir contactos. Avisamos a los otros que ${word} ofrecen. Puedes deshacerlo aquí durante 3 días.`
            : isRental
              ? `Deja de recibir contactos. Podrás volver a publicar${word} cuando el contrato termine.`
              : 'Deja de recibir contactos y se cierra su publicación.')
          : `Tu destacado se guarda y continúa cuando ${word} vuelvas a poner disponible.`}
        confirmLabel={closing ? `Sí, ${closedWord}` : 'Sí, pausar'}
        tone="main"
        saving={p.saving}
        error={p.confirmError}
        onConfirm={p.onConfirm}
        onCancel={p.onCancelConfirm}
      />
      <CloseSurveyModal isOpen={p.survey} listingId={listing.id} isRental={isRental} onClose={p.onSurveyClose} />
      {p.share === 'kit' && (
        <Suspense fallback={null}>
          <ShareWindow isOpen onClose={p.onShareClose} listing={listing} property={property} />
        </Suspense>
      )}
      <ShareFormatModal isOpen={p.share === 'old'} onClose={p.onShareClose} listing={listing} property={property} />
      {p.quitar && (
        <QuitarDialog
          listingId={listing.id}
          version={listing.version}
          summary={`${p.place} · ${p.price}`}
          boostLive={p.boostLive}
          propertyType={property.propertyType}
          onClose={p.onQuitarClose}
        />
      )}
      <ConfirmDialog
        open={p.oldDelete}
        title="¿Eliminar esta publicación?"
        body="Esta acción no se puede deshacer."
        confirmLabel="Sí, eliminar"
        tone="destructive"
        saving={p.deleting}
        onConfirm={p.onOldDelete}
        onCancel={p.onOldDeleteCancel}
      />
      <ConfirmDialog
        open={p.help !== null}
        title={p.help === 'on' ? '¿Quieres ayuda de asesores?' : '¿Ya no quieres ayuda de asesores?'}
        body={p.help === 'on'
          ? agentHelpOffer(isRental)
          : realtorHelpDisableWarning({ assignmentStatus: listing.assignmentStatus, claimsCount: listing.currentClaimsCount ?? 0 }) || undefined}
        confirmLabel={p.help === 'on' ? 'Sí, activar' : 'Sí, desactivar'}
        tone="main"
        saving={p.helpSaving}
        onConfirm={p.onHelp}
        onCancel={p.onHelpCancel}
      />
    </>
  )
}


const PERIODS: Array<{ value: PeriodKey; label: string }> = [
  { value: '7', label: 'Últimos 7 días' },
  { value: '30', label: 'Últimos 30 días' },
  { value: '90', label: 'Últimos 90 días' },
]

/** The period of the row numbers (concept: «Últimos 30 días» beside the title). */
export function NumbersPeriod({ value, onChange }: { value: PeriodKey; onChange: (p: PeriodKey) => void }) {
  const label = PERIODS.find((p) => p.value === value)?.label ?? ''
  return (
    <Menu
      label="Periodo de los números"
      align="right"
      panelClassName="w-[220px]"
      entries={PERIODS.map((p) => ({
        id: p.value, label: p.label, checked: p.value === value,
        onSelect: () => { if (p.value !== value) onChange(p.value) },
      }))}
      renderTrigger={({ ref, open, ...t }) => (
        <button
          ref={ref}
          type="button"
          {...t}
          aria-label={`Números: ${label}`}
          className={`inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3.5 font-sans text-[15px] font-medium text-ink hover:bg-surface-muted ${
            open ? 'inset-ring-2 inset-ring-secondary' : 'inset-ring-1 inset-ring-border'
          } ${FOCUS_RING}`}
        >
          {label}
          <ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
    />
  )
}
