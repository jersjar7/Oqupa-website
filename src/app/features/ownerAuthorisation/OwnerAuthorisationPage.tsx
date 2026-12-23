// LST-10b — the page the «Necesitamos la autorización del dueño» email opens (oqupa.com/autorizacion/{listingId};
// Batch D2: Z41–Z42, Z47–Z49, Z55 and the phone widths). The publisher sends the owner's written authorisation as a
// PDF or a photo; it goes to private Firebase Storage and only the team (Moderar) reads it. The server decides who
// may open the page and says `missing` for everyone else, so this page never tells a stranger anything.
// Behind the server switch `ownerAuthorisation` (off: the same «No encontramos esto»).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CircleCheck, FileText, FileUp, Hourglass, Lock, SearchX } from 'lucide-react'
import { Spinner } from '@/app/components/ui'
import ErrorLine from '@/app/components/ui/ErrorLine'
import Header from '@/components/layout/Header'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { setPrivatePage } from '@/lib/analyticsSuppression'
import { card as cardPhoto } from '@/lib/imageUrl'
import { AUTHORISATION_ACCEPT } from '@/app/features/listings/authorisation/listingAuthorisation'
import { useAuthStore } from '@/stores/authStore'
import { AUTH_WORDS as W, fileSub, sentDay, sentWhen } from './ownerAuthorisationWords'
import {
  fileKind, fileProblem, readPage, submitFile, uploadFile,
  type PageHouse, type PageState,
} from './ownerAuthorisationService'

const PRIMARY = 'flex min-h-[52px] w-full items-center justify-center rounded-full bg-secondary px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d'
const DISABLED = 'flex min-h-[52px] w-full cursor-not-allowed items-center justify-center rounded-full bg-[#E4E9E6] px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-ink-tertiary'
const OUTLINE = 'inline-flex min-h-[46px] items-center justify-center rounded-full bg-white px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft'

export default function OwnerAuthorisationPage() {
  const { listingId = '' } = useParams()
  useDocumentMeta({ title: 'Autorización del dueño - Oqupa', description: 'Envía la autorización del dueño.', url: 'https://oqupa.com/autorizacion' })
  useEffect(() => { setPrivatePage(true); return () => setPrivatePage(false) }, [])
  const [state, setState] = useState<PageState | null | 'loading'>('loading')

  const load = useCallback(async () => {
    const out = await readPage(listingId)
    setState(out)
    return out
  }, [listingId])
  useEffect(() => { void load() }, [load])

  return (
    <div className="min-h-screen bg-cream">
      <div className="max-md:hidden"><Header variant="minimal" isScrolled /></div>
      <FlowHead />
      <main className="mx-auto flex w-full justify-center px-4 pb-16 pt-5 md:pb-20 md:pt-[116px]">
        <div className="w-full max-w-[600px] rounded-[24px] bg-white px-5 py-6 shadow-light md:px-9 md:py-8">
          {state === 'loading' && <div className="flex min-h-[280px] items-center justify-center"><Spinner size="lg" /></div>}
          {state === null && <Unreadable onRetry={() => { setState('loading'); void load() }} />}
          {state && state !== 'loading' && state.status === 'missing' && <Missing />}
          {state && state !== 'loading' && state.status === 'already' && <Already house={state} />}
          {state && state !== 'loading' && state.status === 'sent' && <Sent s={state} />}
          {state && state !== 'loading' && state.status === 'ready' && (
            <Form key={listingId} listingId={listingId} page={state} reload={load} onSent={(s) => setState(s)} />
          )}
        </div>
      </main>
    </div>
  )
}

/** Phone width: the drawn flow head — back arrow and the page's name. */
function FlowHead() {
  return (
    <header className="sticky top-0 z-30 flex h-[52px] items-center bg-cream pl-1.5 pr-3 md:hidden" data-testid="flow-head">
      <Link to="/app/listings" aria-label="Volver" className="flex size-11 items-center justify-center rounded-full text-ink"><ArrowLeft aria-hidden="true" className="h-[22px] w-[22px]" /></Link>
      <span className="flex-1 pr-11 text-center font-sans text-[16.5px] font-medium text-ink">Autorización</span>
    </header>
  )
}

const Bubble = ({ children, size = 'lg' }: { children: ReactNode; size?: 'lg' | 'md' }) => (
  <span className={`mx-auto flex items-center justify-center rounded-full bg-green-soft ${size === 'lg' ? 'size-[68px] max-md:size-[60px]' : 'size-14'}`}>{children}</span>
)

function Missing() {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center gap-2.5 text-center" data-testid="aut-missing">
      <Bubble size="md"><SearchX aria-hidden="true" className="h-7 w-7 text-secondary" strokeWidth={1.8} /></Bubble>
      <h1 className="font-sans text-[19px] font-medium text-ink">{W.missingTitle}</h1>
      <p className="text-[15px] leading-5 text-ink-secondary">{W.missingLine}</p>
    </div>
  )
}

