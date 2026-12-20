// DISC-23 — "Soy asesor", step 1 (concept W-C8): «Cuéntanos de tu trabajo».
// Reached from "Soy asesor" in the avatar menu. Districts, experience, the
// MVCS registry number, and independent or with an inmobiliaria; ENVIAR
// SOLICITUD writes the application the team reviews (same document as
// before), and the number goes to Verificar. Shown only with `soyAsesor` on.
//
// With an inmobiliaria, and joining switched on (ACC-05), the same tap asks
// that inmobiliaria to let him in ("Pedir entrar" by its RUC): one admin's SÍ
// makes him a member. With joining off, the RUC is only recorded for the
// team and he is told how joining works today (an invitation).
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, CheckCircle2, ChevronRight, MapPin, X } from 'lucide-react'
import { Button, ChoiceGroup, SegmentedControl, TextField } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useAuthStore } from '@/stores/authStore'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { usePhonePro } from '@/app/components/shell/phonePro'
import { firestoreService } from '@/services/firestoreService'
import { AnalyticsLogger } from '@/lib/analytics'
import { useMembershipJoinOn } from '@/app/features/inmobiliaria/inmobiliariaSwitches'
import { newIdempotencyKey, requestToJoin } from '@/app/features/inmobiliaria/services/membershipService'
import { isValidRuc, onlyDigits } from '@/app/features/inmobiliaria/lib/ruc'
import DistrictsPicker from './DistrictsPicker'
import { useDistrictNames } from '@/app/features/inmobiliaria/lib/officialDistricts'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import MvcsNumberField from './MvcsNumberField'
import {
  EXPERIENCE_OPTIONS, applicationFields, countLabel, districtsSummary, soyAsesorSchema,
  type ExperienceRange, type WorksWith,
} from '../soyAsesor'

const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'
const JOIN_HINT = 'La inmobiliaria lo confirma con un clic. Entonces tus propiedades pasan a ella contigo a cargo. Si te vas, tu propia casa vuelve a ti; las demás se quedan.'
const INVITE_HINT = 'Anotamos el RUC para el equipo. Para unirte, la inmobiliaria debe invitarte: pídeselo a quien la administra.'

interface Applicant {
  id: string
  name: string
  email: string
  phone: string
}

type Outcome = 'pending' | 'verified'

interface Props {
  applicant: Applicant
  /** The page's own answer when another tab already applied. */
  onAlready: (o: Outcome) => void
}

