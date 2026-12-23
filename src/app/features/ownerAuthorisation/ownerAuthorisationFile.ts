// LST-10b — Moderar opens the owner's authorisation: the server checks the area, logs the opening and returns the
// bytes with their REAL type (a PDF or a photo, judged by the bytes when it was sent). Opened as a blob in a new tab.
import { callOps } from '../equipoOqupa/opsApi'

export interface OpenedFile { name: string; contentType: string; size: number; base64: string }

const SAFE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

export const fetchAuthorisationFile = (caseId: string) => callOps<OpenedFile>('getOwnerAuthorisationFile', { caseId })

/** Opens the file in a new tab. A type that is not a PDF or a photo is never opened. */
export function openBlob(f: OpenedFile): boolean {
  if (!SAFE_TYPES.includes(f.contentType)) return false
  const bin = atob(f.base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i)
  const url = URL.createObjectURL(new Blob([bytes], { type: f.contentType }))
  // No `noopener` feature: it makes window.open answer null even when the tab opened. The opener is cut after.
  const w = window.open(url, '_blank')
  if (w) w.opener = null
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return !!w
}
