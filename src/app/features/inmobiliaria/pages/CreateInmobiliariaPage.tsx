// ACC-03 + NEG-11 on the website — "Crear mi inmobiliaria" (concept
// w-createagency, w-districts and m-w-createagency, the claimed state from
// w-rucclaimed). The RUC, what SUNAT says about it, the name the public sees,
// the page address (oqupa.com/<slug>, suggested from the name until edited),
// the districts they work in (DistrictPicker: the official list, the map,
// chips, a counted LISTO), one line saying her listings move to the
// inmobiliaria with her in charge (ADR-083; the move itself is ACC-05b), and
// CREAR INMOBILIARIA. The claimed card's Pedir entrar and Soy representante
// legal come with ACC-05 / ACC-11; the concept's payment step with phase 18.
//
// Behind the commandGateway, inmobiliarias and inmobiliariaCreate server
// switches (any off: back to Mi perfil). Under VerifiedGuard in App.tsx.
//
// lookupRuc is warmed on open and asked once per distinct RUC that passes the
// local check. A create that got no definite answer is retried with the same
// idempotency key; any edit, or a definite answer, starts a new attempt.
import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, BadgeCheck, Building2, Check, CircleCheck, Info, MapPin, X } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import Button from '@/app/components/ui/Button'
import TextField from '@/app/components/ui/TextField'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { FOCUS_RING, InlineSpinner } from '@/app/components/ui/states'
import { thumbnail } from '@/lib/imageUrl'
import { useConceptAlign } from '@/lib/conceptAlign'
import { initialsName } from '@/app/features/companyPages/lib/publicPages'
import { useInmobiliariaCreateState } from '../inmobiliariaSwitches'
import { estadoSentence, isValidRuc, onlyDigits, standingLine, suggestPublicName } from '../lib/ruc'
import { SLUG_MAX, normalizeSlugInput, slugError, suggestSlug } from '../lib/pageAddress'
import { countLabel, useDistrictNames } from '../lib/officialDistricts'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { OFFER_WORDS, VERIFY_PATH } from '@/app/features/identityCheck/identityWords'
import { usePhoneActivar } from '../lib/phoneActivar'
import DistrictPicker from '../components/DistrictPicker'
import JoinRequest from '../components/JoinRequest'
import { countMyListings } from '../services/myListingsCount'
import {
  createInmobiliaria, lookupRuc, newIdempotencyKey, warmRucLookup, type Claim, type RucLookup,
} from '../services/inmobiliariaService'

export const PAGE_TITLE = 'Crear mi inmobiliaria'
const RUC_INVALID = 'Ese RUC no es válido. Revisa los números.'
const NAME_INVALID = 'Escribe un nombre de 2 a 80 caracteres.'
const NOT_FOUND_NOTE = 'No encontramos ese RUC en SUNAT. Si es correcto, puedes continuar y lo revisamos.'
const UNAVAILABLE_NOTE = 'No pudimos consultar SUNAT ahora. Puedes continuar y lo revisamos.'
const INACTIVE_HINT = 'Revisa el número o usa el RUC de una empresa activa.'
const PHONE_NOTE = 'Verifica tu número de celular para continuar.'
// Narrow form column on the shell's left edge: same side padding as the Topbar
// title, so the page has one left edge (not centred under a left-aligned title).
const COLUMN = 'w-full max-w-[668px] px-4 sm:px-6'

const nameOk = (name: string) => {
  const n = name.trim().length
  return n >= 2 && n <= 80
}

export default function CreateInmobiliariaPage() {
  const on = useInmobiliariaCreateState()
  useSetPageMeta({ title: PAGE_TITLE })

  if (on === 'loading') {
    return (
      <div className={`${COLUMN} py-8`}>
        <PageSkeleton rows={2} />
      </div>
    )
  }
  if (!on) return <Navigate to="/app/profile" replace />
  return <CreateForm />
}

type Lookup = RucLookup | 'loading'
interface Attempt { key: string; ruc: string; name: string; slug: string; districts: string }

/** ADR-083's one line: her listings move to the inmobiliaria, her still in charge. */
function movesLine(count: number | null | undefined, name: string): string {
  const to = name.trim() || 'tu inmobiliaria'
  if (count === 0) return 'Tú administrarás la página.'
  if (count === 1) return `Tú administrarás la página. Tu publicación pasa a ${to}, contigo a cargo.`
  if (typeof count === 'number') return `Tú administrarás la página. Tus ${count} publicaciones pasan a ${to}, contigo a cargo.`
  return `Tú administrarás la página. Tus publicaciones pasan a ${to}, contigo a cargo.`
}

