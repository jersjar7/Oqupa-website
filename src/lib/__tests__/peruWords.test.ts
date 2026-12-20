import { describe, it, expect } from 'vitest'
import { heroTitleLines, marketBannerWords, zonesIntro } from '@/lib/peruWords'
import { getExploreEmptyMessage } from '@/lib/exploreEmptyState'
import { PERU_FENCE_WORDS } from '@/lib/map/peruFence'

// PE-10 (ADR-096): the words that depend on whether Oqupa is open to all of Peru.
describe('words behind the peruWide switch', () => {
  it('the hero: Piura-only while off, the drawn app title (A1) while on', () => {
    expect(heroTitleLines(false).join(' ')).toBe('Todas las Propiedades de Piura, en un Solo Lugar.')
    expect(heroTitleLines(true)).toEqual(['Tu próxima casa,', 'en un mapa.'])
  })

  it('the banner: launched in Piura while off; where Oqupa began and where you can publish while on', () => {
    expect(marketBannerWords(false)).toBe('Lanzamos en Piura y aprendemos de nuestros clientes antes de expandirnos a más departamentos.')
    const on = marketBannerWords(true)
    expect(on).toBe('Oqupa empezó en Piura. Hoy puedes publicar desde cualquier lugar del Perú.')
    expect(on).not.toMatch(/expandirnos|lanzamos/i)
  })

  it('the district step of the asesor form', () => {
    expect(zonesIntro(false)).toBe('Oqupa cubre todo el departamento de Piura. Elige todos los que apliquen.')
    expect(zonesIntro(true)).toBe('Elige todos los que apliquen.')
  })

  it('an empty map: «estamos empezando en Piura» while off, the drawn empty-place line while on', () => {
    expect(getExploreEmptyMessage(0, 0)).toBe('Estamos empezando en Piura. Pronto habrá propiedades aquí.')
    expect(getExploreEmptyMessage(0, 0, true)).toBe(PERU_FENCE_WORDS.emptyPlace)
    expect(getExploreEmptyMessage(5, 0, true)).toBe('No se encontraron propiedades con los filtros seleccionados.')
  })
})
