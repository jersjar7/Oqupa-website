import { TextField } from '@/app/components/ui'
import { mvcsInput } from '../soyAsesor'

/**
 * DISC-23's MVCS number box, shared by «Soy asesor» and PUB-31's correction
 * form: letters, digits and hyphens only, at most 12, upper case as typed.
 * Validation is soyAsesor.ts's (normalizeMvcsNumber + isValidMvcsNumber), the
 * same pattern the rules and the server accept.
 */
export default function MvcsNumberField({ value, onChange, error, label, hint }: {
  value: string
  onChange: (v: string) => void
  error: string | null
  label?: string
  hint?: string
}) {
  return (
    <TextField
      label={label ?? 'N.º de registro del Agente Inmobiliario (MVCS)'}
      value={value}
      onChange={(e) => onChange(mvcsInput(e.target.value))}
      inputMode="text"
      autoCapitalize="characters"
      autoComplete="off"
      spellCheck={false}
      maxLength={12}
      error={error}
      hint={hint ?? 'Lo confirmamos en el registro del Ministerio de Vivienda y se muestra en tu perfil.'}
      fieldClassName="sm:[&>[data-field-box]]:max-w-[260px]"
    />
  )
}