function CreateForm() {
  const uid = useAuthStore((s: { firebaseUser: { uid: string } | null }) => s.firebaseUser?.uid ?? null)
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: unknown } | null)?.from
  const verifyOffer = useCapabilitySwitch('identityCheck')
  const backTo = typeof from === 'string' && from.startsWith('/') ? from : '/app/profile'

  const [ruc, setRuc] = useState('')
  const [name, setName] = useState('')
  const [lookups, setLookups] = useState<Record<string, Lookup>>({})
  const [taken, setTaken] = useState<{ ruc: string; claim: Claim | null } | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [created, setCreated] = useState<string | null>(null)
  const [slug, setSlug] = useState('')
  const [districts, setDistricts] = useState<string[]>([])
  const [picking, setPicking] = useState(false)
  // An address the server refused, with its sentence; any edit clears it.
  const [slugRefused, setSlugRefused] = useState<{ slug: string; message: string } | null>(null)
  const [listingCount, setListingCount] = useState<number | null | undefined>(undefined)

  const phone = usePhoneActivar()

  useEffect(() => {
    if (!phone) return
    document.documentElement.setAttribute('data-phone-activar', '')
    return () => document.documentElement.removeAttribute('data-phone-activar')
  }, [phone])

  const nameInput = useRef<HTMLInputElement>(null)
  const rucRef = useRef('')
  const nameRef = useRef('')
  const prefilled = useRef(false)
  const asked = useRef(new Set<string>())
  const attempt = useRef<Attempt | null>(null)
  const sendingRef = useRef(false)
  // The address follows the name until the person edits it.
  const slugEdited = useRef(false)

  useEffect(() => {
    void warmRucLookup()
  }, [])

  useEffect(() => {
    if (!uid) return
    let live = true
    void countMyListings(uid).then((n) => { if (live) setListingCount(n) })
    return () => { live = false }
  }, [uid])

  function followName(next: string) {
    if (slugEdited.current) return
    setSlug(suggestSlug(next))
  }

  function changeRuc(text: string) {
    const next = onlyDigits(text)
    rucRef.current = next
    setRuc(next)
    setTaken(null)
    setFailure(null)
    const known = lookups[next]
    if (known && known !== 'loading' && known.state === 'found' && !known.active) {
      nameRef.current = ''
      setName('')
    }
    if (!isValidRuc(next) || asked.current.has(next)) return
    asked.current.add(next)
    setLookups((prev) => ({ ...prev, [next]: 'loading' }))
    void lookupRuc(next).then((answer) => {
      setLookups((prev) => ({ ...prev, [next]: answer }))
      if (rucRef.current !== next) return
      if (answer.state === 'not_found') {
        // The person has to name it by hand: take them there.
        requestAnimationFrame(() => nameInput.current?.focus())
        return
      }
      if (answer.state !== 'found') return
      if (!answer.active) {
        // The name field is hidden while the RUC is not active; nothing of it stays.
        nameRef.current = ''
        setName('')
        return
      }
      if (prefilled.current || nameRef.current.trim()) return
      const suggestion = suggestPublicName(answer.legalName, next)
      if (!suggestion) return
      prefilled.current = true
      nameRef.current = suggestion
      setName(suggestion)
      followName(suggestion)
    })
  }

  function changeName(text: string) {
    nameRef.current = text
    setName(text)
    setFailure(null)
    followName(text)
  }

  function changeSlug(text: string) {
    slugEdited.current = true
    setSlug(normalizeSlugInput(text))
    setSlugRefused(null)
    setFailure(null)
  }

  const valid = isValidRuc(ruc)
  const lookup = valid ? lookups[ruc] : undefined
  const claimed = taken && taken.ruc === ruc ? taken : null
  const inactive = lookup && lookup !== 'loading' && lookup.state === 'found' && !lookup.active ? lookup : null
  const phoneRequired = lookup && lookup !== 'loading' && lookup.state === 'unavailable' && lookup.reason === 'phone_required'
  const serverInvalid = lookup && lookup !== 'loading' && lookup.state === 'invalid'

  // A claimed RUC is not an error: the field stays neutral and the claim card answers.
  const rucError = claimed
    ? null
    : (ruc.length === 11 && !valid) || serverInvalid
      ? RUC_INVALID
      : inactive
        ? `Este RUC no está activo en SUNAT${estadoSentence(inactive.estado) ? ` (${estadoSentence(inactive.estado)})` : ''}. ${INACTIVE_HINT}`
        : null

  const slugProblem = slugRefused && slugRefused.slug === slug ? slugRefused.message : null
  const canCreate = !!uid && valid && nameOk(name) && !inactive && !phoneRequired && !serverInvalid && !claimed
    && slugError(slug) === null && !slugProblem && districts.length > 0

  async function submit() {
    if (!canCreate || sendingRef.current || !uid) return
    const publicName = name.trim()
    const chosen = districts.join(',')
    let a = attempt.current
    if (!a || a.ruc !== ruc || a.name !== publicName || a.slug !== slug || a.districts !== chosen) {
      a = { key: newIdempotencyKey(), ruc, name: publicName, slug, districts: chosen }
      attempt.current = a
    }
    sendingRef.current = true
    setSending(true)
    setFailure(null)
    const result = await createInmobiliaria({
      uid, ruc, name: publicName, idempotencyKey: a.key, slug, districts,
    })
    sendingRef.current = false
    setSending(false)
    if (result.ok) {
      attempt.current = null
      setCreated(result.name)
      return
    }
    // A definite refusal ends this attempt; a lost answer keeps its key for the retry.
    if (!result.thrown) attempt.current = null
    if (result.reason === 'ruc_taken') setTaken({ ruc, claim: result.claim })
    // The address is the field's own problem: said under it, not above the button.
    else if (result.reason === 'slug_taken' || result.reason === 'slug') setSlugRefused({ slug, message: result.message })
    else setFailure(result.message)
  }

  if (created !== null && verifyOffer) {
    // Z52 (NEG-44b): the creator is the titular; the check is offered right here, as drawn.
    return (
      <div className={`${COLUMN} flex flex-col items-center py-10 text-center sm:py-14`}>
        <span aria-hidden="true" className="flex h-[84px] w-[84px] items-center justify-center rounded-full bg-secondary">
          <Building2 className="h-[38px] w-[38px] text-white" strokeWidth={2} />
        </span>
        <h1 className="mt-5 break-words font-serif text-[30px] font-normal leading-9 text-ink">Creaste {created}</h1>
        <p className="mt-3 text-base text-ink-secondary">{OFFER_WORDS.created}</p>
        <div className="mt-8 flex w-full flex-col gap-2">
          <Button variant="main" className="w-full" onClick={() => navigate(VERIFY_PATH, { replace: true })}>{OFFER_WORDS.go}</Button>
          <Button variant="ghost" className="w-full" onClick={() => navigate(backTo, { replace: true })}>{OFFER_WORDS.later}</Button>
        </div>
      </div>
    )
  }

  if (created !== null) {
    return (
      <div className={`${COLUMN} py-10 sm:py-14`}>
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary">
          <Check aria-hidden="true" className="h-7 w-7 text-white" strokeWidth={3} />
        </span>
        <h1 className="mt-5 break-words font-serif text-[28px] font-normal leading-[34px] text-ink">Creaste {created}</h1>
        <p className="mt-2 text-base text-ink">Tú la administras.</p>
        <Button variant="main" className="mt-8 w-full" onClick={() => navigate(backTo, { replace: true })}>
          Listo
        </Button>
      </div>
    )
  }

  const foundActive = lookup && lookup !== 'loading' && lookup.state === 'found' && lookup.active ? lookup : null

  return (
    <div className={`${COLUMN} py-6 sm:py-8 ${phone ? 'pb-28' : ''}`}>
      {phone && (
        <header className="mb-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Cerrar"
              onClick={() => navigate(backTo, { replace: true })}
              className={`-ml-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink ${FOCUS_RING}`}
            >
              <X aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
            </button>
            <p className="min-w-0 grow text-center font-sans text-[17px] font-bold text-ink">Activar Oqupa Negocio</p>
            {/* The claimed state is drawn without the step (m-w-rucclaimed, FIX-Q-w-ruc). */}
            {claimed ? <span aria-hidden="true" className="w-10 shrink-0" /> : <p className="shrink-0 text-[14px] text-ink-secondary">Paso 1 de 2</p>}
          </div>
          {!claimed && <div
            role="progressbar"
            aria-label="Paso 1 de 2"
            aria-valuemin={1}
            aria-valuemax={2}
            aria-valuenow={1}
            className="mt-3 flex gap-2"
          >
            <span className="h-1 grow rounded-full bg-secondary" />
            <span className="h-1 grow rounded-full bg-separator" />
          </div>}
          <h1 className="mt-8 font-serif text-[34px] font-normal leading-[40px] text-ink">Datos de la empresa</h1>
        </header>
      )}
      {!(phone && claimed) && <p className="text-base text-ink-secondary">Con tu RUC completamos los datos de tu empresa.</p>}

      <form
        className="mt-6 flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="flex flex-col gap-3">
          <TextField
            label="RUC"
            inputMode="numeric"
            autoComplete="off"
            maxLength={11}
            value={ruc}
            onChange={(e) => changeRuc(e.target.value)}
            validate={(v) => (v.length > 0 && v.length < 11 ? RUC_INVALID : null)}
            error={rucError}
            suffix={
              foundActive && !claimed ? (
                <CircleCheck aria-hidden="true" className="h-[22px] w-[22px] text-secondary" strokeWidth={2} />
              ) : phone && claimed ? (
                <Info data-testid="ruc-claimed-info" aria-hidden="true" className="h-[22px] w-[22px] text-ink-secondary" strokeWidth={2} />
              ) : undefined
            }
          />
          <div aria-live="polite" className="empty:hidden">
            {claimed ? (
              <ClaimCard claim={claimed.claim} ruc={claimed.ruc} phone={phone} />
            ) : lookup === 'loading' ? (
              <p className="flex items-center gap-2 text-[15px] text-ink-secondary">
                <InlineSpinner size={16} />
                Buscando en SUNAT…
              </p>
            ) : foundActive ? (
              <div className="rounded-[14px] bg-green-soft px-4 py-3">
                <p className="flex items-center gap-2 font-sans font-medium text-green-d">
                  <BadgeCheck aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={2} />
                  Encontrado en SUNAT
                </p>
                <p className="mt-1 break-words text-base text-ink">{foundActive.legalName}</p>
                <p className="text-[15px] text-ink-secondary">{standingLine(foundActive.habido)}</p>
              </div>
            ) : lookup && lookup.state === 'not_found' ? (
              <Note>{NOT_FOUND_NOTE}</Note>
            ) : lookup && lookup.state === 'unavailable' && lookup.reason !== 'off' ? (
              <Note>
                {lookup.reason === 'phone_required' ? PHONE_NOTE : lookup.message || UNAVAILABLE_NOTE}
              </Note>
            ) : null}
          </div>
        </div>

        {!claimed && !inactive && (
          <>
            <TextField
              ref={nameInput}
              label="Nombre que verá la gente"
              placeholder="Nombre de tu inmobiliaria"
              autoComplete="organization"
              autoCapitalize="words"
              maxLength={80}
              value={name}
              onChange={(e) => changeName(e.target.value)}
              validate={(v) => (nameOk(v) ? null : NAME_INVALID)}
            />

            <TextField
              label="Dirección de tu página"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={SLUG_MAX}
              value={slug}
              onChange={(e) => changeSlug(e.target.value)}
              prefix="oqupa.com/"
              // The prefix and the address read as one: no gap between them.
              className="-ml-2.5"
              validate={(v) => slugError(v)}
              error={slugProblem}
              suffix={phone && slug && slugError(slug) === null && !slugProblem
                ? <Check aria-label="Dirección libre" className="h-[22px] w-[22px] text-secondary" strokeWidth={2.5} />
                : undefined}
            />

            <DistrictsField codes={districts} onOpen={() => setPicking(true)} />

            <p className="rounded-[14px] bg-surface-muted px-4 py-3 font-sans text-[15.5px] font-medium leading-[22px] text-ink">
              {movesLine(listingCount, name)}
            </p>

            {failure && (
              <p role="alert" className="flex items-start gap-1.5 text-[15px] leading-5 text-error-strong">
                <AlertCircle aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-error" />
                <span>{failure}</span>
              </p>
            )}

            <div
              className={phone ? 'fixed inset-x-0 bottom-0 z-20 border-t border-separator bg-cream px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3' : 'mt-2'}
              {...(phone ? { 'data-phone-activar-bar': '' } : {})}
            >
              <Button
                type="submit"
                variant={phone ? 'main' : 'publish'}
                className="w-full"
                disabled={!canCreate}
                isLoading={sending}
              >
                Crear inmobiliaria
              </Button>
            </div>
          </>
        )}
      </form>

      <DistrictPicker
        isOpen={picking}
        initial={districts}
        onDone={(codes) => {
          setDistricts(codes)
          setFailure(null)
          setPicking(false)
        }}
        onCancel={() => setPicking(false)}
      />
    </div>
  )
}

