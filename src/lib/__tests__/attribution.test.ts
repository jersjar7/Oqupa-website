// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { attributionForListing, captureAttribution, signupAttribution, __testing } from '../attribution'
import { setReturnUrl } from '../utils'

/**
 * Attribution decides whether a published listing can be traced to an ad. Every
 * failure mode here is silent: the listing still publishes, the site still
 * works, and the answer to "did the money work" is quietly wrong.
 *
 * So these tests pin the behaviour that has no visible symptom — first touch
 * surviving later visits, an empty revisit not erasing a paid click, and the
 * click identifier never reaching our database.
 */

function visit(url: string, referrer = ''): void {
  const parsed = new URL(url)
  Object.defineProperty(window, 'location', {
    value: { search: parsed.search, pathname: parsed.pathname, hostname: parsed.hostname },
    writable: true,
  })
  Object.defineProperty(document, 'referrer', { value: referrer, configurable: true })
  captureAttribution()
}

describe('attribution', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('records a campaign arriving from an ad', () => {
    visit('https://oqupa.com/?utm_source=facebook&utm_medium=paid&utm_campaign=castilla-agosto&fbclid=abc123')

    const record = attributionForListing()
    expect(record).toMatchObject({
      firstSource: 'facebook',
      firstMedium: 'paid',
      firstCampaign: 'castilla-agosto',
      firstWasPaidClick: 'true',
    })
  })

  it('never keeps an owner report address: the report id is its key (NEG-05)', () => {
    visit('https://oqupa.com/informe/abcdefghijklmnopqrstuv', 'https://web.whatsapp.com/')
    const stored = window.localStorage.getItem(__testing.STORAGE_KEY) ?? ''
    expect(stored).not.toContain('abcdefghijklmnopqrstuv')
    expect(stored).toContain('"landingPath":"/informe"')
  })

  it('never stores the click identifier itself', () => {
    visit('https://oqupa.com/?fbclid=THIS_IDENTIFIES_A_PERSON')

    // fbclid is Meta's handle for an individual. Recording that it existed is
    // the useful part; keeping the value would put an advertising identifier in
    // our own database for no benefit.
    expect(JSON.stringify(attributionForListing())).not.toContain('THIS_IDENTIFIES_A_PERSON')
    expect(attributionForListing()).toMatchObject({ firstWasPaidClick: 'true' })
  })

  it('keeps the FIRST touch when the person comes back later', () => {
    visit('https://oqupa.com/?utm_source=facebook&utm_campaign=castilla-agosto&fbclid=abc')
    visit('https://oqupa.com/explorar?utm_source=google&utm_campaign=brand')

    const record = attributionForListing()
    // The ad earned the discovery; the later search earned only the return trip.
    // Crediting the last touch would show the ad producing nothing.
    expect(record).toMatchObject({
      firstSource: 'facebook',
      firstCampaign: 'castilla-agosto',
      lastSource: 'google',
      lastCampaign: 'brand',
    })
  })

  it('a plain revisit with no campaign does not erase how they arrived', () => {
    visit('https://oqupa.com/?utm_source=facebook&utm_campaign=castilla-agosto')
    visit('https://oqupa.com/explorar') // typed the address, no tags, no referrer

    // This is the common case: click the ad on Monday, return on Thursday by
    // typing the name. If the empty visit overwrote the record, every listing
    // would look organic and paid advertising would appear to do nothing.
    expect(attributionForListing()).toMatchObject({
      firstSource: 'facebook',
      lastSource: 'facebook',
    })
  })

  it('infers the channel when a link carries no campaign tags', () => {
    visit('https://oqupa.com/', 'https://l.facebook.com/')

    // Most real traffic is untagged — shared links, bios, reposts. "Came from
    // Facebook" beats "unknown" when the question is recruited vs organic.
    expect(attributionForListing()).toMatchObject({ firstSource: 'facebook' })
  })

  it('ignores internal navigation as a source', () => {
    visit('https://oqupa.com/explorar', 'https://oqupa.com/')

    // Moving between our own pages is not an arrival.
    expect(attributionForListing()).toBeNull()
  })

  it('gives nothing rather than something wrong when there is no signal', () => {
    visit('https://oqupa.com/')
    expect(attributionForListing()).toBeNull()
  })

  it('forgets a first touch older than the window', () => {
    visit('https://oqupa.com/?utm_source=facebook&utm_campaign=old')

    const stored = JSON.parse(window.localStorage.getItem(__testing.STORAGE_KEY)!)
    const tooOld = new Date(Date.now() - (__testing.FIRST_TOUCH_TTL_DAYS + 1) * 86_400_000)
    stored.first.at = tooOld.toISOString()
    window.localStorage.setItem(__testing.STORAGE_KEY, JSON.stringify(stored))

    // Crediting a listing to an ad seen four months ago is a fiction.
    expect(attributionForListing()).toBeNull()
  })

  it('survives storage being unavailable', () => {
    const original = window.localStorage.setItem
    window.localStorage.setItem = () => {
      throw new Error('QuotaExceeded / private browsing')
    }

    // Safari private mode and locked-down browsers throw here. Measurement must
    // never be the reason someone cannot publish a property.
    expect(() => visit('https://oqupa.com/?utm_source=facebook')).not.toThrow()

    window.localStorage.setItem = original
  })

  // ── inferSource branches ────────────────────────────────────────────────

  it('infers google from a google.com referrer', () => {
    visit('https://oqupa.com/', 'https://www.google.com/search?q=oqupa')
    expect(attributionForListing()).toMatchObject({ firstSource: 'google' })
  })

  // ── Instagram is its own source, not Facebook (2026-11-22) ─────────────

  it.each([
    'https://www.instagram.com/oqupa/',
    'https://instagram.com/',
    'https://l.instagram.com/?u=https%3A%2F%2Foqupa.com%2F',
    'https://m.instagram.com/',
    'https://ig.me/oqupa',
  ])('infers instagram from %s', (referrer) => {
    expect(__testing.inferSource(referrer)).toBe('instagram')
  })

  it.each([
    'https://www.facebook.com/oqupa',
    'https://l.facebook.com/l.php?u=https%3A%2F%2Foqupa.com',
    'https://lm.facebook.com/l.php?u=https%3A%2F%2Foqupa.com',
    'https://m.facebook.com/',
    'https://fb.com/oqupa',
    'https://web.fb.com/',
    'https://fb.me/oqupa',
  ])('keeps facebook for %s', (referrer) => {
    expect(__testing.inferSource(referrer)).toBe('facebook')
  })

  it('does not treat a look-alike host as instagram', () => {
    expect(__testing.inferSource('https://instagram.com.evil.example/')).not.toBe('instagram')
    expect(__testing.inferSource('https://notinstagram.com/')).not.toBe('instagram')
  })

  it('an Instagram referrer with no UTM saves firstSource instagram', () => {
    visit('https://oqupa.com/', 'https://l.instagram.com/?u=https%3A%2F%2Foqupa.com%2F')
    expect(attributionForListing()).toMatchObject({ firstSource: 'instagram', lastSource: 'instagram' })
  })

  it('an explicit utm_source wins over an Instagram referrer, as written', () => {
    visit('https://oqupa.com/?utm_source=facebook&utm_medium=paid_social', 'https://l.instagram.com/')
    expect(attributionForListing()).toMatchObject({ firstSource: 'facebook', firstMedium: 'paid_social' })
  })

  it('keeps utm_source=instagram exactly as given', () => {
    visit('https://oqupa.com/?utm_source=instagram&utm_medium=paid_social&utm_campaign=oq-own-251201_reel-test_v1')
    expect(attributionForListing()).toMatchObject({
      firstSource: 'instagram',
      firstMedium: 'paid_social',
      firstCampaign: 'oq-own-251201_reel-test_v1',
    })
  })

  it('infers tiktok from a tiktok.com referrer', () => {
    visit('https://oqupa.com/', 'https://www.tiktok.com/@oqupa')
    expect(attributionForListing()).toMatchObject({ firstSource: 'tiktok' })
  })

  it('infers whatsapp from a wa.me referrer', () => {
    visit('https://oqupa.com/', 'https://wa.me/51999999999')
    expect(attributionForListing()).toMatchObject({ firstSource: 'whatsapp' })
  })

  it('uses the raw hostname as source for unrecognised referrers', () => {
    visit('https://oqupa.com/', 'https://remax.com.pe/propiedades')
    // remax.com.pe strips www. then matches none of the known channels
    expect(attributionForListing()).toMatchObject({ firstSource: 'remax.com.pe' })
  })

  it('inferSource returns null for empty referrer', () => {
    // Empty referrer with no campaign → isEmpty, nothing recorded
    visit('https://oqupa.com/')
    expect(attributionForListing()).toBeNull()
  })

  // ── isInternal catch (malformed URL) ───────────────────────────────────

  it('does not treat a malformed referrer as internal', () => {
    // A referrer that throws in new URL() — must be treated as non-internal
    // (but also has no inferrable source), so isEmpty → nothing stored.
    visit('https://oqupa.com/publicar', 'not-a-valid-url')
    expect(attributionForListing()).toBeNull()
  })

  // ── read() catch (corrupted JSON in localStorage) ──────────────────────

  it('treats corrupted JSON in localStorage as a fresh session', () => {
    // Write corrupt data directly — read() must not throw and must return null.
    window.localStorage.setItem(__testing.STORAGE_KEY, 'NOT_VALID_JSON{{{')
    // A new campaign visit after corrupt storage should record correctly.
    visit('https://oqupa.com/?utm_source=facebook&utm_campaign=new-start')
    expect(attributionForListing()).toMatchObject({
      firstSource: 'facebook',
      firstCampaign: 'new-start',
    })
  })

  // ── attributionForListing: only timestamps, no identifiable source ─────

  it('returns null from attributionForListing when stored record has no source/campaign/clickId on either touch', () => {
    // Force-write a record that has `at` timestamps but zero signal fields.
    // This exercises the early-exit inside attributionForListing().
    const emptyTouch = {
      source: null, medium: null, campaign: null, content: null,
      term: null, clickId: null, referrer: null,
      landingPath: '/explorar', at: new Date().toISOString(),
    }
    window.localStorage.setItem(
      __testing.STORAGE_KEY,
      JSON.stringify({ first: emptyTouch, last: emptyTouch }),
    )
    expect(attributionForListing()).toBeNull()
  })

  // ── lastWasPaidClick flag ───────────────────────────────────────────────

  it('sets lastWasPaidClick when the last touch has a gclid', () => {
    visit('https://oqupa.com/?utm_source=facebook&utm_campaign=first')
    visit('https://oqupa.com/explorar?utm_source=google&gclid=GOOGLE_CLICK_ID')
    expect(attributionForListing()).toMatchObject({
      firstSource: 'facebook',
      lastWasPaidClick: 'true',
    })
    // The click id value itself must not be stored.
    expect(JSON.stringify(attributionForListing())).not.toContain('GOOGLE_CLICK_ID')
  })

  // ── read(): localStorage contains JSON without first.at ────────────────────

  it('treats stored JSON without first.at as a fresh session', () => {
    // Write a record that has first/last but no `at` field on first.
    window.localStorage.setItem(
      __testing.STORAGE_KEY,
      JSON.stringify({ first: { source: 'facebook' }, last: { source: 'google' } }),
    )
    // read() should return null (no at field), so attributionForListing() returns null.
    expect(attributionForListing()).toBeNull()
  })

  // ── plain revisit from our own domain stores nothing ──────────────────────

  it('stores nothing for an internal page navigation with no campaign', () => {
    // A link from one oqupa.com page to another — isInternal strips the referrer,
    // no campaign params → nothing to attribute.
    visit('https://oqupa.com/publicar', 'https://oqupa.com/explorar')
    expect(attributionForListing()).toBeNull()
  })

  // ── inferSource line 85: hostname === window.location.hostname ─────────────
  //
  // `captureAttribution` calls `isInternal()` before `inferSource`, which means
  // internal referrers are stripped to '' before inferSource ever sees them.
  // Line 85 is therefore only reachable by calling __testing.inferSource()
  // directly with an internal URL while window.location.hostname is set.

  it('inferSource returns null when the referrer hostname matches window.location.hostname (line 85)', () => {
    // Set window.location.hostname to simulate being on oqupa.com
    Object.defineProperty(window, 'location', {
      value: { search: '', pathname: '/', hostname: 'oqupa.com' },
      writable: true,
    })
    // Call inferSource directly with a referrer from the same host
    const result = __testing.inferSource('https://oqupa.com/explorar')
    expect(result).toBeNull()
  })
})

