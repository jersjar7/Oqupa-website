// @vitest-environment jsdom
// F-03b — on a phone the bottom tabs have no room for Actividad, so Mis
// propiedades carries a link to it. Only while the `activityList` switch is
// on (missing = off, so production never shows it).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => name === 'activityList' && state.on,
}))

import ActivityLink from '../ActivityLink'

const renderLink = () => render(<MemoryRouter><ActivityLink /></MemoryRouter>)

beforeEach(() => { state.on = true })

describe('ActivityLink', () => {
  it('switch on: a link to Actividad', () => {
    renderLink()
    const link = screen.getByRole('link', { name: /ver actividad/i })
    expect(link.getAttribute('href')).toBe('/app/actividad')
  })

  it('switch off: nothing', () => {
    state.on = false
    const { container } = renderLink()
    expect(container.innerHTML).toBe('')
  })
})
