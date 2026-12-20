// DISC-23 — "Soy asesor", step 1 (concept W-C8, "Cuéntanos de tu trabajo"):
// the districts he works in, years of experience, independent or with an
// inmobiliaria, and his MVCS registry number (the Ministerio de Vivienda's
// Registro del Agente Inmobiliario). It extends today's realtor application:
// the same realtorApplications/{uid} document, the same team review.
//
// The MVCS number is only what he typed. The team checks it in the registry
// (Verificar, TEAM-04) and only then does his public profile show a number —
// the registry's, never this one. Nothing here can publish it.
//
// Behind the `soyAsesor` server switch (config/capabilities, off on
// production): off, /app/realtor-registration is exactly as before.
import { z } from 'zod'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { PIURA_DISTRICTS } from '@/lib/map/piuraDistricts'
import { isPeruDistrictCode } from '@/lib/map/peruDistrictCodes'
import { isValidRuc } from '@/app/features/inmobiliaria/lib/ruc'

export const SOY_ASESOR_SWITCH = 'soyAsesor'

export function useSoyAsesorState(): boolean | 'loading' {
  return useCapabilitySwitchState(SOY_ASESOR_SWITCH)
}

export type ExperienceRange = 'lt1' | '1to5' | 'gt5'
export type WorksWith = 'independent' | 'inmobiliaria'

/**
 * The concept's three answers. `years` is what the app and the team email
 * have always read (a representative number of years); the range itself is
 * stored too, so nobody has to guess it back from the number.
 */
export const EXPERIENCE_OPTIONS: readonly { value: ExperienceRange; label: string; years: number }[] = [
  { value: 'lt1', label: 'Menos de 1', years: 0 },
  { value: '1to5', label: '1 a 5', years: 3 },
  { value: 'gt5', label: 'Más de 5', years: 7 },
]

export const yearsFor = (range: ExperienceRange): number =>
  EXPERIENCE_OPTIONS.find((o) => o.value === range)?.years ?? 0

// The server (lib/mvcs-applications.js) and the rules use the same pattern.
const MVCS_RE = /^[A-Z0-9-]{3,12}$/

/** "  pn 0123 " → "PN0123". What is stored is exactly what the rules accept. */
export function normalizeMvcsNumber(text: string): string {
  return text.replace(/\s+/g, '').toUpperCase()
}

export function isValidMvcsNumber(value: string): boolean {
  return MVCS_RE.test(value) && /[0-9]/.test(value)
}

/** What the number box keeps of what was typed: letters, digits, hyphen, at most 12. */
export const mvcsInput = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12)

const OFFICIAL_NAMES = new Set(PIURA_DISTRICTS.map((d) => d.distrito))
// PE-06 (`peruWide`): an official code of any departamento, or Piura's name.
const isOfficial = (z: string) => OFFICIAL_NAMES.has(z) || isPeruDistrictCode(z)

export const MESSAGES = {
  districts: 'Elige al menos un distrito.',
  experience: 'Elige cuántos años llevas como asesor.',
  mvcs: 'Escribe tu número de registro: de 3 a 12 letras o números.',
  worksWith: 'Dinos si trabajas con una inmobiliaria.',
  ruc: 'Escribe el RUC de la inmobiliaria: 11 números.',
} as const

export const soyAsesorSchema = z
  .object({
    districts: z
      .array(z.string().refine(isOfficial, 'Elige los distritos de la lista.'))
      .min(1, MESSAGES.districts)
      .max(65, 'Elige hasta 65 distritos.'),
    experience: z.enum(['lt1', '1to5', 'gt5'], { message: MESSAGES.experience }),
    mvcsNumber: z
      .string()
      .transform(normalizeMvcsNumber)
      .refine(isValidMvcsNumber, MESSAGES.mvcs),
    worksWith: z.enum(['independent', 'inmobiliaria'], { message: MESSAGES.worksWith }),
    inmRuc: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.worksWith === 'inmobiliaria' && !isValidRuc(v.inmRuc)) {
      ctx.addIssue({ code: 'custom', path: ['inmRuc'], message: MESSAGES.ruc })
    }
  })

export type SoyAsesorInput = z.input<typeof soyAsesorSchema>
export type SoyAsesorAnswers = z.output<typeof soyAsesorSchema>

/** The application's new fields, exactly as the rules accept them. */
export function applicationFields(a: SoyAsesorAnswers) {
  return {
    serviceZones: [...a.districts].sort((x, y) => x.localeCompare(y, 'es')),
    yearsExperience: yearsFor(a.experience),
    experienceRange: a.experience,
    mvcsNumber: a.mvcsNumber,
    worksWith: a.worksWith,
    ...(a.worksWith === 'inmobiliaria' ? { inmRuc: a.inmRuc } : {}),
  }
}

/** "Piura, Castilla" — the field's summary, in the order of the official list. */
export function districtsSummary(names: readonly string[]): string {
  const order = new Map(PIURA_DISTRICTS.map((d, i) => [d.distrito, i]))
  return [...names].sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999)).join(', ')
}

export const countLabel = (n: number): string => (n === 1 ? '1 distrito' : `${n} distritos`)
