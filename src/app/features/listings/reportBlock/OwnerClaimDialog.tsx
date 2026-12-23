// DISC-27 (w-report-mine, m-w-reportar-mine-ios) — «¿Es tu propiedad?»: she marks whom she authorised among
// everyone offering the house; the claim covers the rest (claimOwnProperty, LST-10). Then her identity is confirmed
// with the DNI check (ACC-11, purpose owner_takedown) and only then do the unmarked offers leave the pin — the
// server decides that, never this screen.
//
// Order differs from the drawing on purpose: the drawing puts the DNI first, but the server can only start the
// check for a claim she has already filed (it looks for her takedown report), so the marks come first and the DNI
// card unlocks once the claim is filed (missing-designs.md).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { ArrowLeft, House, ScanFace } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import TextField from '@/app/components/ui/TextField'
import Checkbox from '@/app/components/ui/Checkbox'
import { InlineSpinner } from '@/app/components/ui/states'
import QrCode from '@/app/features/companyPages/components/QrCode'
import { OffererAvatar } from '@/app/features/listings/detail/OfferersPanel'
import { useAuthStore } from '@/stores/authStore'
import { CONSENT_WORDS, PHONE_WORDS } from '@/app/features/identityCheck/identityWords'
import { readCheck, screenFor, startOwnerTakedownCheck } from '@/app/features/identityCheck/identityCheckService'
import { placeLines, usePhoneSharedHouses } from '@/app/features/sharedHouses/phoneSharedHouses'
import { claimOwnProperty, type ClaimIdentity } from './ownerClaimService'
import { OWNER_CLAIM_WORDS as W, type WhomOption } from './reportWhomWords'

type Step = 'mark' | 'sending' | 'dni' | 'consent' | 'phone' | 'done' | 'review' | 'wait'
export const POLL_MS = 3000
const GIVE_UP_MS = 10 * 60 * 1000
const lineOf = (o: WhomOption) => (o.offerer.kind === 'asesor' ? 'Asesor' : null)

