// RATE-03 — the rating window, as drawn: B12 «¿Fuiste a la visita con Lucía
// Paredes?» (NO FUI / SÍ, FUI / Fui, pero me atendió otra persona; its × is the
// «Ahora no») and B13 «¿Cómo te fue con Lucía Paredes?» (five stars, a word,
// «Nadie ve tu nombre…», AHORA NO / ENVIAR). Opened from the bell (and from
// CAMBIAR on «Tu calificación»). After a last-minute cancel by the asesor, or a
// conversation, it skips «¿Fuiste?» and goes straight to the stars. Behind
// `webRatings`. Left out, in missing-designs.md: the house the visit was about
// (the invite does not hold it), the chat ask's own line, a word for 1–3 and 5
// stars, and what shows after ENVIAR.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Lock, Star } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import Avatar from '@/app/components/ui/Avatar'
import { FOCUS_RING } from '@/app/components/ui/states'
import { profilePhoto } from '@/lib/imageUrl'
import { RatingWords, isInviteOpen, type RatingInvite } from './ratingsLib'
import { newRatingKey, ratingsService } from './ratingsService'

export type RatingWindowResult = 'rated' | 'answered' | 'later'
export interface RatedAsesor { uid: string; name: string; photoKey: string | null }

interface Props {
  asesor: RatedAsesor
  invite: RatingInvite
  /** «Cambiar» opens straight on the stars. */
  startAtStars?: boolean
  onClose: (result: RatingWindowResult) => void
}

export default function RatingWindow({ asesor, invite, startAtStars = false, onClose }: Props) {
  const [stars, setStars] = useState(startAtStars || !invite.asksAttendance)
  const [picked, setPicked] = useState(0)
  const [sending, setSending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // A lost answer is resent with the same key.
  const lost = useRef(new Map<string, string>())

  const run = async (what: string, call: (key: string) => ReturnType<typeof ratingsService.set>, done: RatingWindowResult) => {
    if (sending) return
    setSending(what)
    setError(null)
    const key = lost.current.get(what) ?? newRatingKey()
    const r = await call(key)
    if (r.ok) { onClose(done); return }
    if (r.thrown) lost.current.set(what, key)
    else lost.current.delete(what)
    setSending(null)
    setError(r.message)
  }

  const busy = sending !== null
  const later = () => { if (!busy) onClose('later') }
  const subtitle = invite.kind === 'visit' ? RatingWords.visitLine(invite.at) : RatingWords.chatLine
  const title = stars ? RatingWords.starsTitle(asesor.name) : RatingWords.askTitle(asesor.name)

  return (
    <Modal isOpen onClose={later} ariaLabel={title} dataAttributes={{ 'data-rating-window': stars ? 'stars' : 'ask' }}>
      <div className="flex flex-col items-center text-center">
        <Avatar name={asesor.name} photoUrl={asesor.photoKey ? profilePhoto(asesor.photoKey) : undefined} size={56} />
        <h2 className="mt-3 font-serif text-[22px] font-normal leading-7 text-ink">{title}</h2>
        <p className="mt-1 font-sans text-sm text-ink-secondary">{subtitle}</p>

        {stars ? (
          <>
            <div role="radiogroup" aria-label="Tu calificación" className="mt-4 flex justify-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={n === picked}
                  aria-label={n === 1 ? '1 estrella' : `${n} estrellas`}
                  disabled={busy}
                  onClick={() => setPicked(n)}
                  className={`flex size-11 cursor-pointer items-center justify-center rounded-full ${FOCUS_RING}`}
                >
                  <Star aria-hidden="true" className={`size-8 ${n <= picked ? 'fill-ink text-ink' : 'text-ink-secondary'}`} strokeWidth={1.6} />
                </button>
              ))}
            </div>
            <p data-testid="rating-word" className="mt-1 h-6 font-sans text-base font-medium text-ink">{RatingWords.starWord(picked)}</p>
            <p data-testid="rating-privacy" className="mt-3 flex w-full items-start gap-2.5 rounded-card bg-surface-muted px-3.5 py-3 text-left font-sans text-sm text-ink">
              <Lock aria-hidden="true" className="mt-0.5 size-4 flex-none text-ink-secondary" />
              <span>{RatingWords.privacy}</span>
            </p>
            {error && <p role="alert" className="mt-3 font-sans text-sm text-error-strong">{error}</p>}
            <div className="mt-4 grid w-full grid-cols-2 gap-3">
              <Button variant="ghost" onClick={later} disabled={busy}>{RatingWords.notNow}</Button>
              <Button
                variant="main"
                isLoading={sending === 'send'}
                disabled={busy || picked === 0}
                onClick={() => void run('send', (k) => ratingsService.set(asesor.uid, picked, k), 'rated')}
              >
                {RatingWords.send}
              </Button>
            </div>
          </>
        ) : (
          <>
            {error && <p role="alert" className="mt-3 font-sans text-sm text-error-strong">{error}</p>}
            <div className="mt-4 grid w-full grid-cols-2 gap-3">
              <Button
                variant="outline"
                isLoading={sending === 'no'}
                disabled={busy}
                onClick={() => void run('no', (k) => ratingsService.answer(asesor.uid, 'noFui', k), 'answered')}
              >
                {RatingWords.noWent}
              </Button>
              <Button variant="main" disabled={busy} onClick={() => setStars(true)}>{RatingWords.yesWent}</Button>
            </div>
            <Button
              variant="text"
              className="mt-3 font-medium underline"
              disabled={busy}
              onClick={() => void run('other', (k) => ratingsService.answer(asesor.uid, 'otraPersona', k), 'answered')}
            >
              {RatingWords.otherPerson}
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}

/**
 * Opens the ask for an asesor if she holds an open right to rate him. `open`
 * answers false when nothing was shown (no open invite, asesor unreadable): the
 * caller keeps its old behaviour. Render `element` once where the hook is used.
 */
export function useRatingWindow(onDone?: (r: RatingWindowResult) => void): {
  open: (asesorUid: string, opts?: { stars?: boolean }) => Promise<boolean>
  element: ReactNode
} {
  const [shown, setShown] = useState<{ asesor: RatedAsesor; invite: RatingInvite; stars: boolean } | null>(null)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const open = useCallback(async (asesorUid: string, opts?: { stars?: boolean }) => {
    try {
      const invite = await ratingsService.invite(asesorUid)
      if (!invite || !isInviteOpen(invite, new Date())) return false
      const { publicPagesService } = await import('@/app/features/companyPages/services/publicPagesService')
      const p = await publicPagesService.getProfile(asesorUid)
      if (!p || !alive.current) return false
      setShown({ asesor: { uid: asesorUid, name: p.name, photoKey: p.photoKey }, invite, stars: opts?.stars === true })
      return true
    } catch { return false }
  }, [])

  const element = shown ? (
    <RatingWindow
      asesor={shown.asesor}
      invite={shown.invite}
      startAtStars={shown.stars}
      onClose={(r) => { setShown(null); onDone?.(r) }}
    />
  ) : null
  return { open, element }
}
