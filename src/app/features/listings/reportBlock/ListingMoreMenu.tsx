// GAP-02 (ADR-099 #8) — the listing's ⋯ on the website, next to Compartir and
// Guardar, with the app's choices (A25 w-x-listingmore, app B11): Ver en el
// mapa, Reportar, Bloquear usuario. Reportar ends in Reporte enviado with
// «¿Bloquear a …?» (A22); Bloquear usuario asks whom (A23).
//
// A block is the account's (ADR-099 #4, BLK-01): it is written to
// users/{uid}/blockedOwners, the list the app reads too, so the publisher
// disappears from the map here and in the app. A visitor has no list on the
// website, so Bloquear is offered only to an account, with `accountBlocks` on
// and her list read.
//
// DISC-27 (switch `webSharedReport`): Reportar asks whom first (w-report) and «Es mi propiedad» is the row
// and link that open «¿Es tu propiedad?» (w-report-mine) — only while the server's `ownerClaim` is on and she
// has an account, never a row that leads nowhere. Off, Reportar is the one-tap list.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Ban, Ellipsis, Flag, House, Map as MapIcon } from 'lucide-react'
import { toast } from 'sonner'
import Menu, { type MenuEntry } from '@/app/components/ui/Menu'
import Modal from '@/app/components/ui/Modal'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { ACCOUNT_BLOCKS_SWITCH, useBlockedOwners } from '@/app/features/blocking/blockedOwnersStore'
import { reportService } from '@/services/reportService'
import { REPORT_REASONS, type ReportReason } from '@/lib/reportReasons'
import type { Offerer } from '@/app/features/listings/detail/listingPageWords'
import { blockTargetsOf, REPORT_BLOCK_WORDS as W, type BlockTarget, type OfferForBlock } from './reportBlockWords'
import { markReported, reportedIds } from './reportedOnDevice'
import ReportSentDialog from './ReportSentDialog'
import BlockWhoDialog from './BlockWhoDialog'
import ReportDialog from './ReportDialog'
import OwnerClaimDialog from './OwnerClaimDialog'
import { OWNER_CLAIM_SWITCH, OWNER_CLAIM_WORDS, SHARED_REPORT_SWITCH, whomOptionsOf, type WhomOption } from './reportWhomWords'

type Stage = 'none' | 'reasons' | 'sending' | 'sent' | 'failed' | 'block' | 'mine'

interface Props {
  /** The listing whose page this is. */
  listing: { id: string; ownerId: string; ownerDisplayName?: string | null; operationType: string }
  /** Who offers it, as the page shows them. */
  offerer: Offerer
  /** Every offer of the house (just this one when the house is not shared), newest first. */
  offers: OfferForBlock[]
  /** Where the map draws it. */
  point: { lat: number; lng: number } | null
  /** «Casa en Los Ejidos · Calle Los Robles», under «¿Es tu propiedad?». */
  place?: string | null
  /** The house's photo, for the phone page of «¿Es tu propiedad?». */
  photoUrl?: string | null
}

const ic = 'h-[19px] w-[19px]'

