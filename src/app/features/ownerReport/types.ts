// NEG-05 — what the `ownerReportPage` callable answers (oqupa
// functions/lib/owner-reports.js publicReport / unavailableAnswer; platform
// spec 04 §4.1). Every block is the owner screen's own block for that period,
// never finer; the page adds nothing but words.

import type { Places, Thin, Zone } from '@/app/features/analytics/types'

export interface PreparedBy {
  /** The sender's first name; null when unknown or the sender left the inmobiliaria. */
  firstName: string | null
  /** The inmobiliaria's public name; null for a personal account. */
  inmName: string | null
}

export interface ReportNumbers {
  shown: number
  seen: number
  saved: number
  /** null until WhatsApp taps were recorded for the whole period. */
  whatsapp: number | null
}

export interface ReportDaily {
  start: string
  seen: number[]
  marks: Array<{ day: string; kind: 'price-down' | 'price-up' }>
}

export interface OwnerReportOk {
  status: 'ok'
  /** "Casa en Los Ejidos": the property type and the district. */
  title: string
  operationType: 'venta' | 'alquiler'
  preparedBy: PreparedBy | null
  period: 7 | 30 | 90
  /** false for a listing whose numbers come with tonight's build. */
  numbersReady: boolean
  from?: string | null
  to?: string | null
  updatedAt?: string | null
  // Each present only when the sender chose it.
  numbers?: ReportNumbers
  daily?: ReportDaily
  /** Always not-recorded until PUB-38 records the searches that included the listing. */
  searches?: Thin
  /** The owner screen's "Tu precio frente a la zona" (similar listings: same type, district and side). */
  pricePerM2?: Zone
  places?: Places
}

export interface OwnerReportUnavailable {
  status: 'unavailable'
  preparedBy: PreparedBy | null
}

export type OwnerReportAnswer = OwnerReportOk | OwnerReportUnavailable

export interface OpenRequest {
  reportId: string
  deviceId: string
  senderKey?: string
  senderDevice?: true
}

export interface OpenAnswer {
  counted: boolean
  sender?: boolean
}
