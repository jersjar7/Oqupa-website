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
import { useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, CheckCircle2, ChevronRight, MapPin, X } from 'lucide-react'
import { Button, ChoiceGroup, SegmentedControl, TextField } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useAuthStore } from '@/stores/authStore'
import { firestoreService } from '@/services/firestoreService'
import { AnalyticsLogger } from '@/lib/analytics'
import { useMembershipJoinOn } from '@/app/features/inmobiliaria/inmobiliariaSwitches'
import { newIdempotencyKey, requestToJoin } from '@/app/features/inmobiliaria/services/membershipService'
import { isValidRuc, onlyDigits } from '@/app/features/inmobiliaria/lib/ruc'
import DistrictsPicker from './DistrictsPicker'
import {
  EXPERIENCE_OPTIONS, applicationFields, countLabel, districtsSummary, mvcsInput, soyAsesorSchema,
  type ExperienceRange, type WorksWith,
} from '../soyAsesor'

const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'
const JOIN_HINT = 'La inmobiliaria lo confirma con un clic. Entonces tus propiedades pasan a ella contigo a cargo. Si te vas, tu propia casa vuelve a ti; las demás se quedan.'
const INVITE_HINT = 'Para unirte, pide a quien la administra que te invite desde Oqupa Negocio.'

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

  const [districts, setDistricts] = useState<string[]>([])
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

  const close = () => navigate('/')

  if (done) {
    return (
      <div className="mx-auto w-full max-w-[600px] px-4 py-8 sm:px-6">
        <FlowBar onClose={close} />
        <div role="status" className="mt-8 rounded-2xl border border-border bg-white p-5 shadow-light">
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
    <div className="mx-auto w-full max-w-[600px] px-4 py-8 sm:px-6">
      <FlowBar onClose={close} />

      <h1 className="mt-8 font-serif text-[28px] font-normal leading-[34px] text-ink sm:text-[34px] sm:leading-[42px]">
        Cuéntanos de tu trabajo
      </h1>
      <p className="mt-1 font-sans text-base leading-6 text-ink-secondary">Tu perfil de asesor en el mapa de Piura.</p>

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
            <span id="districts-value" className={`min-w-0 flex-1 truncate font-sans text-base ${districts.length ? 'text-ink' : 'text-ink-tertiary'}`}>
              {districts.length ? districtsSummary(districts) : 'Elige tus distritos'}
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
        <TextField
          label="N.º de registro del Agente Inmobiliario (MVCS)"
          value={mvcs}
          onChange={(e) => setMvcs(mvcsInput(e.target.value))}
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={12}
          error={errorOf('mvcsNumber')}
          hint="Lo confirmamos en el registro del Ministerio de Vivienda y se muestra en tu perfil."
          fieldClassName="sm:[&>[data-field-box]]:max-w-[260px]"
        />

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
            className="sm:flex-row [&>[role=radio]]:min-h-[52px]"
          />
          <FieldError text={errorOf('worksWith')} />
          {worksWith === 'inmobiliaria' && (
            <div className="mt-2">
              <TextField
                label="RUC de la inmobiliaria"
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

        <div className="flex sm:justify-end">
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

/** «Soy asesor · Tu trabajo» and the way out, as the concept's top bar. */
function FlowBar({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
      <p className="font-sans text-base font-medium text-ink">
        Soy asesor <span className="font-normal text-ink-secondary">· Tu trabajo</span>
      </p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar"
        className={`-mr-2 flex size-11 items-center justify-center rounded-full text-ink hover:bg-surface-muted ${FOCUS_RING}`}
      >
        <X aria-hidden="true" className="h-5 w-5" />
      </button>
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

