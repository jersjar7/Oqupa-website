import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import type { DailySeries } from '@/app/features/metrics/lib/series'
import type { Checkpoint } from '@/app/features/metrics/lib/checkpoint'

/** One listing, described without anything that identifies it. */
export interface SeriesListing {
  day: string | null
  active: boolean
  operation: string | null
  type: string | null
  district: string
  contacted: boolean
  viewed: boolean
}

/** One close-survey answer, without who gave it or for which listing. */
export interface CloseSurveyRow {
  day: string | null
  outcome: 'sold' | 'rented' | null
  viaOqupa: 'yes' | 'no' | 'skip' | null
  channel: string | null
  feedback: string | null
  /** The comment existed but did not fit the page's size budget. */
  feedbackOmitted?: boolean
}

/** Close-survey totals per Lima day, from every answer (not the capped rows). */
export type CloseCounts = Record<string, { yes: number; no: number; skip: number; channels: Record<string, number> }>

interface HeadlineWindow {
  from: string
  to: string
  days: number
}

/** The A1b headline tiles' server-side numbers. Absent on documents built before 2026-10-23. */
export interface DashboardHeadline {
  /** Active listings (team-owned left out) with an unlock in the last 14 days. */
  liquidity: HeadlineWindow & { activeListings: number; contacted: number }
  /** Median hours from publishing to the first unlock, over listings first contacted in the window. */
  timeToFirstContact: HeadlineWindow & { listings: number; medianHours: number | null }
  /** People active in the window; buyers and renters among them (a person can be both). */
  seekers: HeadlineWindow & { active: number; buyer: number; renter: number }
  /** From the newest daily summary carrying the boost report (A7) and claim limit (A4). */
  summary: {
    date: string
    attachRate: { window: HeadlineWindow; newListings: number; boosted: number; rate: number | null } | null
    lift: {
      measured: number
      vsSimilar: { boosts: number; lift: number | null }
      vsBefore: { boosts: number; lift: number | null }
    } | null
    realtorClaimLimit: { month: string; limit: number; realtorsAtLimit: number }
  } | null
}

/** Arrivals through a shared link, by destination (AN-03 `via`). */
export type HookShareDestination = 'whatsapp' | 'facebook' | 'whatsapp_estado' | 'instagram_story' | 'ficha_qr' | 'share'

/** One Lima week (Monday–Sunday) of hook counts, team left out (AN-05a, platform spec 04 §7). */
export interface HookWeek {
  /** Its Monday. */
  week: string
  /** Its Sunday, or yesterday when the week is not over. */
  to: string
  partial: boolean
  shares: Record<HookShareDestination, number>
  sharesTotal: number
  reportsSent: number
  reportsOpened: number
  reportOpens: number
  leadsNew: number
  visitsBooked: number
}

/** The hooks per week. Absent on documents built before AN-05a; null on a night they could not be built. */
export interface DashboardHooks {
  from: string
  to: string
  /** Oldest first, 12 weeks. */
  weeks: HookWeek[]
  /** First day any record of each line exists (null: none yet). A week ending before it could not count. */
  since: {
    shares: Record<HookShareDestination, string | null>
    reportsSent: string | null
    reportOpens: string | null
    leadsNew: string | null
    visitsBooked: string | null
  }
  /** The server switch behind each hook that night; null when unreadable. */
  switches: { shareKit: boolean | null; ownerReports: boolean | null; leads: boolean | null; visits: boolean | null }
}

/** One Lima month of money in US$ (AN-05): Negocio invoices, Destacar, refunds on the month refunded. */
export interface NegocioMonth {
  month: string
  negocioUSD: number
  destacarUSD: number
  refundsUSD: number
  netUSD: number
  invoices: number
}

/**
 * The Negocio side for the team (AN-05, platform spec 03 §11): counts and dollars only, team accounts left out
 * (ADR-050). No names, emails or ids of anyone. Absent on documents built before AN-05; null on a night it failed.
 */
