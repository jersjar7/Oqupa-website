import { describe, it, expect } from 'vitest'
import {
  GUARDADOS_SWITCH, agoLabel, isNuevo, newLine, parseFeed, quietLine, sourceHref, newCountOf, type FeedSource,
} from '../guardadosModel'

const NOW = Date.parse('2026-12-20T12:00:00Z')
const ago = (ms: number) => new Date(NOW - ms).toISOString()
const H = 3600_000, D = 24 * H

describe('guardadosModel', () => {
  it('the switch is guardadosWeb', () => expect(GUARDADOS_SWITCH).toBe('guardadosWeb'))

  it('parses the server answer and drops what is not that shape', () => {
    const f = parseFeed({
      status: 'ok', following: true,
      items: [
        { listingId: 'a', source: { kind: 'inmobiliaria', key: 'inm_1' }, publishedAt: ago(2 * D), boosted: true },
        { listingId: '', source: { kind: 'asesor', key: 'u' }, publishedAt: ago(D), boosted: false },
        { listingId: 'b', source: { kind: 'robot', key: 'u' }, publishedAt: ago(D), boosted: false },
      ],
      sources: [
        { kind: 'inmobiliaria', key: 'inm_1', name: 'Sol del Norte', photoKey: null, slug: 'sol-del-norte' },
        { kind: 'asesor', key: 'u2', name: null, photoKey: 'x', slug: 'x' },
      ],
    })
    expect(f?.following).toBe(true)
    expect(f?.items.map((i) => i.listingId)).toEqual(['a'])
    expect(f?.items[0]?.boosted).toBe(true)
    expect(f?.sources.map((s) => s.key)).toEqual(['inm_1'])
  })
  it('a refused or odd answer is null', () => {
    expect(parseFeed(null)).toBeNull()
    expect(parseFeed({ status: 'ok' })).toBeNull()
  })

  it('page addresses: asesor /a/slug, inmobiliaria /slug, else the id page', () => {
    const base = { name: 'N', photoKey: null }
    expect(sourceHref({ ...base, kind: 'asesor', key: 'u', slug: 'ana' })).toBe('/a/ana')
    expect(sourceHref({ ...base, kind: 'inmobiliaria', key: 'inm_9', slug: 'sol' })).toBe('/sol')
    expect(sourceHref({ ...base, kind: 'inmobiliaria', key: 'inm_9', slug: null })).toBe('/inmobiliaria/9')
    expect(sourceHref({ ...base, kind: 'asesor', key: 'u', slug: null })).toBeNull()
  })

  it('«nuevas» counts the feed items of one source', () => {
    const items = [{ source: { key: 'a' } }, { source: { key: 'b' } }, { source: { key: 'a' } }] as never
    expect(newCountOf(items, 'a')).toBe(2)
    expect(newLine(0)).toBe('Nada nuevo')
    expect(newLine(1)).toBe('1 nueva')
    expect(newLine(2)).toBe('2 nuevas')
  })

  it('NUEVO is the last three days; the time ago is in plain Spanish', () => {
    expect(isNuevo(ago(2 * D), NOW)).toBe(true)
    expect(isNuevo(ago(4 * D), NOW)).toBe(false)
    expect(isNuevo(null, NOW)).toBe(false)
    expect(agoLabel(ago(10 * 60_000), NOW)).toBe('hace un momento')
    expect(agoLabel(ago(H), NOW)).toBe('hace 1 hora')
    expect(agoLabel(ago(5 * H), NOW)).toBe('hace 5 horas')
    expect(agoLabel(ago(D), NOW)).toBe('hace 1 día')
    expect(agoLabel(ago(2 * D), NOW)).toBe('hace 2 días')
    expect(agoLabel(ago(21 * D), NOW)).toBe('hace 3 semanas')
    expect(agoLabel(ago(90 * D), NOW)).toBe('hace 3 meses')
    expect(agoLabel(null, NOW)).toBe('')
  })

  it('the quiet line names who she follows', () => {
    const s = (name: string): FeedSource => ({ kind: 'asesor', key: name, name, photoKey: null, slug: null })
    expect(quietLine([s('Algarrobo')])).toBe('Sigues a Algarrobo. Cuando publique algo, aparecerá aquí.')
    expect(quietLine([s('Algarrobo'), s('Miguel Castro')])).toBe('Sigues a Algarrobo y a Miguel Castro. Cuando publiquen algo, aparecerá aquí.')
    expect(quietLine([s('A'), s('B'), s('C')])).toBe('Sigues a 3 cuentas. Cuando publiquen algo, aparecerá aquí.')
  })
})
