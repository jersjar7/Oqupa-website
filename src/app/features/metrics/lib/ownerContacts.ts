/**
 * Links for the Usuarios tab in Números (ADR-063). Pure, so they are tested
 * without a browser.
 */

/**
 * A tap-to-chat WhatsApp link for a stored number, or null when there is none.
 *
 * Numbers are saved with their country code ("+51 9…"); wa.me wants digits
 * only. A bare 9-digit Peruvian mobile (starts with 9) gets 51 in front, so an
 * older record without the code still opens the right chat instead of a
 * number in another country.
 */
export function whatsappHref(phone: string | null | undefined): string | null {
  if (!phone) return null
  let digits = phone.replace(/\D/g, '')
  if (digits.length === 9 && digits.startsWith('9')) digits = `51${digits}`
  if (digits.length < 8) return null
  return `https://wa.me/${digits}`
}

/**
 * The public listing page. Built on the site the person is using, so on
 * oqupa.com it is https://oqupa.com/property/{id} — the same pattern the share
 * button uses — and on staging it opens the staging listing that exists there.
 */
export function listingHref(listingId: string, origin: string): string {
  return `${origin.replace(/\/$/, '')}/property/${encodeURIComponent(listingId)}`
}

/** "+51 912 345 678" for reading aloud before dialing; the link uses digits. */
export function readablePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  const m = digits.match(/^51(9\d{2})(\d{3})(\d{3})$/)
  if (m) return `+51 ${m[1]} ${m[2]} ${m[3]}`
  return phone.trim()
}
