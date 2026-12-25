// @vitest-environment jsdom
// Skeleton shimmer (Jerson, 2026-12-24): every loading block sweeps a soft light band left to right; reduced motion shows still blocks.
import { describe, expect, it } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { PageSkeleton, SHIMMER, SkeletonBlock } from '../EmptyState'
import { CrearSkeleton, FotosSkeleton, OpcionesSkeleton, ProgresoSkeleton, ProyectosSkeleton, VideoSkeleton } from '@/app/features/studioVideo/skeletons'

const classes = (el: Element) => el.getAttribute('class')!.split(/\s+/)

describe('the shared skeleton block', () => {
  it('shimmers: a surface-muted → white → surface-muted band, swept by the shimmer animation', () => {
    const { container } = render(<SkeletonBlock className="h-4 w-20" />)
    const c = classes(container.firstElementChild!)
    expect(c).toContain('motion-safe:animate-shimmer')
    expect(c).toContain('bg-[length:200%_100%]')
    expect(c.some((x) => x.startsWith('bg-[linear-gradient(90deg,var(--color-surface-muted)') && x.includes('var(--color-white)'))).toBe(true)
    expect(container.firstElementChild!.getAttribute('class')).not.toMatch(/#[0-9a-f]{3,6}/i) // brand tokens only
  })
  it('reduced motion turns it off: no animation, no band, a still surface-muted block', () => {
    const c = SHIMMER.split(/\s+/)
    expect(c).toContain('motion-reduce:animate-none')
    expect(c).toContain('motion-reduce:bg-none')
    expect(c).toContain('bg-surface-muted')
    expect(c.filter((x) => x.includes('animate-')).every((x) => x.startsWith('motion-safe:') || x.startsWith('motion-reduce:'))).toBe(true)
    expect(c).not.toContain('animate-pulse')
  })
  it('PageSkeleton and every Estudio skeleton use it, and none pulses', async () => {
    const { container } = render(<PageSkeleton rows={1} />)
    await waitFor(() => expect(container.querySelectorAll('[data-shimmer]').length).toBe(3), { timeout: 2000 })
    for (const view of [<CrearSkeleton />, <FotosSkeleton />, <OpcionesSkeleton />, <ProgresoSkeleton />, <ProyectosSkeleton />, <VideoSkeleton />]) {
      const { container: c, unmount } = render(view)
      expect(c.querySelectorAll('[class*="animate-shimmer"]').length, String(view.type.name)).toBeGreaterThan(2)
      expect(c.querySelector('[class*="animate-pulse"]')).toBeNull()
      unmount()
    }
  })
})