/** "Distritos donde trabajan": a field-shaped button that opens the picker. */
function DistrictsField({ codes, onOpen }: { codes: readonly string[]; onOpen: () => void }) {
  // PE-06 (I53/I79's rule on the website): the place under the names.
  const { names, region } = useDistrictNames(codes, useCapabilitySwitch(PERU_WIDE_SWITCH))
  return (
    <div className="flex w-full flex-col gap-1.5">
      <span id="districts-label" className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">
        Distritos donde trabajan
      </span>
      <button
        type="button"
        aria-labelledby="districts-label districts-value"
        onClick={onOpen}
        className={`flex h-[52px] w-full cursor-pointer items-center gap-2.5 rounded-chip bg-white px-3.5 text-left inset-ring-1 inset-ring-separator hover:inset-ring-ink-tertiary ${FOCUS_RING}`}
      >
        <MapPin aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
        <span id="districts-value" className="flex min-w-0 grow items-center gap-2.5">
          {names.length > 0 ? (
            <>
              <span className="flex min-w-0 grow flex-col">
                <span className="truncate text-base text-ink">{names.join(', ')}</span>
                {region && <span className="truncate text-[13px] leading-4 text-ink-secondary">{region}</span>}
              </span>
              <span className="hidden shrink-0 text-[15px] text-ink-secondary sm:inline">{countLabel(names.length)}</span>
            </>
          ) : (
            <span className="min-w-0 grow truncate text-base text-ink-tertiary">Elige en la lista o en el mapa</span>
          )}
          <span className="shrink-0 font-sans text-[15px] font-medium text-secondary">{names.length > 0 ? 'Cambiar' : 'Elegir'}</span>
        </span>
      </button>
    </div>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-[14px] bg-surface-muted px-4 py-3 text-[15px] leading-[21px] text-ink">
      <Info aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ink-secondary" strokeWidth={2} />
      <span>{children}</span>
    </p>
  )
}

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toLocaleUpperCase('es-PE')).join('')

