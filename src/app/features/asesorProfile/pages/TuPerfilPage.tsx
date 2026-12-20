// PRO-16 — «Tu perfil y QR» for an independent asesor (concept F49 w-editagent,
// F54, F55 w-editagent-error; phone L94, L99, L100): his photo, his name as on
// his DNI in four fields, «Sobre mí» (optional, 300 letters), the districts he
// works in, his MVCS number (read only), «Así te verán» and his QR.
//
// GUARDAR saves what changed: «Sobre mí» first, through the server
// (`saveAsesorAbout`; ADR-099 #5), then — only if that went through — the name
// and districts on his account, as the app does (PRO-01, PRO-01b). A text with
// a phone, an email, a link or an «@» is refused: the box keeps his text and
// turns red with the drawn line, Guardar stays on, nothing else is saved (not
// even the name), and «Así te verán» keeps what was saved before.
// Behind `webAsesorProfile` (asesorProfileSwitch.ts); the page checks it again.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { BadgeCheck, Download, Eye, MapPin } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import Avatar from '@/app/components/ui/Avatar'
import BackLink from '@/app/components/ui/BackLink'
import Button from '@/app/components/ui/Button'
import Checkbox from '@/app/components/ui/Checkbox'
import ErrorLine from '@/app/components/ui/ErrorLine'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { ToastProvider, useToast } from '@/app/components/ui/Toast'
import { FOCUS_RING } from '@/app/components/ui/states'
import { copyText } from '@/app/features/share/shareKit'
import { profilePhoto } from '@/lib/imageUrl'
import { normalizePersonName } from '@/lib/personName'
import { useDistrictNames } from '@/app/features/inmobiliaria/lib/officialDistricts'
import NationalDistrictPicker from '@/app/features/inmobiliaria/components/NationalDistrictPicker'
import ProfilePhotoEditor from '@/app/features/profilePhoto/ProfilePhotoEditor'
import { createProfilePhotoGateway } from '@/app/features/profilePhoto/profilePhotoService'
import { ownPhotoRef, useProfilePhotoSwitch } from '@/app/features/profilePhoto/profilePhotoSwitch'
import QrCode from '@/app/features/companyPages/components/QrCode'
import { asesorPath, siteOrigin, type AsesorProfile } from '@/app/features/companyPages/lib/publicPages'
import { publicPagesService } from '@/app/features/companyPages/services/publicPagesService'
import type { NameParts, NamePart } from '@/app/features/entrar/emailSignUp'
import { useAboutOn, useAsesorProfileAccess } from '../asesorProfileSwitch'
import {
  ABOUT_MAX, W, aboutLength, clampAbout, joinName, maskedPhone, normalizeAbout, profileNameErrors, splitName,
} from '../lib/asesorProfileLib'
import { downloadQrPng } from '../lib/downloadQr'
import { saveAbout, saveAccount } from '../services/asesorProfileService'

const PAGE = 'mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8'
const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'
const LABEL = 'font-sans text-sm font-medium uppercase text-ink-secondary'
const FIELD = 'h-12 w-full rounded-xl border bg-white px-3.5 font-sans text-base text-ink focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20'
const OUTLINE_LINK = `min-h-11 items-center justify-center gap-2 rounded-full bg-white px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary transition-colors hover:bg-green-soft ${FOCUS_RING}`

export default function TuPerfilPage() {
  const access = useAsesorProfileAccess()
  useSetPageMeta({ title: W.title })
  if (access === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (access === 'off') return <Navigate to="/app" replace />
  return <ToastProvider><Loader /></ToastProvider>
}

type Loaded = { status: 'loading' } | { status: 'error' } | { status: 'ready'; profile: AsesorProfile }

function Loader() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const [state, setState] = useState<Loaded>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!uid) return
    let live = true
    setState({ status: 'loading' })
    publicPagesService.getProfile(uid)
      .then((p) => { if (live) setState(p ? { status: 'ready', profile: p } : { status: 'error' }) })
      .catch(() => { if (live) setState({ status: 'error' }) })
    return () => { live = false }
  }, [uid, attempt])
  if (!uid || state.status === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (state.status === 'error') {
    return (
      <div className={`${PAGE} flex flex-col items-center gap-4 py-16 text-center`}>
        <p className="font-serif text-[22px] text-ink">{W.loadFailed}</p>
        <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>{W.retry}</Button>
      </div>
    )
  }
  return <Editor uid={uid} profile={state.profile} />
}

