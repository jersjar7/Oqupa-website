// NEG-22 — what «Tu página y QR» and «Editar página» read and change.
//
//   inmobiliariaStats/{inmId}_{YYYY-MM}  this month's visits to the page and
//                                        those from the QR — the admins only
//                                        (rules), written only by the server.
//   inmobiliaria.updateProfile           name, about, WhatsApp, logo, cover and
//                                        the Modo vitrina settings — an admin,
//                                        checked by the server (gateway).
//   getUploadUrl {category: 'company'}   a logo or cover upload slot — the
//                                        admins of an open inmobiliaria.
//   recordCompanyPageVisit               one opening of the public page (and
//                                        whether it came from the QR).
import { doc, getDoc } from 'firebase/firestore'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { db, functions } from '@/lib/firebase'
import { getOrCreateClientId } from '@/lib/clientId'
import imageCompression from 'browser-image-compression'
import { call, newIdempotencyKey, type Result } from '@/app/features/inmobiliaria/services/membershipService'
import type { VitrinaSettings } from '@/app/features/companyPages/lib/publicPages'

const REGION = 'southamerica-east1'

export interface PageStats {
  pageVisits: number
  qrVisits: number
}

const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)

/** This month's numbers; a month nobody visited is zero. */
export async function readPageStats(inmId: string, month: string): Promise<PageStats> {
  const snap = await getDoc(doc(db, 'inmobiliariaStats', `${inmId}_${month}`))
  const d = snap.exists() ? (snap.data() as Record<string, unknown>) : {}
  return { pageVisits: count(d.pageVisits), qrVisits: count(d.qrVisits) }
}

export interface ProfileChange {
  name?: string
  about?: string
  /** The 9 digits, or '' to take it off the page. */
  whatsapp?: string
  logoKey?: string | null
  coverKey?: string | null
  vitrina?: Partial<VitrinaSettings>
}

/** One change to the page. The same key on a retry: a lost answer is never a second change. */
export async function updateProfile(inmId: string, change: ProfileChange, idempotencyKey = newIdempotencyKey()): Promise<Result<{ changed: string[] }>> {
  const out = await call({
    command: 'inmobiliaria.updateProfile',
    accountKey: `inm_${inmId}`,
    target: { kind: 'inmobiliaria', id: inmId },
    args: change,
    idempotencyKey,
  })
  if (!out.ok) return out
  const changed = Array.isArray(out.data.changed) ? out.data.changed.filter((c): c is string => typeof c === 'string') : []
  return { ok: true, changed }
}

/** A logo or cover: made smaller, uploaded to this inmobiliaria's folder; answers its key. */
export async function uploadPageImage(inmId: string, file: File): Promise<string> {
  // Always a webp of at most 1 MB: the server signs exactly that type and size.
  const compressed = await imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1920, useWebWorker: true, fileType: 'image/webp' })
  const fn = httpsCallable<
    { category: 'company'; entityId: string; fileCount: number; contentType: string; sizes: number[] },
    { uploads: Array<{ uploadUrl: string; objectKey: string }> }
  >(functions, 'getUploadUrl')
  const { data } = await fn({ category: 'company', entityId: inmId, fileCount: 1, contentType: 'image/webp', sizes: [compressed.size] })
  const slot = data.uploads[0]
  if (!slot) throw new Error('no upload slot')
  const res = await fetch(slot.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/webp' }, body: compressed })
  if (!res.ok) throw new Error(`upload ${res.status}`)
  return slot.objectKey
}

// One count per page load and inmobiliaria: a re-render or the move to the
// page's own address never counts twice.
const counted = new Set<string>()

/** The public page was opened (and whether from the QR). Never throws; a failure is simply not counted. */
export async function recordPageVisit(inmId: string, qr: boolean): Promise<void> {
  if (counted.has(inmId)) return
  counted.add(inmId)
  try {
    const fn = httpsCallable(getFunctions(undefined, REGION), 'recordCompanyPageVisit')
    await fn({ inmId, qr, deviceId: getOrCreateClientId() })
  } catch {
    // Not counted; the page itself is unaffected.
  }
}

export const __testing = { reset: () => counted.clear() }
