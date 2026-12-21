// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { isListingViewed, markListingViewed, resetViewedListingsCache } from '../viewedListings'

describe('viewedListings', () => {
  beforeEach(() => { localStorage.clear(); resetViewedListingsCache() })
  it('remembers an opened listing, in this browser', () => {
    expect(isListingViewed('a')).toBe(false)
    markListingViewed('a')
    expect(isListingViewed('a')).toBe(true)
    expect(JSON.parse(localStorage.getItem('oqupa:viewed-listings')!)).toEqual(['a'])
  })
  it('keeps at most 300, newest first', () => {
    for (let i = 0; i < 305; i++) markListingViewed(`l${i}`)
    expect(isListingViewed('l0')).toBe(false)
    expect(isListingViewed('l304')).toBe(true)
  })
})
