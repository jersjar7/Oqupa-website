// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const sw = { on: true }
vi.mock('@/app/features/phoneListing/phoneListing', () => ({ usePhoneListing: () => sw.on }))
vi.mock('@/app/components/shell/PublicTabBar', () => ({ default: () => <nav aria-label="Navegación móvil">tabs</nav> }))

import ListingGone from '../ListingGone'

/** VAR-03 (m-w-notfound): on a phone the tab bar stays under the one sentence, to keep exploring. */
describe('the removed-listing page at phone width', () => {
  it('shows the tab bar when phoneListing is on', () => {
    sw.on = true
    render(<MemoryRouter><ListingGone /></MemoryRouter>)
    expect(screen.getByRole('navigation', { name: 'Navegación móvil' })).toBeTruthy()
  })
  it('no tab bar when it is off', () => {
    sw.on = false
    render(<MemoryRouter><ListingGone /></MemoryRouter>)
    expect(screen.queryByRole('navigation')).toBeNull()
  })
})
