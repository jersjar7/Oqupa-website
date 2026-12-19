import { useState, type FormEvent } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { Button } from '@/app/components/ui'
import { isValidMvcsNumber, MESSAGES, normalizeMvcsNumber } from '../soyAsesor'
import { sendCorrection, type CorrectionState } from '../mvcsCorrection'
import MvcsNumberField from './MvcsNumberField'

/**
 * PUB-31 — what «CORREGIR EL NÚMERO» opens (TEAM-04's email, concept N14):
 * why the team could not confirm his number, the box to write it again
 * (DISC-23's field and validation) and ENVIAR. The number goes back to the
 * team's check; nothing is public until the team confirms it.
 */
export default function MvcsCorrectionForm({ state, onSent }: {
  state: Extract<CorrectionState, { status: 'correctable' }>
  onSent?: (number: string) => void
}) {
  const [value, setValue] = useState('')
  const [showErrors, setShowErrors] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)

  const number = normalizeMvcsNumber(value)
  const valid = isValidMvcsNumber(number)
  const typed = state.number ? `el N.º\u00a0${state.number}` : 'tu número'
  const notCurrent = state.state === 'no_vigente'

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setShowErrors(true)
    setFailure(null)
    if (!valid) return
    setBusy(true)
    try {
      const out = await sendCorrection(number)
      if (out.ok) {
        setSent(out.number)
        onSent?.(out.number)
      } else {
        setFailure(out.message)
      }
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <section role="status" className="rounded-2xl border border-border bg-white p-5 shadow-light">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-green-soft text-secondary">
            <CheckCircle2 className="size-5" strokeWidth={2.2} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-[22px] font-normal leading-7 text-ink">Recibimos tu número</h2>
            <p className="mt-1 font-sans text-[15px] leading-[21px] text-ink-secondary">
              Revisamos el N.º&nbsp;{sent} en el Registro del Agente Inmobiliario y te avisamos por correo. Tu perfil lo muestra cuando lo confirmemos.
            </p>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section aria-labelledby="mvcs-fix-title" className="rounded-2xl border border-border bg-white p-5 shadow-light">
      <p className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Tu registro de asesor</p>
      <h2 id="mvcs-fix-title" className="mt-1 font-serif text-[22px] font-normal leading-7 text-ink">
        {notCurrent ? 'Tu registro no está vigente' : 'No encontramos tu registro'}
      </h2>
      <p className="mt-2 font-sans text-[15px] leading-[21px] text-ink">
        {notCurrent
          ? <>En el Registro del Agente Inmobiliario, {typed} figura como no vigente. Cuando lo renueves, escríbelo de nuevo y lo confirmamos.</>
          : <>No encontramos {typed} en el Registro del Agente Inmobiliario. Revísalo y escríbelo de nuevo.</>}
      </p>

      <form noValidate onSubmit={(e) => void submit(e)} className="mt-5 flex flex-col gap-4">
        <MvcsNumberField
          label={notCurrent ? 'Tu número de registro' : 'Tu número de registro, corregido'}
          value={value}
          onChange={(v) => { setValue(v); setFailure(null) }}
          error={showErrors && !valid ? MESSAGES.mvcs : null}
          hint="Escríbelo tal como figura en tu constancia del Ministerio de Vivienda."
        />
        {/* COV-07 (w-mvcs-notfound, C19): as drawn, after the field's help. */}
        <p className="font-sans text-[15px] leading-[21px] text-ink">
          Mientras tanto, tu perfil no muestra ningún número de registro.
        </p>
        {failure && (
          <p role="alert" className="flex items-start gap-1.5 font-sans text-[15px] leading-5 text-error-strong">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-error" />
            <span>{failure}</span>
          </p>
        )}
        <div className="flex sm:justify-end">
          <Button type="submit" variant="main" isLoading={busy} className="w-full sm:w-auto sm:min-w-[200px]">
            Enviar número
          </Button>
        </div>
      </form>
    </section>
  )
}
