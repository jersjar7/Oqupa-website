// PRO-12 — opening the chosen file and cutting the kept square out of it.
// The browser does the decoding (EXIF rotation included); a file it cannot
// decode (a HEIC on Chrome, a PDF) is "No pudimos abrir la foto".
import type { Size } from './cropMath'

/** The saved photo is this many pixels square — the app's 400 (PRO-02). */
export const OUTPUT_SIZE = 400

export interface OpenedPhoto { url: string; img: HTMLImageElement; size: Size }

export function openPhoto(file: File): Promise<OpenedPhoto> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/') && file.type !== '') { reject(new Error('not an image')); return }
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) { URL.revokeObjectURL(url); reject(new Error('empty')); return }
      resolve({ url, img, size: { w: img.naturalWidth, h: img.naturalHeight } })
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')) }
    img.src = url
  })
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality))
}

/** The kept square as a 400 px WebP — or a JPEG where the browser cannot make WebP (Safari). */
export async function renderCrop(img: HTMLImageElement, rect: { sx: number; sy: number; size: number }): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = OUTPUT_SIZE
  canvas.height = OUTPUT_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, rect.sx, rect.sy, rect.size, rect.size, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
  const webp = await toBlob(canvas, 'image/webp', 0.85)
  if (webp && webp.type === 'image/webp') return webp
  const jpeg = await toBlob(canvas, 'image/jpeg', 0.88)
  if (jpeg && jpeg.type === 'image/jpeg') return jpeg
  throw new Error('could not encode')
}
