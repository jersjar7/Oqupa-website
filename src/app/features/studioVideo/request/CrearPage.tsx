// STU-WEB-REQ — Estudio IA › Crear (concept w-ea-crear computer, m-w-ea-crear phone; Paso 1 of the storyboard). She picks the
// property, asks for «Video para Instagram» and taps CREAR. Nothing is reserved or charged here. The first time, the AI
// permission comes first (ConsentDialog); then the photo check starts on «Revisamos tus fotos». The same page opens with a property
// already attached from «Crear con IA» inside a property: /app/estudio?propiedad=<listingId> (concept w-ea-listing's picked state).
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowUp, Home, X } from 'lucide-react'
import Button from '@/app/components/ui/Button'
import ErrorLine from '@/app/components/ui/ErrorLine'
import { FOCUS_RING } from '@/app/components/ui/states'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { readCatalog } from '@/app/features/studioCredits/studioCreditsService'
import ConsentDialog from './ConsentDialog'
import EstudioTabs from './EstudioTabs'
import PropertyPicker from './PropertyPicker'
import { loadVideoListing, type VideoListing } from './videoListings'
import { readConsent, requestVideo, setConsent } from '../studioVideoApi'
import { CREAR, refusalWords } from './videoWords'
import type { VideoAccess } from './videoAccess'

const PAGE = 'mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8'
const CHIP = `inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-white px-4 font-sans text-[15px] font-medium text-ink shadow-light hover:bg-green-soft ${FOCUS_RING}`

export default function CrearPage({ access }: { access: Extract<VideoAccess, { status: 'on' }> }) {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const attached = params.get('propiedad')
  const [listing, setListing] = useState<VideoListing | null>(null)
  const [text, setText] = useState('')
  const [pickOpen, setPickOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [consentOpen, setConsentOpen] = useState(false)
  const [consentBusy, setConsentBusy] = useState(false)
  const [consentError, setConsentError] = useState<string | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const key = useRef<{ listing: string; key: string } | null>(null)
  const ctx = { accountKey: access.accountKey, uid: access.uid }

  // «Crear con IA» inside a property: the property comes attached.
  useEffect(() => {
    if (!attached) return
    let stopped = false
    void loadVideoListing(attached).then((l) => { if (!stopped && l) setListing(l) }, () => {})
    return () => { stopped = true }
  }, [attached])
  // TU SALDO, when the server shows it to her (best effort: a refusal just hides it).
  useEffect(() => {
    let stopped = false
    void readCatalog(access.accountKey).then((r) => { if (!stopped && r.ok && r.balance) setBalance(r.balance.total) }, () => {})
    return () => { stopped = true }
  }, [access.accountKey])

  /** One request key per property: a double tap, or a retry after a lost answer, is the same request. */
  const requestKey = (listingId: string): string => {
    if (!key.current || key.current.listing !== listingId) key.current = { listing: listingId, key: newIdempotencyKey() }
    return key.current.key
  }

  async function start() {
    if (!listing) { setError(CREAR.needProperty); return }
    setBusy(true)
    setError(null)
    const consent = await readConsent(ctx)
    if (!consent.ok) { setBusy(false); setError(refusalWords(consent.code)); return }
    if (!consent.granted) { setBusy(false); setConsentOpen(true); return }
    await ask(listing)
  }
  async function ask(l: VideoListing) {
    const out = await requestVideo(ctx, { listingId: l.id }, requestKey(l.id))
    if (!out.ok) {
      key.current = null
      setBusy(false)
      if (out.code === 'consent_required') { setConsentOpen(true); return }
      setError(refusalWords(out.code))
      return
    }
    nav(`/app/estudio/video/${out.requestId}`)
  }
  async function authorize() {
    setConsentBusy(true)
    setConsentError(null)
    const out = await setConsent(ctx, true)
    setConsentBusy(false)
    if (!out.ok || !out.granted) { setConsentError(refusalWords(out.ok ? 'error' : out.code)); return }
    setConsentOpen(false)
    setBusy(true)
    if (listing) await ask(listing)
    else setBusy(false)
  }

  return (
    <div className={PAGE}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <EstudioTabs current="crear" />
        {balance !== null && (
          <p className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 font-sans text-sm shadow-light">
            <span className="text-[11px] font-medium uppercase tracking-[1px] text-ink-secondary">{CREAR.balance}</span>
            <span className="font-bold text-ink">{balance}</span>
            <span className="text-ink-secondary">{CREAR.credits}</span>
          </p>
        )}
      </div>

      <h1 className="mt-8 text-center font-serif text-[28px] font-normal leading-9 text-ink sm:text-[34px] sm:leading-[42px]">{CREAR.title}</h1>

      <form
        className="mx-auto mt-6 max-w-[660px] rounded-[24px] bg-white p-4 shadow-light sm:p-5"
        onSubmit={(e) => { e.preventDefault(); void start() }}
      >
        <label htmlFor="estudio-texto" className="sr-only">{CREAR.title}</label>
        <textarea
          id="estudio-texto"
          value={text}
          maxLength={200}
          rows={2}
          onChange={(e) => setText(e.target.value)}
          placeholder={CREAR.placeholder}
          className="w-full resize-none rounded-lg bg-transparent font-sans text-lg leading-7 text-ink outline-none placeholder:text-ink-tertiary"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {listing ? (
            <span className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full bg-green-soft pl-4 pr-2 font-sans text-[15px] font-medium text-green-d" data-testid="chosen">
              <Home aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate">{listing.title}</span>
              <button type="button" aria-label={CREAR.changeProperty} onClick={() => setPickOpen(true)} className={`inline-flex size-9 cursor-pointer items-center justify-center rounded-full hover:bg-green-soft2 ${FOCUS_RING}`}><X aria-hidden="true" className="h-4 w-4" /></button>
            </span>
          ) : (
            <button type="button" onClick={() => setPickOpen(true)} className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 font-sans text-[15px] font-medium text-ink inset-ring-[1.5px] inset-ring-separator hover:bg-green-soft ${FOCUS_RING}`}>
              <Home aria-hidden="true" className="h-[18px] w-[18px]" />{CREAR.pickProperty}
            </button>
          )}
          <Button type="submit" variant="main" size="sm" className="ml-auto" isLoading={busy}>
            {!busy && <ArrowUp aria-hidden="true" className="h-[18px] w-[18px]" />}
            {CREAR.create}
          </Button>
        </div>
        {error && <ErrorLine className="mt-3">{error}</ErrorLine>}
      </form>

      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" className={CHIP} onClick={() => setText(CREAR.chipVideoText)}>{CREAR.chipVideo}</button>
      </div>

      <PropertyPicker open={pickOpen} uid={access.uid} inmId={access.company?.inmId ?? null} onClose={() => setPickOpen(false)} onPick={(l) => { setListing(l); setError(null); setPickOpen(false) }} />
      <ConsentDialog open={consentOpen} busy={consentBusy} error={consentError} onAuthorize={() => void authorize()} onNotNow={() => { setConsentOpen(false); setConsentError(null); setBusy(false) }} />
    </div>
  )
}