export default function SoyAsesorForm({ applicant, onAlready }: Props) {
  const navigate = useNavigate()
  const { refreshUser } = useAuthStore()
  const joinOn = useMembershipJoinOn()
  // The concept's top bar is the dashboard's: «Soy asesor».
  useSetPageMeta({ title: 'Soy asesor' })
  // VAR-60 (m-w-agentapply): on a phone with the drawn shell this screen draws all of itself — ✕ and the title on
  // top, the send button pinned — and the dashboard's bar and tabs step aside (index.css).
  const pro = usePhonePro()
  useEffect(() => {
    if (!pro) return
    document.documentElement.setAttribute('data-phone-soyasesor', '')
    return () => document.documentElement.removeAttribute('data-phone-soyasesor')
  }, [pro])

  const [districts, setDistricts] = useState<string[]>([])
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  const place = useDistrictNames(districts, peruWide)
  const [experience, setExperience] = useState<ExperienceRange | ''>('')
  const [mvcs, setMvcs] = useState('')
  const [worksWith, setWorksWith] = useState<WorksWith | ''>('')
  const [ruc, setRuc] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const [submitCount, setSubmitCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [done, setDone] = useState<{ joinName: string | null } | null>(null)
  const joinKey = useRef<string | null>(null)

  const parsed = soyAsesorSchema.safeParse({ districts, experience, mvcsNumber: mvcs, worksWith, inmRuc: ruc })
  const errorOf = (field: string): string | null => {
    if (!showErrors || parsed.success) return null
    return parsed.error.issues.find((i) => i.path[0] === field)?.message ?? null
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setShowErrors(true)
    setSubmitCount((n) => n + 1)
    setFailure(null)
    if (!parsed.success) return
    const answers = parsed.data
    setBusy(true)
    try {
      // Another tab may have applied meanwhile.
      await refreshUser()
      const current = useAuthStore.getState().user
      if (current?.realtorApplicationStatus === 'pending') return onAlready('pending')
      if (current?.isVerifiedRealtor) return onAlready('verified')

      let joinName: string | null = null
      if (answers.worksWith === 'inmobiliaria' && joinOn) {
        joinKey.current ??= newIdempotencyKey()
        const out = await requestToJoin(applicant.id, answers.inmRuc, joinKey.current)
        if (!out.ok) {
          // A lost answer is retried with the same key; a refusal is final.
          if (!out.thrown) joinKey.current = null
          setFailure(out.message)
          return
        }
        joinName = out.inmName || null
      }

      await firestoreService.submitRealtorApplication(applicant.id, {
        fullName: applicant.name,
        phone: applicant.phone,
        email: applicant.email,
        businessName: '',
        motivation: '',
        ...applicationFields(answers),
      })
      try {
        AnalyticsLogger.realtorApplicationSubmitted()
      } catch {
        // Analytics must never affect the page.
      }
      await refreshUser().catch(() => {})
      setDone({ joinName })
    } catch {
      setFailure(
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'Sin conexión. Revisa tu internet y vuelve a intentarlo.'
          : 'No pudimos enviar tu solicitud. Vuelve a intentarlo.',
      )
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <div className="mx-auto w-full max-w-[600px] px-4 py-8 sm:px-6">
        <div role="status" className="rounded-2xl border border-border bg-white p-5 shadow-light">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-green-soft text-secondary">
              <CheckCircle2 className="size-5" strokeWidth={2.2} />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="font-serif text-[22px] font-normal leading-7 text-ink">Recibimos tu solicitud</h1>
              <p className="mt-1 font-sans text-[15px] leading-[21px] text-ink-secondary">
                El equipo de Oqupa la revisa y te avisa. Tu número de registro aparece en tu perfil cuando lo confirmemos en el Ministerio de Vivienda.
              </p>
              {done.joinName && (
                <p className="mt-2 font-sans text-[15px] leading-[21px] text-ink">Falta que {done.joinName} confirme que trabajas ahí.</p>
              )}
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <Button variant="main" onClick={() => navigate('/app/profile')}>Ir a mi perfil</Button>
          </div>
        </div>
      </div>
    )
  }

  const rucOk = isValidRuc(ruc)

  return (
    <div className={`mx-auto w-full max-w-[600px] px-4 sm:px-6 ${pro ? 'pb-32 pt-3' : 'py-8'}`}>
      {pro && (
        <div className="relative mb-6 flex min-h-12 items-center justify-center">
          <button type="button" aria-label="Cerrar" onClick={() => navigate('/app/profile')} className={`absolute left-0 flex size-12 items-center justify-center rounded-full ${FOCUS_RING}`}>
            <X aria-hidden="true" className="h-6 w-6 text-ink" />
          </button>
          <p className="font-sans text-[20px] font-bold text-ink">Soy asesor</p>
        </div>
      )}
      <h1 className={`font-serif font-normal text-ink ${pro ? 'text-[30px] leading-[1.15]' : 'text-[28px] leading-[34px] sm:text-[34px] sm:leading-[42px]'}`}>
        Cuéntanos de tu trabajo
      </h1>
      <p className="mt-1 font-sans text-base leading-6 text-ink-secondary">Tu perfil de asesor en el mapa.</p>

      <form noValidate onSubmit={(e) => void submit(e)} className="mt-6 flex flex-col gap-6">
        {/* Districts: the official list, through the picker */}
        <div className="flex flex-col gap-1.5">
          <span id="districts-label" className={LABEL}>¿En qué distritos trabajas?</span>
          <button
            type="button"
            aria-labelledby="districts-label districts-value"
            aria-haspopup="dialog"
            onClick={() => setPickerOpen(true)}
            className={`flex min-h-[52px] w-full items-center gap-2.5 rounded-chip bg-white px-3.5 py-2 text-left transition-shadow hover:inset-ring-ink-tertiary ${
              errorOf('districts') ? 'inset-ring-2 inset-ring-error' : 'inset-ring-1 inset-ring-separator'
            } ${FOCUS_RING}`}
          >
            <MapPin aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />
            <span id="districts-value" className={`flex min-w-0 flex-1 flex-col font-sans text-base ${districts.length ? 'text-ink' : 'text-ink-tertiary'}`}>
              <span className="truncate">{districts.length ? (peruWide ? place.names.join(', ') : districtsSummary(districts)) : 'Elige tus distritos'}</span>
              {/* PE-06 (C18/F54): the place under the names */}
              {districts.length > 0 && place.region && <span className="truncate text-[13px] leading-4 text-ink-secondary">{place.region}</span>}
            </span>
            {districts.length > 0 && (
              <span className="hidden shrink-0 font-sans text-[15px] text-ink-secondary min-[400px]:inline">{countLabel(districts.length)}</span>
            )}
            <span className="inline-flex shrink-0 items-center font-sans text-[15px] font-medium text-secondary">
              {districts.length ? 'Cambiar' : 'Elegir'}
              <ChevronRight aria-hidden="true" className="h-4 w-4 sm:hidden" />
            </span>
          </button>
          <FieldError text={errorOf('districts')} />
        </div>

        {/* Experience: the concept's three answers */}
        <div className="flex flex-col gap-1.5">
          <span id="experience-label" className={LABEL}>Años de experiencia</span>
          <SegmentedControl<ExperienceRange | ''>
            label="Años de experiencia"
            options={EXPERIENCE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            value={experience}
            onChange={(v) => setExperience(v)}
            className="w-full"
          />
          <FieldError text={errorOf('experience')} />
        </div>

        {/* The MVCS number: what he typed, until the team confirms it */}
        <MvcsNumberField value={mvcs} onChange={setMvcs} error={errorOf('mvcsNumber')} {...(pro ? { label: 'N.º de registro (MVCS)' } : {})} />

        {/* Independent or with an inmobiliaria */}
        <div className="flex flex-col gap-1.5">
          <span className={LABEL}>¿Trabajas con una inmobiliaria?</span>
          <ChoiceGroup<WorksWith | ''>
            label="¿Trabajas con una inmobiliaria?"
            options={[
              { value: 'independent', title: 'No, soy independiente' },
              { value: 'inmobiliaria', title: 'Sí, con una inmobiliaria' },
            ]}
            value={worksWith}
            onChange={(v) => setWorksWith(v)}
            wide
            className="min-[900px]:flex-row [&>[role=radio]]:min-h-[52px]"
          />
          <FieldError text={errorOf('worksWith')} />
          {worksWith === 'inmobiliaria' && (
            <div className="mt-2">
              <TextField
                label="RUC de la inmobiliaria (11 números)"
                value={ruc}
                onChange={(e) => setRuc(onlyDigits(e.target.value))}
                inputMode="numeric"
                autoComplete="off"
                maxLength={11}
                placeholder="20123456789"
                error={errorOf('inmRuc')}
                hint={joinOn ? JOIN_HINT : INVITE_HINT}
                suffix={rucOk ? <CheckCircle2 aria-label="RUC válido" className="h-5 w-5 text-secondary" /> : undefined}
                submitCount={submitCount}
              />
            </div>
          )}
        </div>

        {failure && (
          <p role="alert" className="flex items-start gap-1.5 font-sans text-[15px] leading-5 text-error-strong">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-error" />
            <span>{failure}</span>
          </p>
        )}

        <div
          className={pro ? 'fixed inset-x-0 bottom-0 z-20 border-t border-separator bg-cream px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3' : 'flex sm:justify-end'}
          {...(pro ? { 'data-phone-bar': '' } : {})}
        >
          <Button type="submit" variant="main" isLoading={busy} className="w-full sm:w-auto sm:min-w-[200px]">
            Enviar solicitud
          </Button>
        </div>
      </form>

      <DistrictsPicker
        isOpen={pickerOpen}
        initial={districts}
        onClose={() => setPickerOpen(false)}
        onDone={(names) => {
          setDistricts(names)
          setPickerOpen(false)
        }}
      />
    </div>
  )
}

function FieldError({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <p className="flex items-start gap-1.5 font-sans text-[14px] leading-[19px] text-error-strong">
      <AlertCircle aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-error" />
      <span>{text}</span>
    </p>
  )
}