// A12b — where a new ACCOUNT came from. Saved once, in the write that creates
// the user document; the security rules refuse any key outside this set and
// any value over 200 characters, so these tests pin the shape the rules accept.
describe('signupAttribution', () => {
  const RULE_KEYS = [
    'firstSource', 'firstMedium', 'firstCampaign', 'firstAt', 'firstWasPaidClick',
    'lastSource', 'lastMedium', 'lastCampaign', 'lastAt', 'lastWasPaidClick',
    'refListingId', 'platform', 'door',
  ]

  beforeEach(() => {
    window.localStorage.clear()
  })

  it('carries the campaign, the platform and the door', () => {
    visit('https://oqupa.com/?utm_source=facebook&utm_campaign=piura-flyer&fbclid=abc')
    expect(signupAttribution('google')).toMatchObject({
      firstSource: 'facebook',
      firstCampaign: 'piura-flyer',
      firstWasPaidClick: 'true',
      platform: 'web',
      door: 'google',
    })
  })

  it('still says which door and platform when nothing is known about the source', () => {
    expect(signupAttribution('email')).toEqual({ platform: 'web', door: 'email' })
  })

  it('names the listing the person was trying to contact', () => {
    visit('https://oqupa.com/?utm_source=whatsapp')
    setReturnUrl('/property/abc123#contactar')
    expect(signupAttribution('email').refListingId).toBe('abc123')
  })

  it('falls back to the shared listing link they arrived on', () => {
    visit('https://oqupa.com/property/shared999?utm_source=share&utm_medium=app')
    expect(signupAttribution('apple')).toMatchObject({
      refListingId: 'shared999',
      lastSource: 'share',
      lastMedium: 'app',
    })
  })

  it('does not name a listing when sign-up began from Publicar', () => {
    setReturnUrl('/app/listings/new')
    expect(signupAttribution('email').refListingId).toBeUndefined()
  })

  it('only uses keys the security rules accept, each short enough', () => {
    visit(
      `https://oqupa.com/property/l1?utm_source=${'s'.repeat(150)}&utm_campaign=c&utm_content=x&utm_term=y&fbclid=z`,
      `https://${'a'.repeat(250)}.example.com/`,
    )
    const record = signupAttribution('google')
    for (const [key, value] of Object.entries(record)) {
      expect(RULE_KEYS).toContain(key)
      expect(typeof value).toBe('string')
      expect(value.length).toBeLessThanOrEqual(200)
    }
  })

  it('never stores the click identifier', () => {
    visit('https://oqupa.com/?fbclid=THIS_IDENTIFIES_A_PERSON')
    expect(JSON.stringify(signupAttribution('email'))).not.toContain('THIS_IDENTIFIES_A_PERSON')
  })

  // A12b review round 2: the rules refuse the WHOLE create over one bad field,
  // so a mangled listing link must drop only the listing, not everything.
  it('drops a listing id the rules would refuse, and keeps the rest', () => {
    visit('https://oqupa.com/?utm_source=whatsapp')
    setReturnUrl('/property/abc123).#contactar')
    const record = signupAttribution('email')
    expect(record.refListingId).toBeUndefined()
    expect(record.firstSource).toBe('whatsapp')
  })

  it('survives a corrupted record in browser storage', () => {
    window.localStorage.setItem(__testing.STORAGE_KEY, JSON.stringify({ first: { at: new Date().toISOString(), source: 5 } }))
    expect(signupAttribution('google')).toEqual({ platform: 'web', door: 'google' })
  })
})
