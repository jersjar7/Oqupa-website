// DISC-19 — a record as a row: the app's icon for its type (notifications_page
// .dart _getIcon), the listing photo when the server put a thumbKey in data,
// and where a click opens (notificationPath, NOT-01).
import { describe, it, expect } from 'vitest'
import { iconKeyFor, toRowItem } from '../notificationView'
import type { NotificationRecord } from '../notificationsService'

const rec = (over: Partial<NotificationRecord> = {}): NotificationRecord => ({
  id: 'n1', title: 'Tu propiedad está publicada', body: 'Ya aparece en el mapa.', createdAt: new Date(2026, 11, 13, 12),
  isRead: false, type: 'listingPublished', data: { listingId: 'L1' }, ...over,
})
const now = new Date(2026, 11, 13, 15)

describe('the icon per type (as the app)', () => {
  it.each([
    ['realtorClaim', 'userPlus'], ['listingPublished', 'check'], ['listingReactivated', 'check'],
    ['listingExpiring', 'clock'], ['listingDeactivated', 'pause'], ['listingUpdatedByAgent', 'pencil'],
    ['listingSold', 'seal'], ['listingRented', 'seal'], ['viewMilestone', 'eye'], ['favoriteAdded', 'heart'],
    ['favoritePriceDrop', 'heart'], ['realtorApproved', 'star'], ['realtorRejected', 'x'], ['newOpportunity', 'star'],
    ['emailVerified', 'seal'], ['paymentFailed', 'alert'], ['paymentCanceled', 'alert'], ['paymentRefunded', 'card'],
    ['paymentExpired', 'card'], ['claimLimitReached', 'warning'], ['realtorAssignment', 'thumbsUp'],
    ['realtorAssignmentLost', 'thumbsUp'], ['newLead', 'bell'], ['somethingNew', 'bell'],
  ])('%s → %s', (type, key) => {
    expect(iconKeyFor(type)).toBe(key)
  })
})

describe('toRowItem', () => {
  it('title, body, time, unread and where it opens', () => {
    expect(toRowItem(rec(), now)).toMatchObject({
      id: 'n1', text: 'Tu propiedad está publicada', detail: 'Ya aparece en el mapa.', time: 'Hace 3 h', unread: true,
      path: '/property/L1',
    })
  })
  it('the listing photo from data.thumbKey, at thumbnail size', () => {
    const row = toRowItem(rec({ data: { listingId: 'L1', thumbKey: 'property-photos/p/1.webp' } }), now)
    expect(row.thumbUrl).toMatch(/property-photos\/p\/1\.webp$/)
  })
  it('no thumbKey, or a blank one: no photo', () => {
    expect(toRowItem(rec(), now).thumbUrl).toBeUndefined()
    expect(toRowItem(rec({ data: { thumbKey: '  ' } }), now).thumbUrl).toBeUndefined()
  })
  it('a record with no title reads its body as the line', () => {
    expect(toRowItem(rec({ title: '', body: 'Solo cuerpo' }), now)).toMatchObject({ text: 'Solo cuerpo', detail: undefined })
  })
})
