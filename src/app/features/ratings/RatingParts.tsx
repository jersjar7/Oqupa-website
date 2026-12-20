// RATE-03 — the two things the drawings put on an asesor's profile page:
//   B11 his public stars, «★ 4.8 · 12 calificaciones» and «Se actualiza cada
//       lunes», only from 5 people and only on an asesor, never an agency;
//   B14 «Tu calificación ★★★★☆ · Borrar», seen only by the person who rated
//       him (signed in); «Cambiar» appears only while a later visit or
//       conversation gave her a fresh right to rate.
import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import ConfirmDialog from '@/app/components/ui/ConfirmDialog'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useAuthStore } from '@/stores/authStore'
import { RatingWords, avgText, isInviteOpen, type MyRating, type PublicRating } from './ratingsLib'
import { newRatingKey, ratingsService } from './ratingsService'
import { useRatingWindow } from './RatingWindow'

export function PublicStarsLine({ rating }: { rating: PublicRating }) {
  return (
    <div data-testid="public-stars" className="mt-3 flex flex-col items-center">
      <p className="inline-flex items-center justify-center gap-1.5 font-sans text-sm text-ink" aria-label={`${avgText(rating.avg)} de 5, ${rating.count} calificaciones`}>
        <Star aria-hidden="true" className="size-4 fill-ink text-ink" />
        <span aria-hidden="true"><strong className="font-medium">{avgText(rating.avg)}</strong> · {rating.count} calificaciones</span>
      </p>
      <p className="font-sans text-[13px] text-ink-secondary">{RatingWords.updatedMondays}</p>
    </div>
  )
}

const LINK = `inline-flex min-h-11 cursor-pointer items-center rounded font-sans text-sm font-medium underline ${FOCUS_RING}`

/** «Tu calificación», only when she rated this asesor. */
export function MyRatingCard({ asesorUid }: { asesorUid: string }) {
  const [mine, setMine] = useState<MyRating | null>(null)
  const [canChange, setCanChange] = useState(false)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lostKey, setLostKey] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const win = useRatingWindow(() => setReload((n) => n + 1))
  const me = useAuthStore((s) => s.firebaseUser?.uid ?? null)

  useEffect(() => {
    let live = true
    void (async () => {
      const m = await ratingsService.mine(asesorUid)
      if (!live) return
      setMine(m)
      if (!m) { setCanChange(false); return }
      const inv = await ratingsService.invite(asesorUid)
      if (live) setCanChange(!!inv && isInviteOpen(inv, new Date()))
    })()
    return () => { live = false }
  }, [asesorUid, reload, me])

  if (!mine) return win.element
  const del = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    const key = lostKey ?? newRatingKey()
    const r = await ratingsService.remove(asesorUid, key)
    setBusy(false)
    if (r.ok) { setLostKey(null); setAsking(false); setMine(null); return }
    setLostKey(r.thrown ? key : null)
    setError(r.message)
  }
  return (
    <>
      <div data-testid="my-rating" className="mb-3 mt-3 w-full rounded-card bg-surface-muted px-3.5 py-2.5 text-left">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0">
          <span className="whitespace-nowrap font-sans text-[15px] font-medium text-ink">{RatingWords.mineTitle}</span>
          <span role="img" aria-label={`${mine.stars} de 5`} className="inline-flex flex-none">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} aria-hidden="true" className={`size-4 ${n <= mine.stars ? 'fill-ink text-ink' : 'text-ink-secondary'}`} />
            ))}
          </span>
          <span className="ml-auto flex items-center gap-3">
            {canChange && <button type="button" className={`${LINK} text-secondary`} onClick={() => void win.open(asesorUid, { stars: true })}>{RatingWords.change}</button>}
            <button type="button" className={`${LINK} text-error-strong`} onClick={() => { setError(null); setAsking(true) }}>{RatingWords.delete}</button>
          </span>
        </div>
        <p className="font-sans text-[13px] text-ink-secondary">{canChange ? RatingWords.mineNoteCanChange : RatingWords.mineNote}</p>
      </div>
      <ConfirmDialog
        open={asking}
        title={RatingWords.deleteQuestion}
        body={RatingWords.deleteMessage}
        confirmLabel={RatingWords.delete}
        saving={busy}
        error={error}
        onConfirm={() => void del()}
        onCancel={() => setAsking(false)}
      />
      {win.element}
    </>
  )
}