export interface NegocioNumbers {
  today: string
  inmobiliarias: { open: number; withPlan: number; pastDue: number; ended: number }
  seats: { paid: number; used: number; asistente: number; asesores: number }
  aiConnections: {
    total: number
    active: number
    usedLastWeek: number
    byStatus: Record<string, number>
    byProvider: Record<'claude' | 'chatgpt' | 'other', number>
  }
  /** Oldest first, twelve months ending with this one. */
  months: NegocioMonth[]
  /** La asistente's WhatsApp messages sent, by Lima month (the counter that caps her at 950). */
  asistenteMonths: Array<{ month: string; messages: number; asesores: number }>
  series: {
    inmobiliariasNew: DailySeries
    plans: DailySeries
    seatsPaid: DailySeries
    seatsUsed: DailySeries
    asistenteSeats: DailySeries
    aiConnectionsActive: DailySeries
    aiConnectionsNew: DailySeries
    revenueNegocioUSD: DailySeries
    refundsNegocioUSD: DailySeries
    invoicesPaid: DailySeries
    revenueDestacarUSD: DailySeries
    refundsDestacarUSD: DailySeries
    asistenteTurns: DailySeries
    asistenteCostUSD: DailySeries
    asistenteActive: DailySeries
    leadsNew: DailySeries
    visitsBooked: DailySeries
  }
  since: { invoices: string | null; seats: string | null; asistenteDays: string | null }
  ignoredCurrency: number
}

/** dashboardSeries/current, rebuilt nightly by the buildDashboardSeries Cloud Function. */
export interface DashboardSeries {
  today: string
  generatedAt: Date
  series: {
    views: DailySeries
    verifiedNew: DailySeries
    activeListings: DailySeries
    spendUSD: DailySeries
    accountsNew: DailySeries
    contactsReal: DailySeries
    checkoutsStarted: DailySeries
    checkoutsPaid: DailySeries
    revenuePEN: DailySeries
    /** Refunds on the day refunded (absent in documents built before 2026-10-31). */
    refundsPEN?: DailySeries
    refundsCount?: DailySeries
    /** People who could not get their SMS code, once per person per day (absent before 2026-11-09). */
    smsFailedPeople?: DailySeries
  }
  /** Null when Google Analytics was unavailable (always on staging). */
  analytics: {
    installs: DailySeries
    uninstalls: DailySeries
    webUsers: DailySeries
    appUsers: DailySeries
    metaInstalls: DailySeries
    installsBySource: Record<string, Record<string, number>>
  } | null
  listings: SeriesListing[]
  /** Listings marked sold / rented right now, team excluded. Absent on documents built before 2026-10-20. */
  closed?: { sold: number; rented: number }
  /** "¿Lo vendiste gracias a Oqupa?" answers, newest first, team excluded. */
  closeSurveys?: CloseSurveyRow[]
  /** Absent on documents built before 2026-10-20 evening. */
  closeCounts?: CloseCounts
  headline?: DashboardHeadline
  /** Punto de control: three numbers by Lima month. Absent on documents built before 2026-11-01. */
  checkpoint?: Checkpoint
  /** Ganchos (AN-05a). */
  hooks?: DashboardHooks | null
  /** Negocio numbers for the team (AN-05). */
  negocio?: NegocioNumbers | null
  metaReported: { installs?: number; spendUSD?: number } | null
  since: { snapshots: string | null; contactLog: string | null; analytics: string | null; phoneStepFailures?: string | null }
}

interface UseDashboardSeries {
  data: DashboardSeries | null
  isLoading: boolean
  error: string | null
}

export function useDashboardSeries(): UseDashboardSeries {
  const [data, setData] = useState<DashboardSeries | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    getDoc(doc(db, 'dashboardSeries', 'current'))
      .then((snap) => {
        if (cancelled) return
        if (snap.exists()) {
          const raw = snap.data() as Omit<DashboardSeries, 'generatedAt'> & {
            generatedAt?: { toDate: () => Date }
          }
          setData({ ...raw, generatedAt: raw.generatedAt?.toDate?.() ?? new Date() })
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { data, isLoading, error }
}