export default function OwnerClaimDialog({
  open, listingId, place, photoUrl = null, options, onClose,
}: {
  open: boolean
  /** The listing she is on: the claim and the DNI check are about it. */
  listingId: string
  /** «Casa en Los Ejidos · Calle Los Robles» */
  place: string | null
  /** The house's photo for the phone page's card (m-w-reportar-mine-ios). */
  photoUrl?: string | null
  /** Everyone who offers the house except her own offers. */
  options: WhomOption[]
  onClose: () => void
}) {
  const userName = useAuthStore((s) => s.user?.name?.trim() ?? '')
  const [step, setStep] = useState<Step>('mark')
  const [marked, setMarked] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [fullName, setFullName] = useState(userName)
  const [dni, setDni] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [link, setLink] = useState<{ checkId: string; url: string } | null>(null)
  const busy = useRef(false)
  // The offers her screen listed when she filed the claim; the claim said again after the DNI check repeats exactly these.
  const shown = useRef<string[]>([])

  useEffect(() => {
    if (!open) return
    setStep('mark'); setMarked(new Set()); setError(null); setDni(''); setAgreed(false); setLink(null); setFullName(userName)
    busy.current = false; shown.current = []
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // VAR-13 (m-w-reportar-mine-ios): on a phone this is one page — back arrow, the house's card, the same steps.
  const page = usePhoneSharedHouses()
  const lock = step === 'sending'
  useEffect(() => {
    if (!open || !page) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !lock) onClose() }
    document.addEventListener('keydown', onKey)
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = was }
  }, [open, page, lock]) // eslint-disable-line react-hooks/exhaustive-deps

  const one = options.length === 1
  const allMarked = options.length > 0 && marked.size === options.length
  const authorised = options.filter((o) => marked.has(o.listingId)).map((o) => o.listingId)
  const locked = step !== 'mark' && step !== 'sending'

  const after = (identity: ClaimIdentity) => {
    if (identity === 'confirmed') setStep('done')
    else if (identity === 'review') setStep('review')
    else setStep('dni')
  }

  async function submit() {
    if (busy.current || allMarked || options.length === 0) return
    busy.current = true
    setStep('sending'); setError(null)
    shown.current = options.map((o) => o.listingId)
    const out = await claimOwnProperty({ listingId, authorised, shown: shown.current })
    busy.current = false
    if (!out.ok) { setError(out.message); setStep('mark'); return }
    after(out.identity)
  }

  async function startCheck() {
    if (busy.current) return
    busy.current = true
    setError(null)
    const out = await startOwnerTakedownCheck({ listingId, fullName: fullName.trim(), dni, agreed })
    busy.current = false
    // Her number is not kept once Didit has the session.
    if (out.ok) { setDni(''); setAgreed(false); setLink({ checkId: out.checkId, url: out.url }); setStep('phone'); return }
    if (out.already) { await finish(); return }
    setError(out.message)
  }

  // The check is approved: say the claim again so the offers move now instead of at the next hourly run.
  async function finish() {
    const out = await claimOwnProperty({ listingId, authorised, shown: shown.current })
    setStep(out.ok && out.identity === 'confirmed' ? 'done' : out.ok && out.identity === 'review' ? 'review' : 'wait')
  }

  const checkId = link?.checkId
  useEffect(() => {
    if (step !== 'phone' || !checkId) return
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const started = Date.now()
    let misses = 0
    const later = () => { timer = setTimeout(() => { void ask() }, POLL_MS * 2 ** Math.min(misses, 3)) }
    const ask = async () => {
      if (Date.now() - started >= GIVE_UP_MS) { setError('No pudimos confirmar que eres tú. Inténtalo de nuevo.'); setStep('dni'); return }
      if (typeof document !== 'undefined' && document.hidden) { later(); return }
      const out = await readCheck(checkId)
      if (!live) return
      if (out.ok) {
        misses = 0
        const next = screenFor(out)
        if (next === 'ok') { void finish(); return }
        if (next === 'review') { setStep('wait'); return }
        if (next === 'fail' || next === 'failFinal') { setError('No pudimos confirmar que eres tú. Prueba de nuevo con buena luz y tu DNI sin reflejos.'); setLink(null); setStep('dni'); return }
      } else misses += 1
      later()
    }
    later()
    return () => { live = false; if (timer) clearTimeout(timer) }
  }, [step, checkId]) // eslint-disable-line react-hooks/exhaustive-deps

  const finished = step === 'done' || step === 'review' || step === 'wait'
  const canConsent = agreed && dni.length === 8 && fullName.trim().length >= 3

  const body = (
    <>

      {finished ? (
        <div className="mt-4 text-center">
          {step === 'review' ? (
            <p className="font-sans text-base text-ink">{W.review}</p>
          ) : (
            <>
              <h2 className="font-serif text-[22px] font-normal leading-snug text-ink">{step === 'done' ? W.doneTitle : W.waitBody}</h2>
              {step === 'done' && <p className="mt-2 font-sans text-base text-ink-secondary">{W.doneBody}</p>}
            </>
          )}
          <Button variant="main" className="mt-5 w-full" onClick={onClose}>{W.done}</Button>
        </div>
      ) : (
        <>
          <div className={locked ? 'opacity-55' : ''}>
            <p className="mt-4 font-sans text-base font-medium text-ink">1. {W.mark(options.length)}</p>
            <ul className="mt-1.5">
              {options.map((o, k) => (
                <li key={o.listingId} className={`flex items-center gap-3 py-2.5 ${k ? 'border-t border-border' : ''}`}>
                  <OffererAvatar offerer={o.offerer} size={36} />
                  <div className="min-w-0 grow">
                    <p className="truncate font-sans text-[15px] font-medium text-ink">{o.label}</p>
                    {lineOf(o) && <p className="font-sans text-sm text-ink-secondary">{lineOf(o)}</p>}
                  </div>
                  <span className="shrink-0 font-sans text-sm text-ink">{W.authorised}</span>
                  <Checkbox
                    hideLabel
                    label={`${W.authorised}: ${o.label}`}
                    checked={marked.has(o.listingId)}
                    onChange={(on) => { if (locked) return; setMarked((m) => { const n = new Set(m); if (on) n.add(o.listingId); else n.delete(o.listingId); return n }) }}
                  />
                </li>
              ))}
            </ul>
            <p className="mt-2.5 font-sans text-sm text-ink-secondary">{one ? W.noticeOne : W.notice}</p>
          </div>

          {error && <p role="alert" className="mt-3 text-[15px] leading-5 text-error-strong">{error}</p>}

          {!locked && (
            <div className="mt-4 flex gap-3">
              {!page && <Button variant="outline" className="grow" onClick={onClose} disabled={step === 'sending'}>{W.cancel}</Button>}
              <Button variant="main" className="grow" disabled={allMarked || options.length === 0 || step === 'sending'} isLoading={step === 'sending'} onClick={() => void submit()}>
                {one ? W.submitOne : W.submit}
              </Button>
            </div>
          )}

          <div className={`mt-5 rounded-2xl bg-green-soft p-4 inset-ring-2 inset-ring-secondary ${locked ? '' : 'opacity-55'}`} aria-disabled={!locked}>
            <div className="flex items-start gap-3">
              <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white"><ScanFace className="h-5 w-5" /></span>
              <div className="min-w-0 grow">
                <p className="font-sans text-base font-medium text-ink">2. {W.dniTitle}</p>
                <p className="font-sans text-sm text-ink-secondary">{W.dniLine}</p>
              </div>
            </div>
            {step === 'dni' && (
              <div className="mt-3 flex justify-end">
                <Button variant="main" size="sm" onClick={() => setStep('consent')}>{W.dniButton}</Button>
              </div>
            )}
            {step === 'consent' && (
              <form className="mt-3" noValidate onSubmit={(e) => { e.preventDefault(); if (canConsent) void startCheck() }}>
                <h3 className="font-serif text-[20px] font-normal leading-snug text-ink">{CONSENT_WORDS.title}</h3>
                <p className="mt-1 font-sans text-sm text-ink-secondary">{CONSENT_WORDS.lead}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px]">
                  <TextField label={CONSENT_WORDS.nameLabel} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" maxLength={100} />
                  <TextField label={CONSENT_WORDS.dniLabel} value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" autoComplete="off" placeholder={CONSENT_WORDS.dniPlaceholder} maxLength={8} />
                </div>
                <div className="mt-3 flex items-start gap-1 rounded-2xl bg-white px-3 py-3">
                  <Checkbox hideLabel label={`${CONSENT_WORDS.box}${CONSENT_WORDS.boxLink}.`} checked={agreed} onChange={setAgreed} />
                  <p className="font-sans text-[13.5px] leading-[19px] text-ink">
                    {CONSENT_WORDS.box}
                    <Link to="/privacy" target="_blank" className="font-medium text-secondary underline-offset-2 hover:underline">{CONSENT_WORDS.boxLink}</Link>.
                  </p>
                </div>
                <div className="mt-3 flex justify-end">
                  <Button type="submit" variant="main" size="sm" disabled={!canConsent}>{CONSENT_WORDS.go}</Button>
                </div>
              </form>
            )}
            {step === 'phone' && link && (
              <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
                <div className="min-w-0">
                  <h3 className="font-serif text-[20px] font-normal leading-snug text-ink">{PHONE_WORDS.title}</h3>
                  <p className="mt-1 font-sans text-sm text-ink-secondary">{PHONE_WORDS.lead}</p>
                  <p role="status" className="mt-2 flex items-center gap-2 font-sans text-sm text-ink"><InlineSpinner size={18} className="text-secondary" /> {PHONE_WORDS.waiting}</p>
                  <button type="button" onClick={() => window.open(link.url, '_blank', 'noopener,noreferrer')} className="mt-2 min-h-11 cursor-pointer text-left font-sans text-[15px] font-medium text-secondary underline underline-offset-2">{PHONE_WORDS.useComputer}</button>
                </div>
                <div className="shrink-0 rounded-2xl bg-white p-3"><QrCode text={link.url} label={PHONE_WORDS.qrLabel} className="h-[150px] w-[150px]" /></div>
              </div>
            )}
          </div>
        </>
      )}
    </>
  )

  if (page) {
    if (!open) return null
    const lines = placeLines(place)
    return createPortal(
      <div role="dialog" aria-modal="true" aria-labelledby="owner-claim-page-title" data-owner-claim-page="" className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-cream">
        <header className="sticky top-0 z-10 grid h-14 flex-none grid-cols-[44px_1fr_44px] items-center bg-cream px-2">
          <button type="button" aria-label="Atrás" disabled={lock} onClick={onClose} className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-cream-strong disabled:opacity-50">
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </button>
          <h1 id="owner-claim-page-title" className="text-center font-sans text-base font-medium text-ink">{W.title}</h1>
        </header>
        <div className="mx-auto w-full max-w-md flex-1 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pt-2">
          {lines && (
            <div className="flex items-center gap-3 rounded-2xl bg-white p-2.5 shadow-card">
              <span aria-hidden="true" className="flex size-12 flex-none items-center justify-center overflow-hidden rounded-xl bg-green-soft text-secondary">
                {photoUrl ? <img src={photoUrl} alt="" className="h-full w-full object-cover" /> : <House className="h-5 w-5" />}
              </span>
              <div className="min-w-0">
                <p className="truncate font-sans text-[15px] font-medium text-ink">{lines.title}</p>
                {lines.sub && <p className="truncate font-sans text-sm text-ink-secondary">{lines.sub}</p>}
              </div>
            </div>
          )}
          {body}
        </div>
      </div>,
      document.body,
    )
  }

  return (
    <Modal isOpen={open} onClose={() => { if (step !== 'sending') onClose() }} title={W.title} placement="sheet" size="lg" grabber>
      {place && <p className="-mt-2 font-sans text-sm text-ink-secondary">{place}</p>}
      {body}
    </Modal>
  )
}
