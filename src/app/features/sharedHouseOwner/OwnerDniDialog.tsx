// PUB-41 — CONFIRMAR CON MI DNI: the owner's DNI check for the house (ACC-11 purpose owner_house, spec 20 §10b),
// opened from «Esperando tu DNI» in Mis propiedades (E22/E24) and right after publishing when she pressed CONTINUAR
// on D13. The same consent, QR and polling as NEG-44; when Didit approves, `ownerHouse` «confirm» publishes the
// offer and names her the house's owner — the server decides that from the approved check, never this screen.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import TextField from '@/app/components/ui/TextField'
import Checkbox from '@/app/components/ui/Checkbox'
import { InlineSpinner } from '@/app/components/ui/states'
import QrCode from '@/app/features/companyPages/components/QrCode'
import { useAuthStore } from '@/stores/authStore'
import { CONSENT_WORDS, FAIL_WORDS, PHONE_WORDS, REVIEW_WORDS } from '@/app/features/identityCheck/identityWords'
import { readCheck, screenFor, startOwnerHouseCheck } from '@/app/features/identityCheck/identityCheckService'
import { callOwnerHouse } from './ownerHouseService'
import { CONFIRM_IDENTITY_WORDS as ID, OWNER_DNI_WORDS as W } from './ownerWords'

type Step = 'consent' | 'phone' | 'done' | 'review' | 'fail' | 'late'
export const POLL_MS = 3000
const GIVE_UP_MS = 10 * 60 * 1000

export default function OwnerDniDialog({ open, listingId, houseId, onClose, onConfirmed }: {
  open: boolean
  listingId: string
  houseId: string | null
  onClose: () => void
  /** The server published her offer and named her the house's owner. */
  onConfirmed?: () => void
}) {
  const userName = useAuthStore((s) => s.user?.name?.trim() ?? '')
  const [step, setStep] = useState<Step>('consent')
  const [fullName, setFullName] = useState(userName)
  const [dni, setDni] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [link, setLink] = useState<{ checkId: string; url: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)

  useEffect(() => {
    if (!open) return
    setStep('consent'); setFullName(userName); setDni(''); setAgreed(false); setLink(null); setError(null); busy.current = false
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const canGo = !!houseId && agreed && dni.length === 8 && fullName.trim().length >= 3

  async function start() {
    if (busy.current || !houseId) return
    busy.current = true
    setError(null)
    const out = await startOwnerHouseCheck({ houseId, fullName: fullName.trim(), dni, agreed })
    busy.current = false
    // Her number is not kept once Didit has the session.
    if (out.ok) { setDni(''); setAgreed(false); setLink({ checkId: out.checkId, url: out.url }); setStep('phone'); return }
    if (out.already) { await finish(); return }
    setError(out.message)
  }

  // The check is approved: the server publishes the offer and names her the owner.
  async function finish() {
    const out = await callOwnerHouse('confirm', listingId)
    if (out.ok && out.state === 'confirmed') { setStep('done'); onConfirmed?.(); return }
    // Approved, but the house already has another confirmed owner (or the wait ended): a person looks.
    setStep(out.ok && out.state === 'review' ? 'review' : 'late')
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
      if (Date.now() - started >= GIVE_UP_MS) { setError(W.timeout); setLink(null); setStep('consent'); return }
      if (typeof document !== 'undefined' && document.hidden) { later(); return }
      const out = await readCheck(checkId)
      if (!live) return
      if (out.ok) {
        misses = 0
        const next = screenFor(out)
        if (next === 'ok') { void finish(); return }
        if (next === 'review') { setStep('review'); return }
        if (next === 'fail' || next === 'failFinal') { setStep('fail'); return }
      } else misses += 1
      later()
    }
    later()
    return () => { live = false; if (timer) clearTimeout(timer) }
  }, [step, checkId]) // eslint-disable-line react-hooks/exhaustive-deps

  const finished = step === 'done' || step === 'review' || step === 'fail' || step === 'late'

  return (
    <Modal isOpen={open} onClose={onClose} title={step === 'consent' || step === 'phone' ? ID.title : step === 'done' ? W.doneTitle : step === 'review' ? REVIEW_WORDS.title : step === 'late' ? W.lateTitle : FAIL_WORDS.title} placement="sheet" size="lg" grabber>
      {finished ? (
        <div className="mt-2 text-center">
          <p className="font-sans text-base text-ink">
            {step === 'done' ? W.doneBody : step === 'review' ? REVIEW_WORDS.body : step === 'late' ? W.lateBody : FAIL_WORDS.bodyNoReview}
          </p>
          <div className="mt-5 flex gap-3">
            {step === 'fail' && <Button variant="outline" className="grow" onClick={() => { setStep('consent'); setLink(null); setError(null) }}>{FAIL_WORDS.again}</Button>}
            <Button variant="main" className="grow" onClick={onClose}>{W.done}</Button>
          </div>
        </div>
      ) : step === 'consent' ? (
        <form noValidate onSubmit={(e) => { e.preventDefault(); if (canGo) void start() }}>
          <p className="font-sans text-sm text-ink-secondary">{ID.lead}</p>
          <h3 className="mt-4 font-serif text-[20px] font-normal leading-snug text-ink">{CONSENT_WORDS.title}</h3>
          <p className="mt-1 font-sans text-sm text-ink-secondary">{CONSENT_WORDS.lead}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px]">
            <TextField label={CONSENT_WORDS.nameLabel} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" maxLength={100} />
            <TextField label={CONSENT_WORDS.dniLabel} value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" autoComplete="off" placeholder={CONSENT_WORDS.dniPlaceholder} maxLength={8} />
          </div>
          <div className="mt-3 flex items-start gap-1 rounded-2xl bg-surface-muted px-3 py-3">
            <Checkbox hideLabel label={`${CONSENT_WORDS.box}${CONSENT_WORDS.boxLink}.`} checked={agreed} onChange={setAgreed} />
            <p className="font-sans text-[13.5px] leading-[19px] text-ink">
              {CONSENT_WORDS.box}
              <Link to="/privacy" target="_blank" className="font-medium text-secondary underline-offset-2 hover:underline">{CONSENT_WORDS.boxLink}</Link>.
            </p>
          </div>
          {error && <p role="alert" className="mt-3 text-[15px] leading-5 text-error-strong">{error}</p>}
          <div className="mt-4 grid grid-cols-[1fr_1.5fr] gap-3">
            <Button type="button" variant="ghost" onClick={onClose}>{CONSENT_WORDS.later}</Button>
            <Button type="submit" variant="main" disabled={!canGo}>{CONSENT_WORDS.go}</Button>
          </div>
        </form>
      ) : link ? (
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
          <div className="min-w-0">
            <h3 className="font-serif text-[20px] font-normal leading-snug text-ink">{PHONE_WORDS.title}</h3>
            <p className="mt-1 font-sans text-sm text-ink-secondary">{PHONE_WORDS.lead}</p>
            <p role="status" className="mt-2 flex items-center gap-2 font-sans text-sm text-ink"><InlineSpinner size={18} className="text-secondary" /> {PHONE_WORDS.waiting}</p>
            <button type="button" onClick={() => window.open(link.url, '_blank', 'noopener,noreferrer')} className="mt-2 min-h-11 cursor-pointer text-left font-sans text-[15px] font-medium text-secondary underline underline-offset-2">{PHONE_WORDS.useComputer}</button>
          </div>
          <div className="shrink-0 rounded-2xl bg-white p-3"><QrCode text={link.url} label={PHONE_WORDS.qrLabel} className="h-[150px] w-[150px]" /></div>
        </div>
      ) : null}
    </Modal>
  )
}
