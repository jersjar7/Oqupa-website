import { describe, it, expect } from 'vitest'
import { listingHref, readablePhone, whatsappHref } from '../ownerContacts'

describe('whatsappHref — tap to chat from a phone', () => {
  it('a saved number with its country code becomes digits only', () => {
    expect(whatsappHref('+51 912 345 678')).toBe('https://wa.me/51912345678')
    expect(whatsappHref('+51912345678')).toBe('https://wa.me/51912345678')
  })
  it('a bare 9-digit Peruvian mobile gets 51, so it never dials another country', () => {
    expect(whatsappHref('912345678')).toBe('https://wa.me/51912345678')
  })
  it('a foreign number keeps its own code', () => {
    expect(whatsappHref('+1 650-555-0142')).toBe('https://wa.me/16505550142')
  })
  it('no number, no link', () => {
    expect(whatsappHref(null)).toBeNull()
    expect(whatsappHref('')).toBeNull()
    expect(whatsappHref('123')).toBeNull()
  })
})

describe('listingHref — the public listing page', () => {
  it('on oqupa.com it is the same URL the share button uses', () => {
    expect(listingHref('L1', 'https://oqupa.com')).toBe('https://oqupa.com/property/L1')
  })
  it('on staging it opens the staging listing', () => {
    expect(listingHref('L1', 'https://oqupa-staging.web.app/')).toBe('https://oqupa-staging.web.app/property/L1')
  })
})

describe('readablePhone', () => {
  it('groups a Peruvian mobile for reading', () => {
    expect(readablePhone('+51912345678')).toBe('+51 912 345 678')
  })
  it('leaves anything else as saved', () => {
    expect(readablePhone('+1 650-555-0142')).toBe('+1 650-555-0142')
  })
})
