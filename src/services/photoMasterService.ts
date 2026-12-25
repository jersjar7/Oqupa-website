/**
 * PHOTO-MASTER (ADR-115, Jerson 2026-12-24): after a listing is published, a second, larger PRIVATE copy of each photo
 * (at most 4096 px) is sent for Estudio's video editor. The photo people see is not touched, and nothing here is ever
 * shown: publishing has already finished, one photo travels at a time, a failure is retried twice and then left alone.
 *
 * The copy is drawn again from its pixels, so it carries no location or phone details, and stands the right way up. The
 * server refuses one that does not (oqupa/functions/lib/photo-masters.js), and refuses anybody but the photo's owner.
 */
import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase'

export const MASTER_MAX_SIDE = 4096
export const MASTER_MAX_BYTES = 8 * 1024 * 1024
/** The photo people see is shrunk to this (storageService): an original no larger has nothing to add. */
const NORMAL_MAX_SIDE = 1920
/** A photo of 100 megapixels or more is larger than this, and opening one can exhaust a phone's memory. */
const ORIGINAL_MAX_BYTES = 25 * 1024 * 1024
const RETRY_AFTER_MS = [5_000, 30_000]
const PUT_TIMEOUT_MS = 5 * 60_000

export interface PhotoMasterItem {
  /** The photo as the person chose it. */
  file: File
  /** The key of the normal photo, already stored. */
  objectKey: string
}

export interface LargePhoto {
  blob: Blob
  width: number
  height: number
}

/** The size that fits `max` on the long side; never larger than the photo. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/**
 * A JPEG with only the picture: Safari writes an EXIF block into the pictures it makes. JFIF, a colour profile and
 * Adobe's colour note stay; every other APP block and comment goes. Null when it cannot be read.
 */
export function cleanJpeg(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  const parts: Uint8Array[] = [bytes.subarray(0, 2)]
  const text = (at: number, n: number) => String.fromCharCode(...bytes.subarray(at, at + n))
  let at = 2
  while (at + 4 <= bytes.length) {
    const marker = bytes[at + 1]!
    if (bytes[at] !== 0xff) return null
    if (marker === 0xda) {
      parts.push(bytes.subarray(at))
      const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
      let offset = 0
      for (const p of parts) {
        out.set(p, offset)
        offset += p.length
      }
      return out
    }
    const end = at + 2 + ((bytes[at + 2]! << 8) | bytes[at + 3]!)
    if (end <= at + 3 || end > bytes.length) return null
    const isApp = marker >= 0xe0 && marker <= 0xef
    const keep =
      marker !== 0xfe &&
      (!isApp ||
        (marker === 0xe0 && text(at + 4, 4) === 'JFIF') ||
        (marker === 0xe2 && text(at + 4, 11) === 'ICC_PROFILE') ||
        (marker === 0xee && text(at + 4, 5) === 'Adobe'))
    if (keep) parts.push(bytes.subarray(at, end))
    at = end
  }
  return null
}

function draw(bitmap: ImageBitmap, width: number, height: number): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, width, height)
  return canvas
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))

/** The larger copy, or null when there is nothing to gain or this browser cannot make it. */
export async function encodeLargePhoto(file: File): Promise<LargePhoto | null> {
  if (file.size > ORIGINAL_MAX_BYTES || typeof createImageBitmap !== 'function') return null
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  let canvas: HTMLCanvasElement | null = null
  const { width, height } = fitWithin(bitmap.width, bitmap.height, MASTER_MAX_SIDE)
  try {
    if (Math.max(width, height) <= NORMAL_MAX_SIDE) return null
    canvas = draw(bitmap, width, height)
  } finally {
    bitmap.close()
  }
  if (!canvas) return null
  try {
    for (const quality of [0.88, 0.75]) {
      let blob = await toBlob(canvas, 'image/webp', quality)
      // Safari cannot make WebP and answers with a PNG.
      if (blob && blob.type !== 'image/webp') {
        const jpeg = await toBlob(canvas, 'image/jpeg', quality)
        const clean = jpeg && cleanJpeg(new Uint8Array(await jpeg.arrayBuffer()))
        blob = clean ? new Blob([clean], { type: 'image/jpeg' }) : null
      }
      if (blob && blob.size <= MASTER_MAX_BYTES) return { blob, width, height }
    }
    return null
  } finally {
    canvas.width = 0 // gives the memory back at once
    canvas.height = 0
  }
}

type StepAnswer = { status: string; uploadUrl?: string }

export interface PhotoMasterDeps {
  encode: (file: File) => Promise<LargePhoto | null>
  /** One of the server's two steps (getUploadUrl). */
  step: (data: Record<string, unknown>) => Promise<StepAnswer>
  put: (url: string, blob: Blob) => Promise<void>
  wait: (ms: number) => Promise<void>
  log: (message: string) => void
}

const FINAL_ERRORS = /(permission-denied|invalid-argument|unauthenticated)$/

/** One queue: whatever is added, a single photo is opened and sent at a time. */
export function createPhotoMasterQueue(deps: PhotoMasterDeps) {
  let tail: Promise<void> = Promise.resolve()

  /** True when there is nothing more to do for this photo. */
  async function attempt(objectKey: string, large: LargePhoto): Promise<boolean> {
    const { blob, width, height } = large
    const start = await deps.step({ category: 'property-master', objectKey, size: blob.size, contentType: blob.type, width, height })
    if (start.status === 'not_ready') return false
    if (start.status !== 'ok' || !start.uploadUrl) return true
    await deps.put(start.uploadUrl, blob)
    const done = await deps.step({ category: 'property-master-done', objectKey })
    if (done.status === 'refused') deps.log('larger photo copy refused')
    return done.status !== 'missing'
  }

  async function sendOne({ file, objectKey }: PhotoMasterItem): Promise<void> {
    try {
      const large = await deps.encode(file)
      if (!large) return
      for (let tries = 0; ; tries++) {
        try {
          if (await attempt(objectKey, large)) return
        } catch (err) {
          if (FINAL_ERRORS.test(String((err as { code?: unknown } | null)?.code ?? ''))) throw err
        }
        const pause = RETRY_AFTER_MS[tries]
        if (pause === undefined) break
        await deps.wait(pause)
      }
      deps.log('larger photo copy not sent')
    } catch (err) {
      deps.log(`larger photo copy not sent: ${err instanceof Error ? err.name : 'error'}`)
    }
  }

  return {
    add(items: PhotoMasterItem[]): Promise<void> {
      for (const item of items) tail = tail.then(() => sendOne(item))
      return tail
    },
  }
}

/** The person asked her browser to save data: the copy is not worth her megabytes. */
const savingData = () =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true

const queue = createPhotoMasterQueue({
  encode: encodeLargePhoto,
  step: async (data) => (await httpsCallable<Record<string, unknown>, StepAnswer>(functions, 'getUploadUrl')(data)).data,
  put: async (url, blob) => {
    const res = await fetch(url, {
      method: 'PUT',
      body: blob,
      headers: { 'Content-Type': blob.type },
      signal: AbortSignal.timeout(PUT_TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`status ${res.status}`)
  },
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  log: (message) => console.warn(`[photo copies] ${message}`),
})

/** Sends the larger copies in the background. Call it only once the listing is saved; never await it. */
export function sendPhotoMasters(items: PhotoMasterItem[]): void {
  if (items.length === 0 || savingData()) return
  // The success screen comes first.
  setTimeout(() => void queue.add(items), 3_000)
}