function Already({ house }: { house: PageHouse }) {
  void house
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center gap-2 px-2 text-center" data-testid="aut-already">
      <Bubble size="md"><Hourglass aria-hidden="true" className="h-7 w-7 text-secondary" strokeWidth={1.8} /></Bubble>
      <h1 className="font-sans text-[19px] font-medium text-ink">{W.alreadyTitle}</h1>
      <p className="text-[15px] leading-5 text-ink">{W.alreadyLine}</p>
    </div>
  )
}

function Unreadable({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-center">
      <ErrorLine>{W.failed}</ErrorLine>
      <button type="button" className={OUTLINE} onClick={onRetry}>Reintentar</button>
    </div>
  )
}

/** The house's card: photo, name, where, and a badge. */
function House({ h, badge, tone, phoneSub }: { h: PageHouse; badge: string; tone: 'neutral' | 'warn'; phoneSub?: string }) {
  const photo = h.photoKey ? cardPhoto(h.photoKey) : null
  return (
    <div className="mt-4 flex items-center gap-3 rounded-[14px] bg-surface-muted px-3 py-2.5 md:gap-3.5 md:px-3.5" data-testid="aut-house">
      <span className="h-[46px] w-14 flex-none overflow-hidden rounded-[9px] bg-surface-strong md:h-14 md:w-[72px] md:rounded-[10px]">
        {photo && <img src={photo} alt="" className="h-full w-full object-cover" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-medium text-ink max-md:[overflow-wrap:anywhere] md:truncate md:text-base">{h.title}</span>
        <span className="block text-[12.5px] text-ink-secondary max-md:[overflow-wrap:anywhere] md:truncate md:text-sm">
          <span className="md:hidden">{phoneSub ?? h.address ?? ''}</span>
          <span className="max-md:hidden">{h.address ?? ''}</span>
        </span>
      </span>
      {/* The phone's «Casa en …» card carries no badge before sending: its second line says it (m-w-z-aut-subir). */}
      <span className={`flex-none rounded-full px-2.5 py-1 font-sans text-xs font-medium ${tone === 'warn' ? 'bg-accent/40 text-ink' : 'bg-white text-ink-secondary max-md:hidden'}`}>{badge}</span>
    </div>
  )
}

function Sent({ s }: { s: Extract<PageState, { status: 'sent' }> }) {
  return (
    <div data-testid="aut-sent">
      <div className="flex flex-col items-center gap-2 text-center">
        <Bubble><CircleCheck aria-hidden="true" className="h-8 w-8 text-secondary" strokeWidth={2} /></Bubble>
        <h1 className="font-serif text-[25px] font-normal leading-[30px] text-ink md:text-[30px] md:leading-9">{W.sentTitle}</h1>
        <p className="max-w-[420px] text-[15px] leading-[22px] text-ink-secondary max-md:text-sm max-md:text-ink">{W.sentLine}</p>
      </div>
      <House h={s} badge={W.badgeReview} tone="warn" phoneSub={s.sentAt ? `Enviada el ${sentDay(s.sentAt)}` : undefined} />
      <dl className="mt-3.5 max-md:hidden">
        {s.sentAt !== null && <Row k={W.sentAt} v={sentWhen(s.sentAt)} />}
        <Row k={W.sentFile} v={s.name} />
      </dl>
      <Link to="/app/listings" className={`${PRIMARY} mt-4 md:mt-[18px]`}>{W.goProperties}</Link>
    </div>
  )
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex gap-4 border-t border-border py-2.5">
    <dt className="w-[110px] flex-none text-sm text-ink-secondary">{k}</dt>
    <dd className="min-w-0 text-[15px] font-medium text-ink [overflow-wrap:anywhere]">{v}</dd>
  </div>
)

type Picked = { file: File; problem: 'wrong-type' | 'too-big' | 'empty' | null }

function Form({ listingId, page, reload, onSent }: {
  listingId: string
  page: Extract<PageState, { status: 'ready' }>
  reload: () => Promise<PageState | null>
  onSent: (s: PageState) => void
}) {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? '')
  const input = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The slot of the last upload that reached Storage: a retry after «No pudimos enviarla» only tells the server again.
  const stored = useRef<{ slot: number; file: File } | null>(null)
  const busy = useRef(false)

  const choose = (file: File | undefined) => {
    if (!file) return
    stored.current = null
    setError(null)
    setPicked({ file, problem: fileProblem(file) })
  }
  const clear = () => { stored.current = null; setError(null); setPicked(null); if (input.current) input.current.value = '' }

  const blocked = !picked || picked.problem !== null
  const send = async () => {
    if (!picked || picked.problem || busy.current || !uid) return
    busy.current = true
    setSending(true)
    setError(null)
    let slot = page.slot
    try {
      if (stored.current && stored.current.file === picked.file) {
        slot = stored.current.slot
      } else {
        if (slot === null) throw new Error('no slot')
        await uploadFile({ listingId, uid, slot, file: picked.file })
        stored.current = { slot, file: picked.file }
      }
      const out = await submitFile({ listingId, slot, name: picked.file.name })
      if (out.ok && 'already' in out) { const n = await reload(); if (n) onSent(n); return }
      if (out.ok) {
        // Read it back: the page then shows exactly what the server recorded.
        const n = await reload()
        if (n) { onSent(n); return }
        setError(W.failed)
        return
      }
      // The server judged the file by its bytes and deleted it: she must choose another.
      if (out.message !== W.failed) { stored.current = null; setPicked({ file: picked.file, problem: out.message === W.tooBig ? 'too-big' : 'wrong-type' }); return }
      setError(out.message)
    } catch {
      // The upload never finished: the next try takes the next free slot the server knows of.
      stored.current = null
      await reload()
      setError(W.failed)
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  const removed = page.removed
  const problemLine = picked?.problem === 'wrong-type' ? W.badType : picked?.problem === 'too-big' ? W.tooBig : null
  return (
    <div data-testid="aut-form">
      {removed ? (
        <>
          {/* Z55 «Después de retirar la publicación»: a small title, one line and the box — no label, no house card. */}
          <h1 className="font-sans text-xl font-medium leading-7 text-ink">{W.removedTitle}</h1>
          <p className="mt-1 text-[15px] leading-[22px] text-ink">{W.removedLine}</p>
        </>
      ) : (
        <>
          <p className="font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary">{W.label}</p>
          <h1 className="mt-2 font-serif text-[25px] font-normal leading-[30px] text-ink md:text-[32px] md:leading-[38px]">{W.title}</h1>
          <p className="mt-1.5 text-[15px] leading-[22px] text-ink md:text-base md:leading-6">{W.intro(page.placeDe)}</p>
          <House h={page} badge={W.badgeHidden} tone="neutral" phoneSub={W.phoneSub} />
        </>
      )}

      {!removed && <p className="mt-5 font-sans text-sm font-medium uppercase tracking-wide text-ink-secondary md:mt-[22px]">{W.document}</p>}
      <input
        ref={input}
        type="file"
        accept={AUTHORISATION_ACCEPT}
        className="sr-only"
        data-testid="aut-input"
        aria-label={W.dropTitle}
        tabIndex={-1}
        onChange={(e) => choose(e.target.files?.[0])}
      />

      {picked && picked.problem !== 'wrong-type' ? (
        <>
          <div
            className={`mt-2 flex items-center gap-3.5 rounded-2xl bg-white px-4 py-3.5 ${picked.problem ? 'inset-ring-[1.5px] inset-ring-error' : 'inset-ring-[1.5px] inset-ring-[#CFD9D4]'}`}
            data-testid="aut-file"
          >
            <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-green-soft"><FileText aria-hidden="true" className="h-[22px] w-[22px] text-secondary" strokeWidth={1.9} /></span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[15.5px] font-medium text-ink [overflow-wrap:anywhere]">{picked.file.name}</span>
              <span className="block text-sm text-ink-secondary">{fileSub(fileKind(picked.file), picked.file.size, picked.problem === 'too-big')}</span>
            </span>
            <button type="button" onClick={clear} disabled={sending} className="min-h-11 min-w-11 flex-none px-1 font-sans text-[14.5px] font-medium text-secondary disabled:opacity-50">{W.remove}</button>
          </div>
          {problemLine && <ErrorLine className="mt-2">{problemLine}</ErrorLine>}
        </>
      ) : (
        <>
          <div className={`${removed ? 'mt-3' : 'mt-2'} rounded-2xl border-[1.5px] border-dashed bg-white px-5 py-6 text-center max-md:p-4 ${problemLine ? 'border-error-strong' : 'border-[#9DB5AB]'}`}>
            <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-green-soft max-md:hidden"><FileUp aria-hidden="true" className="h-[26px] w-[26px] text-secondary" strokeWidth={1.9} /></span>
            <p className="font-medium text-ink max-md:text-base md:mt-2.5 md:text-[17px]">{W.dropTitle}</p>
            <p className="mt-0.5 text-sm text-ink-secondary max-md:text-[13px]">{W.dropHint}</p>
            <button type="button" onClick={() => input.current?.click()} className={`${OUTLINE} mt-3.5 max-md:mt-2.5 max-md:w-full md:mx-auto`}>{W.choose}</button>
          </div>
          {problemLine && <ErrorLine className="mt-2">{problemLine}</ErrorLine>}
        </>
      )}

      {error && <ErrorLine className="mt-2">{error}</ErrorLine>}

      {blocked ? (
        <button type="button" disabled className={`${DISABLED} mt-[18px] max-md:mt-3 max-md:min-h-12`}>{W.send}</button>
      ) : (
        <button type="button" onClick={() => void send()} disabled={sending} className={`${PRIMARY} mt-[18px] max-md:mt-3 max-md:min-h-12 disabled:opacity-70`}>{sending ? W.sending : W.send}</button>
      )}

      <p className="mt-3 flex items-start gap-2 text-sm text-ink-secondary max-md:text-[13px] max-md:leading-[18px]"><Lock aria-hidden="true" className="mt-0.5 h-[15px] w-[15px] flex-none" strokeWidth={2} />{W.privateLine}</p>
      {/* Not after the withdrawal: it has already happened. */}
      {!removed && <p className="mt-1.5 text-sm text-ink max-md:text-[13px] max-md:leading-[18px]">{W.noneLine}</p>}
    </div>
  )
}