/**
 * The «RUC ya registrado» card. COV-02 (behind `webConceptAlign`, concept
 * w-rucclaimed / w-rucclaimed-waiting F33): the title in Gotham with no label
 * above it, and the inmobiliaria in a muted box, as drawn.
 */
export function ClaimCard({ claim, ruc, phone = false }: { claim: Claim | null; ruc: string; phone?: boolean }) {
  const drawn = useConceptAlign()
  if (!claim) return null
  const logo = claim.logoKey ? (
    <img
      src={thumbnail(claim.logoKey)}
      alt={claim.name}
      className={`${drawn ? 'h-14 w-14 rounded-[14px]' : 'h-11 w-11 rounded-[10px]'} shrink-0 bg-white object-cover`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={drawn
        ? 'flex h-14 w-14 shrink-0 items-center justify-center rounded-[14px] bg-secondary font-serif text-[22px] font-normal text-white'
        : 'flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-secondary font-sans text-base font-medium text-white'}
    >
      {/* Drawn: «Sol del Norte» → SN, as every agency mark (initialsName). */}
      {initials(drawn ? initialsName(claim.name) : claim.name)}
    </span>
  )
  const standing = claim.verified ? (
    <p className="flex items-center gap-1 text-[15px] font-medium text-secondary">
      <BadgeCheck aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2} />
      Verificada
    </p>
  ) : (
    <p className="text-[15px] text-ink-secondary">Sin verificar</p>
  )
  if (drawn) {
    return (
      <div className="rounded-card border border-border bg-white p-5 shadow-light sm:p-7">
        <h2 className="font-sans text-[19px] font-medium leading-7 text-ink">Este RUC ya tiene una página en Oqupa</h2>
        <div data-testid="claim-company" className="mt-4 flex items-center gap-3.5 rounded-[16px] bg-surface-muted p-3.5">
          {logo}
          <div className="min-w-0">
            <p className="break-words font-sans text-[17px] font-medium text-ink">{claim.name}</p>
            {standing}
          </div>
        </div>
        <JoinRequest ruc={ruc} name={claim.name} phone={phone} />
      </div>
    )
  }
  return (
    <div className="rounded-card border border-border bg-white p-5">
      <p className="font-sans text-sm font-medium uppercase text-ink">RUC ya registrado</p>
      <h2 className="mt-1 font-serif text-[22px] font-normal leading-7 text-ink">Este RUC ya tiene una página en Oqupa</h2>
      <div className="mt-4 flex items-center gap-3">
        {logo}
        <div className="min-w-0">
          <p className="break-words font-sans font-medium text-ink">{claim.name}</p>
          {standing}
        </div>
      </div>
      <JoinRequest ruc={ruc} name={claim.name} />
    </div>
  )
}
