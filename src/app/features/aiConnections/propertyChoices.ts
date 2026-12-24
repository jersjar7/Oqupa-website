// IA-22 (w-ia-edit-res) — the properties she may limit a connection to, and her inmobiliaria's groups. The same
// lists the consent page offered (the server re-checks every id on save, so a choice that is not hers is refused).
// Personal: what she owns or answers for. Company: the inmobiliaria's own list (an administrator: all of it; an
// asesor: the ones in her charge). Never throws: a failed read is `null`.
import { firestoreService } from '@/services/firestoreService'
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import type { ListingChoice } from '@/app/features/aiConsent/consentModel'
import { listCompanyListings, loadRows } from '@/app/features/negocio/services/negocioService'
import { listGroups } from '@/app/features/negocio/services/groupsService'
import { newIdempotencyKey } from '@/app/features/inmobiliaria/services/membershipService'

export interface Choices {
  listings: ListingChoice[]
  groups: { id: string; name: string }[]
}

const SYMBOL: Record<string, string> = { PEN: 'S/', USD: 'US$' }

export function priceText(amount: number | null | undefined, currency: string | null | undefined, rental = false): string | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return null
  return `${SYMBOL[currency ?? ''] ?? 'S/'} ${amount.toLocaleString('en-US')}${rental ? ' al mes' : ''}`
}

export function titleText(propertyType: string | null | undefined, place: string | null | undefined): string {
  const label = (propertyType && (PROPERTY_TYPE_LABELS as Record<string, string>)[propertyType]) || 'Propiedad'
  return place ? `${label} · ${place}` : label
}

export async function loadChoices(who: { uid: string; company: { inmId: string; role: 'admin' | 'asesor' } | null }): Promise<Choices | null> {
  try {
    if (!who.company) {
      const [own, repr] = await Promise.all([
        firestoreService.getUserListingsWithProperties(who.uid),
        firestoreService.getAgentAssignedListingsWithProperties(who.uid),
      ])
      const seen = new Set<string>()
      const listings: ListingChoice[] = []
      for (const { listing, property } of [...own, ...repr]) {
        if (seen.has(listing.id) || listing.status === 'draft') continue
        seen.add(listing.id)
        listings.push({
          id: listing.id,
          title: titleText(property.propertyType, property.location?.distrito || property.location?.urbanizacion),
          price: priceText(listing.price?.amount, listing.price?.currency, listing.operationType === 'alquiler'),
          photoKey: listing.media?.photoKeys?.[0] ?? null,
        })
      }
      return { listings, groups: [] }
    }
    const { inmId, role } = who.company
    const listed = await listCompanyListings(inmId)
    if (!listed.ok) return null
    const mine = role === 'admin' ? listed.listings : listed.listings.filter((l) => l.aTuCargo)
    const rows = await loadRows(mine, false)
    const groups = await listGroups(inmId, newIdempotencyKey())
    return {
      listings: rows.map((r) => ({
        id: r.id,
        title: titleText(r.propertyType, r.district || r.urbanizacion),
        price: priceText(r.price?.amount, r.price?.currency, r.operationType === 'alquiler'),
        photoKey: r.photoKey,
      })),
      groups: groups && groups.ok ? groups.groups.map((g) => ({ id: g.id, name: g.name })) : [],
    }
  } catch {
    return null
  }
}
