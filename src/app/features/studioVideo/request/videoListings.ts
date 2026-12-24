// STU-WEB-REQ — the properties she may make a video of: her own active listings, or her inmobiliaria's. Only what the public
// rules already let anyone read (active listings and their properties); the server checks again at the request (a listing
// that is not hers reads as missing, an inactive one is refused).
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { listingFromDoc, propertyFromDoc } from '@/services/firestoreService'
import { listingTitle } from '@/app/features/ownerReport/sender'

export interface VideoListing { id: string; title: string; photos: number; photoRef: string | null }

const MAX = 200

function photosOf(media: { photoKeys?: string[]; propertyPhotoUrls?: string[] } | undefined): string[] {
  const m = media ?? {}
  return (m.photoKeys && m.photoKeys.length ? m.photoKeys : m.propertyPhotoUrls) ?? []
}

export async function loadVideoListings(args: { uid: string; inmId: string | null }): Promise<VideoListing[]> {
  const q = args.inmId
    ? query(collection(db, 'listings'), where('inmId', '==', args.inmId), where('status', '==', 'active'), limit(MAX))
    : query(collection(db, 'listings'), where('ownerId', '==', args.uid), where('status', '==', 'active'), limit(MAX))
  const snap = await getDocs(q)
  const listings = snap.docs.map((d) => listingFromDoc(d.id, d.data() as Record<string, unknown>))
  const ids = [...new Set(listings.map((l) => l.propertyId))]
  const props = new Map<string, ReturnType<typeof propertyFromDoc>>()
  await Promise.all(ids.map(async (id) => {
    const s = await getDoc(doc(db, 'properties', id))
    if (s.exists()) props.set(id, propertyFromDoc(s.id, s.data() as Record<string, unknown>))
  }))
  return listings
    .filter((l) => props.has(l.propertyId))
    .map((l) => {
      const p = props.get(l.propertyId)!
      const photos = photosOf(l.media)
      return { id: l.id, title: listingTitle(p.propertyType, p.location?.distrito), photos: photos.length, photoRef: photos[0] ?? null }
    })
}

/** One listing's name and photo count, for the pages that follow the request. */
export async function loadVideoListing(listingId: string): Promise<VideoListing | null> {
  const s = await getDoc(doc(db, 'listings', listingId))
  if (!s.exists()) return null
  const l = listingFromDoc(s.id, s.data() as Record<string, unknown>)
  const ps = await getDoc(doc(db, 'properties', l.propertyId))
  if (!ps.exists()) return null
  const p = propertyFromDoc(ps.id, ps.data() as Record<string, unknown>)
  const photos = photosOf(l.media)
  return { id: l.id, title: listingTitle(p.propertyType, p.location?.distrito), photos: photos.length, photoRef: photos[0] ?? null }
}
