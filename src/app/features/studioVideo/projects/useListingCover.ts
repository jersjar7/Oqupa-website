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

// STU-UX-NAV — a project is named after its property («Casa en Castilla»), as the concept draws it (w-ea-proyectos, w-ea-crear), not
// «Video de la propiedad». The name is the listing's public title (type and district), read once per listing and remembered.
const titles = new Map<string, string | null>()
/** The remembered name of a listing, if it was already read (the search of Mis proyectos uses it). */
export const cachedListingTitle = (listingId: string | null): string | null => (listingId ? titles.get(listingId) ?? null : null)

/**
 * STU-RETRY: the listing's name, read once and remembered (the same memory as useListingInfo), for a list that waits for its names
 * before it paints, so a card never shows «Video de la propiedad» and then changes. null when it cannot be read.
 */
export async function loadListingTitle(listingId: string): Promise<string | null> {
  if (titles.has(listingId)) return titles.get(listingId) ?? null
  try {
    const { loadVideoListing } = await import('../request/videoListings')
    const l = await loadVideoListing(listingId)
    titles.set(listingId, l?.title ?? null)
    return l?.title ?? null
  } catch {
    return null
  }
}

/** `settled` (STU-RETRY): the name was read, or could not be — until then a page draws its skeleton or a title bar, never the stored
 * «Video de la propiedad» that is then replaced. */
export function useListingInfo(listingId: string | null): { cover: string | null; title: string | null; settled: boolean } {
  const cover = useListingCover(listingId)
  const [title, setTitle] = useState<string | null>(cachedListingTitle(listingId))
  const [doneFor, setDoneFor] = useState<string | null>(null)
  useEffect(() => {
    if (!listingId) return
    if (titles.has(listingId)) { setTitle(titles.get(listingId) ?? null); setDoneFor(listingId); return }
    let alive = true
    void loadListingTitle(listingId).then((t) => { if (alive) { setTitle(t); setDoneFor(listingId) } })
    return () => { alive = false }
  }, [listingId])
  const known = !!listingId && titles.has(listingId)
  return { cover, title: known ? titles.get(listingId!) ?? null : title, settled: !listingId || known || doneFor === listingId }
}
