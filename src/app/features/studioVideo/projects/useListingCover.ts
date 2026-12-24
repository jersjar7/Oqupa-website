// STU-WEB-PROJ — the picture on a project card is the first photo of its property (the listing is public to read). Remembered per
// listing; any failure just leaves the quiet placeholder.
import { useEffect, useState } from 'react'
import { card } from '@/lib/imageUrl'

const cache = new Map<string, string | null>()

export function useListingCover(listingId: string | null): string | null {
  const [url, setUrl] = useState<string | null>(listingId ? cache.get(listingId) ?? null : null)
  useEffect(() => {
    if (!listingId) return
    if (cache.has(listingId)) { setUrl(cache.get(listingId) ?? null); return }
    let alive = true
    void (async () => {
      let found: string | null = null
      try {
        const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
        const snap = await getDoc(doc(db, 'listings', listingId))
        const media = (snap.data() as { media?: { photoKeys?: unknown; thumbnailPhotoUrls?: unknown } } | undefined)?.media
        const key = Array.isArray(media?.photoKeys) ? media.photoKeys[0] : Array.isArray(media?.thumbnailPhotoUrls) ? media.thumbnailPhotoUrls[0] : null
        found = typeof key === 'string' && key ? card(key) : null
      } catch { found = null }
      cache.set(listingId, found)
      if (alive) setUrl(found)
    })()
    return () => { alive = false }
  }, [listingId])
  return url
}
