// PRO-12 review: a new listing carries the owner's current photo — the key the
// app and the website save, else the old photoUrl (owner-identity.js's rule).
import { describe, it, expect } from 'vitest'
import { buildPublishDocs, type PublishDocsInput } from '../publishDocs'

function input(photo: { photoKey?: string; photoUrl?: string }): PublishDocsInput {
  return {
    user: { id: 'u1', email: 'a@b.c', name: 'Ana', createdAt: new Date('2025-01-01'), updatedAt: new Date(), isActive: true, isPhoneVerified: true, isIdentityVerified: false, isVerifiedRealtor: false, claimsThisMonth: 0, claimMonth: '2026-12', ...photo },
    data: { propertyType: 'casa', operationType: 'venta', totalAreaInSquareMeters: 100, propertyAmenities: [], latitude: -5.2, longitude: -80.6, calle: 'Av. 1', urbanizacion: '', distrito: 'Piura', provincia: 'Piura', departamento: 'Piura' } as never,
    price: { amount: 1, currency: 'USD' } as never,
    propertyId: 'p1',
    media: { photoKeys: [], blurHashes: [] } as never,
    now: new Date(),
    expiresAt: new Date(),
    arrivedFrom: null as never,
    wantsRealtorHelp: false,
  }
}

describe('buildPublishDocs owner photo', () => {
  it('the saved key first', () => {
    expect(buildPublishDocs(input({ photoKey: 'user-photos/u1/2.webp', photoUrl: 'https://old/p.jpg' })).listing.ownerPhotoKey).toBe('user-photos/u1/2.webp')
  })
  it('else the old photoUrl, else none', () => {
    expect(buildPublishDocs(input({ photoUrl: 'https://old/p.jpg' })).listing.ownerPhotoKey).toBe('https://old/p.jpg')
    expect(buildPublishDocs(input({})).listing.ownerPhotoKey).toBeUndefined()
  })
})
