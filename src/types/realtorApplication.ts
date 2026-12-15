import type { RealtorApplicationStatus } from './enums'

export interface RealtorApplication {
  id: string
  userId: string
  fullName: string
  phone: string
  email: string
  businessName: string
  yearsExperience: number
  serviceZones: string[]
  motivation: string
  /** DISC-23 (Soy asesor, step 1). */
  experienceRange?: 'lt1' | '1to5' | 'gt5'
  /** The MVCS number he typed — a claim until the team confirms it (TEAM-04). */
  mvcsNumber?: string
  worksWith?: 'independent' | 'inmobiliaria'
  inmRuc?: string
  status: RealtorApplicationStatus
  submittedAt: Date
  reviewedAt?: Date
  reviewedBy?: string
}
