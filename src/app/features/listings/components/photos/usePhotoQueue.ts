import { useState, useCallback, useEffect, useRef } from 'react'

export type PhotoItem = { id: string } & (
  | { type: 'existing'; url: string; blurHash: string }
  | { type: 'new'; file: File }
)

/** The same on the app and the website (ADR-043 D8). */
export const MAX_PHOTOS = 50

export interface SubmitData {
  photos: File[]
  existingPhotoUrls: string[]
  existingPhotoBlurHashes: string[]
  photoOrder: Array<{ type: 'existing' | 'new'; index: number }>
}

interface InitialPhotos {
  existingPhotoUrls: string[]
  existingPhotoBlurHashes: string[]
  photos: File[]
}

export interface PhotoQueue {
  items: PhotoItem[]
  previewUrls: Map<File, string>
  addFiles: (files: File[]) => void
  remove: (index: number) => void
  reorder: (fromIndex: number, toIndex: number) => void
  /** Keep only these photos, in this order (PUB-04b: the grid's new order, or one removed). */
  setOrder: (ids: string[]) => void
  /** Put a removed photo back where it was (Deshacer), if there is room. */
  restore: (item: PhotoItem, index: number) => void
  toSubmitData: () => SubmitData
}

export function usePhotoQueue(initial: InitialPhotos): PhotoQueue {
  const counterRef = useRef(0)
  const nextId = useCallback(() => `photo-${counterRef.current++}`, [])

  const [items, setItems] = useState<PhotoItem[]>(() => {
    const existing: PhotoItem[] = initial.existingPhotoUrls.map((url, i) => ({
      id: `photo-${counterRef.current++}`,
      type: 'existing',
      url,
      blurHash: initial.existingPhotoBlurHashes[i] ?? '',
    }))
    const newPhotos: PhotoItem[] = initial.photos.map((file) => ({
      id: `photo-${counterRef.current++}`,
      type: 'new',
      file,
    }))
    return [...existing, ...newPhotos]
  })

  const addFiles = useCallback(
    (files: File[]) => {
      setItems((prev) => {
        const remaining = MAX_PHOTOS - prev.length
        const newItems: PhotoItem[] = files
          .slice(0, remaining)
          .map((file) => ({ id: nextId(), type: 'new' as const, file }))
        return [...prev, ...newItems]
      })
    },
    [nextId]
  )

  const remove = useCallback((index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index))
  }, [])

  const reorder = useCallback((fromIndex: number, toIndex: number) => {
    setItems((prev) => {
      if (fromIndex === toIndex) return prev
      if (fromIndex < 0 || fromIndex >= prev.length) return prev
      if (toIndex < 0 || toIndex >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved!)
      return next
    })
  }, [])

  const setOrder = useCallback((ids: string[]) => {
    setItems((prev) => {
      const byId = new Map(prev.map((it) => [it.id, it]))
      return ids.map((id) => byId.get(id)).filter((it): it is PhotoItem => !!it)
    })
  }, [])

  const restore = useCallback((item: PhotoItem, index: number) => {
    setItems((prev) => {
      if (prev.some((it) => it.id === item.id) || prev.length >= MAX_PHOTOS) return prev
      const at = Math.min(Math.max(0, index), prev.length)
      return [...prev.slice(0, at), item, ...prev.slice(at)]
    })
  }, [])

  // One preview per new photo, released from memory when the photo is
  // removed and when the page goes away (before, none was ever released, and
  // every visit to this page made a fresh copy of every photo).
  const urlsRef = useRef(new Map<File, string>())
  const [previewUrls, setPreviewUrls] = useState<Map<File, string>>(() => new Map())
  useEffect(() => {
    const previous = urlsRef.current
    const next = new Map<File, string>()
    for (const item of items) {
      if (item.type === 'new' && !next.has(item.file)) {
        next.set(item.file, previous.get(item.file) ?? URL.createObjectURL(item.file))
      }
    }
    for (const [file, url] of previous) {
      if (!next.has(file)) URL.revokeObjectURL(url)
    }
    urlsRef.current = next
    setPreviewUrls(next)
  }, [items])
  useEffect(
    () => () => {
      for (const url of urlsRef.current.values()) URL.revokeObjectURL(url)
      urlsRef.current = new Map()
    },
    [],
  )

  const toSubmitData = useCallback((): SubmitData => {
    const existingPhotoUrls: string[] = []
    const existingPhotoBlurHashes: string[] = []
    const photos: File[] = []
    const photoOrder: SubmitData['photoOrder'] = []
    for (const item of items) {
      if (item.type === 'existing') {
        photoOrder.push({ type: 'existing', index: existingPhotoUrls.length })
        existingPhotoUrls.push(item.url)
        existingPhotoBlurHashes.push(item.blurHash)
      } else {
        photoOrder.push({ type: 'new', index: photos.length })
        photos.push(item.file)
      }
    }
    return { photos, existingPhotoUrls, existingPhotoBlurHashes, photoOrder }
  }, [items])

  return {
    items,
    previewUrls,
    addFiles,
    remove,
    reorder,
    setOrder,
    restore,
    toSubmitData,
  }
}