export default function ListingMoreMenu({ listing, offerer, offers, point, place = null, photoUrl = null }: Props) {
  const navigate = useNavigate()
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const blocksOn = useCapabilitySwitch(ACCOUNT_BLOCKS_SWITCH)
  const blocks = useBlockedOwners()
  const whomOn = useCapabilitySwitch(SHARED_REPORT_SWITCH)
  const claimOn = useCapabilitySwitch(OWNER_CLAIM_SWITCH)
  const [reportedOffers, setReportedOffers] = useState<string[]>(() => reportedIds())
  const [reportedOwnerId, setReportedOwnerId] = useState<string | null>(null)
  const [stage, setStage] = useState<Stage>('none')
  const [reported, setReported] = useState(() => reportedIds().includes(listing.id))
  const [blocking, setBlocking] = useState(false)
  const [blockError, setBlockError] = useState<string | null>(null)
  // A second click before React re-renders must not write twice; a block that
  // lands after she left the page must not pull her back to the map.
  const busy = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // Her list must have arrived: otherwise «already blocked» is unknown.
  const canBlock = !!uid && blocksOn && blocks.uid === uid && blocks.ready && !blocks.failed
  // The page's own offer is always among them, even when the house lists only the others (a closed offer).
  const all = offers.some((o) => o.listing.id === listing.id) ? offers : [{ listing, offerer }, ...offers]
  const targets = canBlock ? blockTargetsOf(all, { me: uid, blocked: blocks.ids }) : []
  const thisOne = targets.find((t) => t.ownerId === (whomOn && reportedOwnerId ? reportedOwnerId : listing.ownerId)) ?? null
  // DISC-27: whom she can report (each offer once) and whom she can claim against (never her own offers).
  const whomOptions: WhomOption[] = whomOn ? whomOptionsOf(all, uid).filter((o) => !reportedOffers.includes(o.listingId)) : []
  const claimOptions: WhomOption[] = whomOn && claimOn && uid ? whomOptionsOf(all, uid) : []

  const toMap = () => {
    navigate('/explorar', point ? { state: { focusLat: point.lat, focusLng: point.lng, focusOperation: listing.operationType } } : undefined)
  }

  async function send(reason: ReportReason) {
    setStage('sending')
    try {
      await reportService.reportListing({ listingId: listing.id, ownerUserId: listing.ownerId, reason })
      markReported(listing.id)
      setStage('sent')
    } catch {
      setStage('failed')
    }
  }

  async function sendTo(target: WhomOption, reason: ReportReason) {
    setStage('sending')
    try {
      await reportService.reportListing({ listingId: target.listingId, ownerUserId: target.ownerId, reason })
      markReported(target.listingId)
      setReportedOffers(reportedIds())
      setReportedOwnerId(target.ownerId)
      setStage('sent')
    } catch {
      setStage('failed')
    }
  }

  async function block(target: BlockTarget) {
    if (busy.current || !uid) return
    busy.current = true
    setBlocking(true)
    setBlockError(null)
    try {
      // Loaded on use: the listing page never pulls the Firebase SDK in for a block nobody makes.
      const { blockedOwnersService } = await import('@/app/features/blocking/blockedOwnersService')
      await blockedOwnersService.block(uid, target.stored)
    } catch {
      busy.current = false
      if (!mounted.current) return
      setBlockError(W.blockFailed)
      setBlocking(false)
      return
    }
    busy.current = false
    toast.success(W.blocked)
    if (!mounted.current) return
    setBlocking(false)
    setStage('none')
    // As the app does after a block: off the listing, back to the map.
    toMap()
  }

  const close = () => {
    if (stage === 'sending' || blocking) return
    if (stage === 'sent') setReported(true)
    setBlockError(null)
    setStage('none')
  }

  const entries: MenuEntry[] = [
    { id: 'map', label: W.menu.map, icon: <MapIcon className={ic} />, onSelect: toMap },
    ...((whomOn ? whomOptions.length > 0 : !reported) ? [{ id: 'report', label: W.menu.report, icon: <Flag className={ic} />, onSelect: () => setStage('reasons') }] : []),
    ...(claimOptions.length > 0 ? [{ id: 'mine', label: OWNER_CLAIM_WORDS.menu, icon: <House className={ic} />, onSelect: () => setStage('mine') }] : []),
    ...(targets.length > 0
      ? [{ id: 'block', label: W.menu.block, icon: <Ban className={ic} />, tone: 'danger' as const, onSelect: () => { setBlockError(null); setStage('block') } }]
      : []),
  ]

  return (
    <>
      <Menu
        label={W.more}
        align="right"
        panelClassName="w-[260px]"
        entries={entries}
        renderTrigger={({ ref, open, ...t }) => (
          <button
            ref={ref}
            type="button"
            aria-label={W.more}
            {...t}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-border font-sans text-ink-secondary transition-colors hover:bg-cream-strong ${open ? 'bg-green-soft' : 'bg-white'} ${FOCUS_RING}`}
          >
            <Ellipsis aria-hidden="true" className="h-5 w-5" />
          </button>
        )}
      />

      {/* The app's six reasons, word for word (report_listing_actions.dart). */}
      {whomOn && (
        <ReportDialog
          open={stage === 'reasons' || stage === 'sending'}
          options={whomOptions}
          sending={stage === 'sending'}
          onClose={close}
          onSend={(t, r) => void sendTo(t, r)}
          onOwner={claimOptions.length > 0 ? () => setStage('mine') : null}
        />
      )}
      {whomOn && claimOptions.length > 0 && (
        <OwnerClaimDialog open={stage === 'mine'} listingId={listing.id} place={place} photoUrl={photoUrl} options={claimOptions} onClose={close} />
      )}

      <Modal isOpen={(stage === 'reasons' && !whomOn) || (stage === 'sending' && !whomOn) || stage === 'failed'} onClose={close} title={stage === 'failed' ? W.failedTitle : W.reasonsTitle} placement="sheet">
        {stage === 'failed' ? (
          <div>
            <p className="text-sm text-text-secondary">{W.failedLine}</p>
            <button
              type="button"
              onClick={close}
              className={`mt-4 h-12 w-full rounded-full border-[1.5px] border-secondary font-sans text-base font-bold uppercase tracking-[1px] text-secondary ${FOCUS_RING}`}
            >
              {W.failedOk}
            </button>
          </div>
        ) : (
          <div className="flex flex-col">
            {REPORT_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                disabled={stage === 'sending'}
                onClick={() => void send(reason)}
                className="flex min-h-12 items-center border-b border-border px-1 text-left text-base text-text-primary last:border-b-0 hover:bg-background-secondary disabled:opacity-50"
              >
                {reason}
              </button>
            ))}
          </div>
        )}
      </Modal>

      <ReportSentDialog
        open={stage === 'sent'}
        onClose={close}
        signedIn={!!uid}
        blockOffer={thisOne ? { offerer: thisOne.offerer, onBlock: () => void block(thisOne) } : null}
        blocking={blocking}
        blockError={blockError}
      />

      <BlockWhoDialog
        open={stage === 'block'}
        targets={targets}
        preselect={thisOne?.ownerId ?? (targets.length === 1 ? targets[0]!.ownerId : null)}
        blocking={blocking}
        error={blockError}
        onCancel={close}
        onBlock={(t) => void block(t)}
      />
    </>
  )
}
