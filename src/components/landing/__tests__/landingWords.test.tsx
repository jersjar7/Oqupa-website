// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const sw = vi.hoisted(() => ({ on: false }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => sw.on, useCapabilitySwitchState: () => sw.on }))
vi.mock('@/hooks/useAnimateOnScroll', () => ({ useAnimateOnScroll: () => ({ ref: { current: null }, isVisible: true }) }))
vi.mock('@/app/features/publicar/publishDoor', () => ({ usePublishDoor: () => () => false }))

import HeroSection from '../HeroSection'
import MarketBanner from '../MarketBanner'
import TrustStrip from '../TrustStrip'
import ShowcaseSection from '../ShowcaseSection'
import PricingSection from '../PricingSection'

const ref = { current: null }
const hero = () => render(<MemoryRouter><HeroSection heroRef={ref} /></MemoryRouter>)

describe('landing words (PE-10)', () => {
  it('switch off: the Piura headline and banner stay', () => {
    sw.on = false
    const { container } = hero()
    expect(container.querySelector('h1')!.textContent).toContain('de Piura')
    render(<MarketBanner />)
    expect(screen.getByText(/Lanzamos en/)).toBeTruthy()
  })

  it('switch on: the hero and banner say Peru-wide words', () => {
    sw.on = true
    const { container } = hero()
    expect(container.querySelector('h1')!.textContent).toBe('Tu próxima casa,en un mapa.')
    render(<MarketBanner />)
    expect(screen.getByText(/Oqupa empezó en/)).toBeTruthy()
    expect(screen.getByText(/cualquier lugar del Perú/)).toBeTruthy()
  })

  it('the rest of the landing page says nothing of Piura either way', () => {
    for (const on of [false, true]) {
      sw.on = on
      const { container } = render(<MemoryRouter><HeroSection heroRef={ref} /><ShowcaseSection /><TrustStrip /><PricingSection /></MemoryRouter>)
      const text = container.textContent! + [...container.querySelectorAll('img')].map((i) => i.alt).join(' ')
      const withoutHeadline = text.replace(container.querySelector('h1')!.textContent!, '')
      expect(withoutHeadline).not.toMatch(/piura/i)
    }
  })
})

describe('landing Gratis line (NEG-27)', () => {
  it('says the same Gratis line as Planes, and the old soles price box is gone', () => {
    const { container } = render(<PricingSection />)
    expect(container.textContent).toContain('US$ 0')
    expect(container.textContent).toContain('para siempre')
    expect(container.textContent).not.toContain('S/.0')
  })
})