function Editor({ uid, profile }: { uid: string; profile: AsesorProfile }) {
  const toast = useToast()
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const aboutOn = useAboutOn()
  const photoOn = useProfilePhotoSwitch()
  const gateway = useMemo(() => createProfilePhotoGateway(uid), [uid])

  // What is saved now: «Así te verán» reads it, GUARDAR compares with it.
  const [saved, setSaved] = useState(() => ({
    name: profile.name,
    about: profile.about ?? '',
    codes: profile.districts.length > 0 ? profile.districts : (user?.realtorServiceZones ?? []),
  }))
  const initialParts = useMemo(() => splitName(user?.name || profile.name), []) // eslint-disable-line react-hooks/exhaustive-deps
  const [parts, setParts] = useState<NameParts>(initialParts)
  const [noMaternal, setNoMaternal] = useState(initialParts.maternal === '')
  const [about, setAbout] = useState(saved.about)
  const [codes, setCodes] = useState<string[]>(saved.codes)
  const [partErrors, setPartErrors] = useState<Partial<Record<NamePart, string>>>({})
  const [aboutRefused, setAboutRefused] = useState(false)
  const [failed, setFailed] = useState(false)
  const [noDistrict, setNoDistrict] = useState(false)
  const [busy, setBusy] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const aboutBox = useRef<HTMLTextAreaElement>(null)
  // The text the server kept while the account write failed: not sent again.
  const aboutDone = useRef<string | null>(null)
  // Set at once, so two quick taps on GUARDAR are one save.
  const saving = useRef(false)

  const photoKey = ownPhotoRef(user, photoOn)
  const publicName = normalizePersonName(joinName(parts, noMaternal))
  const district = useDistrictNames(codes, true)
  const savedPlaces = useDistrictNames(saved.codes, true).names
  const slug = profile.slug
  const link = slug ? `${siteOrigin()}${asesorPath(slug)}` : null
  const shownLink = link ? link.replace(/^https?:\/\//, '') : null
  const phone = user?.isPhoneVerified && user.contactInfo ? maskedPhone(user.contactInfo.whatsappPhoneNumber, user.contactInfo.countryCode) : null

  const setPart = (k: NamePart, v: string) => { setParts((p) => ({ ...p, [k]: v })); setPartErrors((e) => ({ ...e, [k]: undefined })) }
  const onAbout = (text: string) => { setAbout(clampAbout(text)); setAboutRefused(false); setFailed(false) }

  const save = useCallback(async () => {
    if (saving.current || photoBusy) return
    setFailed(false)
    const errs = profileNameErrors(parts, noMaternal)
    setPartErrors(errs)
    if (Object.keys(errs).length > 0) return
    // Nobody is left without districts: his Oportunidades come from them. Checked before anything is saved.
    if (codes.length === 0) { setNoDistrict(true); return }
    saving.current = true
    setBusy(true)
    try {
      const text = aboutOn ? normalizeAbout(about) : saved.about
      let keptAbout = saved.about
      if (aboutOn && text !== saved.about && aboutDone.current !== text) {
        const out = await saveAbout(text)
        if (out.kind === 'refused' && out.reason === 'too_long') { setFailed(true); return }
        if (out.kind === 'refused') {
          setAboutRefused(true)
          aboutBox.current?.scrollIntoView?.({ block: 'center' })
          return
        }
        if (out.kind === 'failed') { setFailed(true); return }
        keptAbout = out.about ?? ''
        aboutDone.current = text
        setSaved((s) => ({ ...s, about: keptAbout }))
        setAbout(keptAbout)
      } else if (aboutOn && aboutDone.current === text) {
        keptAbout = text
      }
      const nextName = joinName(parts, noMaternal)
      const nameChanged = normalizePersonName(nextName) !== normalizePersonName(saved.name)
      const zonesChanged = codes.join('|') !== saved.codes.join('|')
      let name = saved.name
      if (nameChanged || zonesChanged) {
        const done = await saveAccount(uid, { ...(nameChanged ? { name: nextName } : {}), ...(zonesChanged ? { zones: codes } : {}) })
        if (!done) { setFailed(true); return }
        if (done.name) {
          name = done.name
          const current = useAuthStore.getState().user
          if (current && current.id === uid) setUser({ ...current, name: done.name })
        }
      }
      setSaved({ name, about: keptAbout, codes })
      aboutDone.current = null
      toast.show({ kind: 'done', message: W.saved })
    } finally {
      saving.current = false
      setBusy(false)
    }
  }, [photoBusy, parts, noMaternal, codes, aboutOn, about, saved, uid, setUser, toast])

  const count = aboutLength(about)
  const mvcs = profile.mvcsNumber
  const worksIn = W.worksIn(savedPlaces)

  return (
    <div className={`${PAGE} flex flex-col gap-4 sm:gap-5`} data-testid="tu-perfil">
      <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-3 bg-background px-4 py-1.5 sm:-mx-6 sm:justify-end sm:px-6 lg:-mx-8 lg:px-8">
        <span className="sm:hidden"><BackLink to="/app">{W.back}</BackLink></span>
        <div className="flex items-center gap-2.5">
          {slug && <Link to={asesorPath(slug)} className={`${OUTLINE_LINK} hidden sm:inline-flex`}><Eye aria-hidden="true" className="h-[18px] w-[18px]" /> {W.viewMine}</Link>}
          <button
            type="button"
            onClick={() => { void save() }}
            aria-disabled={busy || photoBusy ? 'true' : undefined}
            className={`min-h-11 rounded-full font-sans text-base font-bold text-secondary sm:bg-secondary sm:px-6 sm:text-sm sm:uppercase sm:tracking-[1px] sm:text-white sm:hover:bg-green-d ${FOCUS_RING}`}
          >
            {busy ? W.saving : W.save}
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <section className={`${CARD} flex flex-col gap-5 p-5 sm:p-6`} aria-label={W.title}>
          {photoOn
            ? <ProfilePhotoEditor name={user?.name || profile.name} photoKey={photoKey} gateway={gateway} onBusyChange={setPhotoBusy}
                onSaved={(key) => { const c = useAuthStore.getState().user; if (c && c.id === uid) setUser(key ? { ...c, photoKey: key } : { ...c, photoKey: undefined, photoUrl: undefined }) }} />
            : <Avatar name={profile.name} photoUrl={photoKey ? profilePhoto(photoKey) : undefined} size={72} />}

          <fieldset className="flex flex-col gap-3">
            <legend className={`${LABEL} mb-2 tracking-[0.4px]`}>{W.nameLabel}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <NameField id="first" label={W.first} value={parts.first} error={partErrors.first} onChange={(v) => setPart('first', v)} />
              <NameField id="others" label={W.others} optional value={parts.others} error={partErrors.others} onChange={(v) => setPart('others', v)} />
              <NameField id="paternal" label={W.paternal} value={parts.paternal} error={partErrors.paternal} onChange={(v) => setPart('paternal', v)} />
              <div className="flex flex-col gap-2.5">
                <NameField id="maternal" label={W.maternal} value={noMaternal ? '' : parts.maternal} disabled={noMaternal} error={partErrors.maternal} onChange={(v) => setPart('maternal', v)} />
                <Checkbox label={W.noMaternal} checked={noMaternal} onChange={(on) => { setNoMaternal(on); setPartErrors((e) => ({ ...e, maternal: undefined })) }} />
              </div>
            </div>
            <p className="font-sans text-[15px] leading-6 text-ink-secondary" data-testid="seen-as">
              {W.seenAsLead}<strong className="font-medium text-ink">{publicName || '—'}</strong>{W.seenAsTail}
            </p>
          </fieldset>

          {aboutOn && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="sobre-mi" className={LABEL}>{W.aboutLabel} <span className="font-normal normal-case">· {W.optional}</span></label>
              <textarea
                id="sobre-mi"
                ref={aboutBox}
                rows={3}
                value={about}
                onChange={(e) => onAbout(e.target.value)}
                aria-invalid={aboutRefused ? 'true' : undefined}
                aria-describedby={aboutRefused ? 'sobre-mi-error' : undefined}
                className={`min-h-[117px] w-full scroll-mt-28 resize-y rounded-xl border bg-white px-3.5 py-3 font-sans text-base leading-6 text-ink focus:outline-none focus:ring-2 ${aboutRefused ? 'border-[1.5px] border-error focus:border-error focus:ring-error/20' : 'border-border focus:border-secondary focus:ring-secondary/20'}`}
              />
              {aboutRefused && <ErrorLine id="sobre-mi-error">{W.aboutRefused}</ErrorLine>}
              <div className="flex items-center justify-between font-sans text-[15px] text-ink-secondary">
                <span>{W.aboutHelper}</span>
                <span data-testid="about-count">{count} / {ABOUT_MAX}</span>
              </div>
            </div>
          )}

          <div className={`grid gap-4 ${mvcs ? 'sm:grid-cols-2' : ''}`}>
            <div className="flex flex-col gap-1.5">
              <span className={LABEL}>{W.districtsLabel}</span>
              <button
                type="button"
                onClick={() => setPicking(true)}
                aria-label={`${W.districtsLabel}: ${district.names.join(', ') || W.districtsEmpty}`}
                className={`flex min-h-[64px] w-full items-center gap-3 rounded-xl border border-border bg-white px-3.5 py-2.5 text-left ${FOCUS_RING}`}
              >
                <MapPin aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-sans text-base text-ink">{district.names.join(', ') || W.districtsEmpty}</span>
                  {district.region && <span className="block truncate font-sans text-sm text-ink-secondary">{district.region}</span>}
                </span>
                <span className="shrink-0 font-sans text-sm text-ink-secondary">{codes.length === 1 ? '1 distrito' : `${codes.length} distritos`}</span>
              </button>
              {noDistrict ? <ErrorLine>{W.needDistrict}</ErrorLine> : <p className="font-sans text-[15px] text-ink-secondary">{W.districtsLine}</p>}
            </div>
            {mvcs && (
              <div className="flex flex-col gap-1.5">
                <span className={LABEL}>{W.mvcsLabel}</span>
                <div className="flex h-12 items-center justify-between rounded-xl border border-border bg-surface-muted px-3.5 font-sans text-base text-ink" data-testid="mvcs-box">
                  <span>N.º {mvcs}</span>
                  <BadgeCheck aria-hidden="true" className="h-5 w-5 text-secondary" />
                </div>
                <p className="font-sans text-[15px] text-ink-secondary">{W.mvcsLine}<a className="font-medium text-secondary hover:underline" href="mailto:admin@oqupa.com">{W.mvcsWrite}</a>.</p>
              </div>
            )}
          </div>

          {phone && <p className="font-sans text-[15px] leading-6 text-ink-secondary">{W.contactLine(phone)}</p>}

          {failed && <ErrorLine className="mt-1">{W.failed}</ErrorLine>}
        </section>

        <aside className="flex flex-col gap-4">
          <h2 className={`${LABEL} tracking-[0.4px]`}>{W.seenAs}</h2>
          <div className={`${CARD} flex flex-col items-center px-5 py-6 text-center`} data-testid="seen-card">
            <Avatar name={saved.name} photoUrl={photoKey ? profilePhoto(photoKey) : undefined} size={112} />
            <p className="mt-4 font-serif text-[28px] font-normal leading-tight text-ink">{saved.name}</p>
            <p className="mt-1 font-sans text-sm text-ink-secondary">{W.independent}{worksIn ? ` · ${worksIn}` : ''}</p>
            {mvcs && <p className="mt-3 inline-flex items-center gap-1.5 font-sans text-sm text-ink"><BadgeCheck aria-hidden="true" className="h-4 w-4 text-secondary" /> {W.mvcs(mvcs)}</p>}
            {aboutOn && saved.about && <p className="mt-3 whitespace-pre-line font-sans text-[15px] leading-6 text-ink" data-testid="seen-about">{saved.about}</p>}
          </div>
          {link && shownLink && (
            <div className={`${CARD} flex items-center gap-4 p-4`} data-testid="tu-perfil-qr">
              <QrCode text={link} label={`Código QR de tu perfil, ${shownLink}`} className="h-[96px] w-[96px] rounded-[10px] p-1" />
              <div className="min-w-0">
                <p className="break-all font-sans text-base font-medium text-ink">{shownLink}</p>
                <div className="mt-1 flex flex-wrap gap-x-4">
                  <button type="button" className={`min-h-9 font-sans text-[15px] font-medium text-secondary hover:underline ${FOCUS_RING}`}
                    onClick={() => { void copyText(link).then((ok) => toast.show(ok ? { kind: 'done', message: W.copied } : { kind: 'error', message: W.copyFailed })) }}>{W.copy}</button>
                  <button type="button" className={`inline-flex min-h-9 items-center gap-1 font-sans text-[15px] font-medium text-secondary hover:underline ${FOCUS_RING}`}
                    onClick={() => { void downloadQrPng(link, `qr-${slug}.png`).then((ok) => { if (!ok) toast.show({ kind: 'error', message: W.downloadFailed }) }) }}><Download aria-hidden="true" className="h-4 w-4" />{W.download}</button>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      <NationalDistrictPicker
        isOpen={picking}
        title="Tus distritos"
        initial={codes}
        onDone={(c) => { setCodes(c); setNoDistrict(false); setPicking(false) }}
        onCancel={() => setPicking(false)}
      />
    </div>
  )
}

function NameField({ id, label, value, error, optional, disabled, onChange }: {
  id: string; label: string; value: string; error?: string; optional?: boolean; disabled?: boolean; onChange: (v: string) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`pf-${id}`} className={LABEL}>{label}{optional && <span className="font-normal normal-case"> · {W.optional}</span>}</label>
      <input
        id={`pf-${id}`}
        value={value}
        disabled={disabled}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `pf-${id}-error` : undefined}
        className={`${FIELD} ${error ? 'border-error' : 'border-border'} ${disabled ? 'bg-surface-muted' : ''}`}
      />
      {error && <ErrorLine id={`pf-${id}-error`}>{error}</ErrorLine>}
    </div>
  )
}
