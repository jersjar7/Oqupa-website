// PUB-25 — «Destacada» (concept E15 on the computer, L64 on the phone; Web PDF pp. 301, 569): where Stripe sends the
// buyer back to after paying. It says «Tu casa está destacada» only when the listing really is boosted — read from
// the server the way Stripe's event wrote it, never on the strength of the redirect alone. The event usually lands
// within seconds, so it asks every few seconds; after a minute with nothing it just closes (the receipt is by email).
// «Hasta el 7 de enero», VER SUS NÚMEROS and LISTO. No upsell, no countdown, no amount.
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import { Spinner } from '@/app/components/ui'
import Avatar from '@/app/components/ui/Avatar'
import { useAuthStore } from '@/stores/authStore'
import { useOwnPhotoRef } from '@/app/features/profilePhoto/profilePhotoSwitch'
import { profilePhoto } from '@/lib/imageUrl'
import { useListingDetails } from '@/hooks/useListings'
import { isBoostLive } from '@/lib/boostState'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import { clearPendingDestacar } from './destacarService'
import { doneTitle, untilLine } from './destacarWords'

export const POLL_MS = 3000
export const GIVE_UP_MS = 60_000

const BTN = 'flex min-h-[48px] items-center justify-center rounded-full px-6 font-sans text-sm font-bold uppercase tracking-[1px]'

type Loaded = { listing: { isBoosted?: boolean; boostedUntil?: unknown }; property: { propertyType?: string } } | null | undefined

export default function DestacadaDialog({ listingId, onClose }: { listingId: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { data, refetch } = useListingDetails(listingId) as { data?: Loaded; refetch: () => unknown }
  const live = !!data && isBoostLive(data.listing)
  const user = useAuthStore((s) => s.user)
  const ownPhoto = useOwnPhotoRef(user)
  const name = user?.name?.trim() || user?.email || ''

  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) d.showModal()
    return () => { if (d?.open) d.close() }
  }, [])

  useEffect(() => {
    if (live) return
    const started = Date.now()
    const timer = setInterval(() => {
      if (Date.now() - started >= GIVE_UP_MS) { clearInterval(timer); clearPendingDestacar(); onClose(); return }
      void refetch()
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [live, refetch, onClose])

  const done = () => { clearPendingDestacar(); onClose() }
  const until = live && data ? toDate(data.listing.boostedUntil) : null

  return (
    <dialog
      ref={dialogRef}
      aria-label={live ? doneTitle(data?.property.propertyType) : 'Destacar'}
      data-testid="destacada"
      onClick={(e) => { if (e.target === dialogRef.current && live) done() }}
      onCancel={(e) => { e.preventDefault(); if (live) done() }}
      className="m-0 w-full max-w-none outline-none border-none bg-white p-0 text-ink backdrop:bg-black/50 backdrop:backdrop-blur-sm max-sm:h-dvh max-sm:max-h-none sm:m-auto sm:w-[calc(100%-3rem)] sm:max-w-[420px] sm:rounded-[22px] sm:shadow-large"
    >
      <header className="flex h-14 items-center justify-between border-b border-border px-4 sm:hidden">
        <img src={logo} alt="Oqupa" className="h-7 w-auto" />
        <Avatar name={name} photoUrl={ownPhoto ? profilePhoto(ownPhoto) : undefined} size={36} />
      </header>
      {!live || !until ? (
        <div className="flex min-h-[60vh] items-center justify-center sm:min-h-[260px]"><Spinner size="lg" /></div>
      ) : (
        <div className="flex flex-col items-center px-6 pb-8 pt-16 text-center sm:px-8 sm:pb-7 sm:pt-9">
          <span aria-hidden="true" className="flex size-[60px] items-center justify-center rounded-full bg-boost text-ink">
            <Star className="h-6 w-6 fill-current" />
          </span>
          <h1 className="mt-5 font-serif text-[22px] font-normal leading-7 text-ink">{doneTitle(data?.property.propertyType)}</h1>
          <p className="mt-1.5 max-w-[300px] font-sans text-[13px] leading-5 text-ink-secondary">{untilLine(until)} Te enviamos el comprobante a tu correo.</p>
          <div className="mt-6 flex w-full max-w-[320px] flex-col gap-3 sm:max-w-none sm:flex-row-reverse sm:justify-center">
            <button type="button" onClick={done} className={`${BTN} bg-secondary text-white hover:bg-green-d sm:min-w-[130px]`}>Listo</button>
            <Link to={`/app/listings/${listingId}/numeros`} onClick={clearPendingDestacar} className={`${BTN} border-[1.5px] border-secondary bg-white text-secondary hover:bg-green-soft`}>Ver sus números</Link>
          </div>
        </div>
      )}
    </dialog>
  )
}

function toDate(v: unknown): Date | null {
  if (v instanceof Date) return v
  const t = v as { toDate?: () => Date } | null
  return t && typeof t.toDate === 'function' ? t.toDate() : null
}
