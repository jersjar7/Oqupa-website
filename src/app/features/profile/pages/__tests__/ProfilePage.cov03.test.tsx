// @vitest-environment jsdom
// COV-03 — Mi perfil as drawn (w-profile): her photo or initials, her name in
// the serif and «Asesor» when approved; then her inmobiliaria (left) and
// Google Calendar (right) side by side on a computer, above the rest.
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const account = vi.hoisted(() => ({ realtor: true }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: () => ({
    user: {
      id: 'u1', name: 'Lucía Paredes', email: 'lucia@example.com', isPhoneVerified: true, isIdentityVerified: false,
      isVerifiedRealtor: account.realtor, realtorApplicationStatus: null, createdAt: new Date('2026-01-01'),
      contactInfo: { whatsappPhoneNumber: '+51912345678', countryCode: 'PE', preferredContactTime: 'anytime', additionalNotes: '' },
    },
    refreshUser: vi.fn(),
  }),
}))
vi.mock('@/services/authService', () => ({ authService: { logout: vi.fn(), cleanupRecaptcha: vi.fn() } }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/app/features/calendar/GoogleCalendarCard', () => ({ default: () => <div data-testid="calendar-card" /> }))
vi.mock('@/app/features/inmobiliaria/components/MiInmobiliaria', () => ({ default: () => <div data-testid="inm-card" /> }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ ctx: null }) }))
// A live screen: the drawn look only behind `webConceptAlign` (ALN-05).
const align = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/conceptAlign', () => ({ useConceptAlign: () => align.on }))

import ProfilePage from '../ProfilePage'

describe('Mi perfil as drawn', () => {
  it('the header: initials, the name in the serif, «Asesor» when approved', () => {
    render(<MemoryRouter><ProfilePage /></MemoryRouter>)
    const name = screen.getByRole('heading', { name: 'Lucía Paredes' })
    expect(name.className).toContain('font-serif')
    expect(screen.getByText('LP')).toBeTruthy()
    expect(screen.getByTestId('profile-header').textContent).toContain('Asesor')
  })

  it('not an asesor: no role line', () => {
    account.realtor = false
    render(<MemoryRouter><ProfilePage /></MemoryRouter>)
    expect(screen.getByTestId('profile-header').textContent).not.toContain('Asesor')
    account.realtor = true
  })

  it('webConceptAlign off: Mi perfil exactly as before — no header, no top row', () => {
    align.on = false
    render(<MemoryRouter><ProfilePage /></MemoryRouter>)
    expect(screen.queryByTestId('profile-header')).toBeNull()
    expect(screen.queryByTestId('profile-top')).toBeNull()
    const card = screen.getByTestId('calendar-card')
    expect(card.parentElement!.className).toContain('lg:col-span-2')
    align.on = true
  })

  it('her inmobiliaria then Google Calendar, in one two-column row above the form', () => {
    render(<MemoryRouter><ProfilePage /></MemoryRouter>)
    const row = screen.getByTestId('profile-top')
    expect(row.className).toContain('lg:grid-cols-2')
    const [first, second] = [...row.children]
    expect(first!.querySelector('[data-testid="inm-card"]')).toBeTruthy()
    expect(second!.querySelector('[data-testid="calendar-card"]')).toBeTruthy()
    // Above the profile form.
    const form = document.querySelector('form')!
    expect(row.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
