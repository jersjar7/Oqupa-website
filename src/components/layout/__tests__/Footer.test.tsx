// @vitest-environment jsdom
// The footer is on every page, so its "Características" link must reach the
// home page's section from anywhere — a bare "#caracteristicas" went nowhere
// off the home page (2026-12-12).
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/components/AppStoreBadges', () => ({ default: () => null }))
vi.mock('@/lib/cookieSettings', () => ({ openCookieSettings: () => undefined }))

import Footer from '../Footer'

describe('Footer', () => {
  it('"Características" goes to the home page\'s section from any page', () => {
    render(<MemoryRouter initialEntries={['/privacy']}><Footer /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Características' }).getAttribute('href')).toBe('/#caracteristicas')
  })
})
