// @vitest-environment jsdom
// ALN-05 (w-an-general, w-an-listing, w-stats): Analítica's charts in greens
// only — the concept never uses orange or yellow in a chart. Behind the
// webConceptAlign switch; off, the colours as before.
import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

const align = vi.hoisted(() => ({ on: false }))
vi.mock('@/lib/conceptAlign', () => ({ useConceptAlign: () => align.on }))

const { GREENS, LEGACY, useChartPalette } = await import('../palette')
const { default: Funnel } = await import('../components/Funnel')

const WARM = /primary|accent|boost|orange|yellow|warning/

function everyColour(p: typeof GREENS): string[] {
  return [...p.funnel, p.mine, p.median, p.others, p.demandNone, p.mineOutline, p.mineOutlineSwatch, p.noteDot, ...p.heat, ...p.series.map((s) => s.color)]
}

describe('the chart palette', () => {
  it('greens only: no orange, no yellow anywhere', () => {
    for (const c of everyColour(GREENS)) expect(c).not.toMatch(WARM)
  })
  it('the old palette is kept for the switch off', () => {
    expect(LEGACY.funnel).toEqual(['bg-secondary', 'bg-secondary/70', 'bg-accent', 'bg-primary', 'bg-primary-hover'])
    expect(LEGACY.heat).toEqual(['accent', 'boost', 'primary', 'primary-hover'])
    expect(LEGACY.series.map((s) => s.color)).toEqual(['secondary', 'ink', 'primary', 'map-3'])
  })
  it('the funnel runs pale to dark (concept chart helper: gs, g2, g, gd)', () => {
    expect(GREENS.funnel).toEqual(['bg-map-2', 'bg-map-3', 'bg-secondary', 'bg-green-d', 'bg-map-5'])
  })
  it('yours stands out in the darkest green; the median in a middle green', () => {
    expect(GREENS.mine).toBe('bg-map-5')
    expect(GREENS.median).toBe('bg-map-3')
  })
  it('the comparison keeps a line pattern for every series past the second', () => {
    expect(GREENS.series.map((s) => s.dash)).toEqual([undefined, undefined, '6 4', '2 3'])
  })
  it('useChartPalette follows the switch', () => {
    let seen: unknown = null
    function Probe() { seen = useChartPalette(); return null }
    align.on = false
    render(<Probe />)
    expect(seen).toBe(LEGACY)
    align.on = true
    render(<Probe />)
    expect(seen).toBe(GREENS)
  })
})

describe('De verla a escribirte, switch on', () => {
  const totals = { shown: 6200, seen: 420, saved: 58, contacts: 40, whatsapp: 31 } as never
  it('every bar is green', () => {
    align.on = true
    const { container } = render(<Funnel totals={totals} many />)
    const bars = [...container.querySelectorAll('[aria-hidden="true"] > div')]
    expect(bars.length).toBeGreaterThan(0)
    for (const b of bars) expect(b.className).not.toMatch(WARM)
  })
  it('switch off: as before', () => {
    align.on = false
    const { container } = render(<Funnel totals={totals} many />)
    expect(container.innerHTML).toContain('bg-accent')
  })
})
