// @vitest-environment jsdom
// VAR-02: on a first visit the welcome card goes first, the cookie card next.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => false, useCapabilitySwitchState: () => false }))
const welcome = await import('@/app/features/mapFirst/mapFirst')
const { default: CookieBanner } = await import('../CookieBanner')

beforeEach(() => {
  localStorage.clear()
  welcome.__resetWelcomeForTests()
})

describe('CookieBanner and the welcome card', () => {
  it('waits while the welcome shows, then appears', () => {
    welcome.openWelcomeIfFirstVisit()
    render(<MemoryRouter><CookieBanner /></MemoryRouter>)
    expect(screen.queryByRole('region', { name: 'Cookies' })).toBeNull()
    act(() => welcome.closeWelcome())
    expect(screen.getByRole('region', { name: 'Cookies' })).toBeTruthy()
  })
  it('with no welcome it shows at once, as today', () => {
    render(<MemoryRouter><CookieBanner /></MemoryRouter>)
    expect(screen.getByRole('region', { name: 'Cookies' })).toBeTruthy()
  })
})
