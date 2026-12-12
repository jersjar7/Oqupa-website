// PUB-03 follow-up: the description's letters are counted the way the
// server's command gateway counts them (functions/lib/gateway/commands/
// listing-update.js: trimmed, then Intl.Segmenter graphemes — one emoji = 1;
// over 10000 UTF-16 units refused outright), so the website never accepts a
// description the server refuses. String.length took "👍🏽" as 4 letters.
import { describe, it, expect } from 'vitest'
import { descriptionHint, descriptionLetters, descriptionLettersWithoutSegmenter, step2Schema, fullListingSchema } from '../listingSchema'

const TEN_EMOJI = '👍🏽'.repeat(10) // 40 UTF-16 units, 10 letters
const TWENTY_WITH_EMOJI = `${'a'.repeat(19)}🏠` // 21 units, 20 letters
const step2 = (description: string) => step2Schema.safeParse({
  propertyType: 'terreno', description, totalAreaInSquareMeters: 100,
  availableParkingSpaces: 0, propertyAmenities: [],
})
const descriptionIssue = (r: ReturnType<typeof step2>) =>
  r.error?.issues.find((i) => i.path[0] === 'description')?.message

describe('description letters, counted as the server counts them', () => {
  it('one emoji (with a skin tone, a family, a flag) is one letter', () => {
    expect('👍🏽'.length).toBe(4)
    expect(descriptionLetters('👍🏽')).toBe(1)
    expect(descriptionLetters('👨‍👩‍👧')).toBe(1)
    expect(descriptionLetters('🇵🇪')).toBe(1)
  })

  it('an accent typed as a separate mark counts with its letter', () => {
    expect(descriptionLetters('é')).toBe(1)
  })

  it('spaces at the ends do not count', () => {
    expect(descriptionLetters('  Casa en Piura  ')).toBe(13)
  })

  it('the hint: ten emoji still need 10 letters', () => {
    expect(descriptionHint(TEN_EMOJI)).toBe('Escribe un poco más (faltan 10 letras)')
    expect(descriptionHint(TWENTY_WITH_EMOJI)).toBeNull()
  })

  it('Detalles refuses ten emoji and accepts 19 letters and an emoji', () => {
    expect(descriptionIssue(step2(TEN_EMOJI))).toBe('Escribe un poco más.')
    expect(step2(TWENTY_WITH_EMOJI).success).toBe(true)
  })

  it('the check before publishing refuses ten emoji too', () => {
    const r = fullListingSchema.safeParse({ description: TEN_EMOJI })
    expect(r.error?.issues.find((i) => i.path[0] === 'description')?.message)
      .toBe('La descripción es muy corta (Paso 2)')
  })

  it('2000 emoji letters are within the maximum (2000 letters, 4000 units)', () => {
    expect(descriptionIssue(step2('🏠'.repeat(2000)))).toBeUndefined()
  })

  it('over the server\'s 10000-unit cap is refused even under 2000 letters', () => {
    const text = '👨‍👩‍👧'.repeat(1300) // 1300 letters, 10400 units
    expect(descriptionLetters(text)).toBe(1300)
    expect(descriptionIssue(step2(text))).toBe('La descripción no puede exceder 2000 caracteres')
  })
})

describe('the check before publishing also refuses what is too long', () => {
  it('2001 letters', () => {
    const r = fullListingSchema.safeParse({ description: 'a'.repeat(2001) })
    expect(r.error?.issues.find((i) => i.path[0] === 'description')?.message)
      .toBe('La descripción no puede exceder 2000 caracteres')
  })
})

describe('a browser without Intl.Segmenter never counts more letters than the server', () => {
  it.each([
    ['skin-tone emoji', '👍🏽'],
    ['family emoji', '👨‍👩‍👧'],
    ['flag', '🇵🇪'],
    ['accent as a mark', 'e\u0301'],
    ['keycap', '1️⃣'],
  ])('%s counts as at most one letter', (_name, text) => {
    expect(descriptionLettersWithoutSegmenter(text.repeat(10))).toBeLessThanOrEqual(10)
  })

  it('plain Spanish text counts exactly', () => {
    expect(descriptionLettersWithoutSegmenter('  Casa en Piura, ñandú  ')).toBe(descriptionLetters('Casa en Piura, ñandú'))
  })
})

describe('the raw size cap counts what is sent, spaces at the ends included', () => {
  it('under the cap trimmed, over it with trailing line breaks: refused, as the server does', () => {
    const text = '👨‍👩‍👧'.repeat(1240) + '\n'.repeat(100) // 9920 units trimmed, 10020 sent
    expect(descriptionIssue(step2(text))).toBe('La descripción no puede exceder 2000 caracteres')
  })
})
