// @vitest-environment jsdom
// The Google Calendar card never sits in Mi perfil's narrow side column
// (LEAD-05 staging proof, 2026-12-12): there its CONTINUAR CON GOOGLE button
// wrapped onto two lines at 390 and 1280 px. COV-03 puts it where w-profile
// draws it: the top row's right half.
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const account = vi.hoisted(() => ({ phoneVerified: true }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: () => ({
    user: {
      id: 'u1', name: 'Ana Pérez', email: 'ana@example.com', isPhoneVerified: account.phoneVerified, isIdentityVerified: false,
      isVerifiedRealtor: false, realtorApplicationStatus: null, createdAt: new Date('2026-01-01'),
      contactInfo: { whatsappPhoneNumber: '+51912345678', countryCode: 'PE', preferredContactTime: 'anytime', additionalNotes: '' },
    },
    refreshUser: vi.fn(),
  }),
}))
vi.mock('@/services/authService', () => ({ authService: { logout: vi.fn(), cleanupRecaptcha: vi.fn() } }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/app/components/ui/Modal', () => ({
  default: ({ isOpen, title, children }: { isOpen: boolean; title?: string; children: React.ReactNode }) =>
    isOpen ? <div role="dialog" aria-label={title}>{children}</div> : null,
}))
vi.mock('@/app/components/ui', async (orig) => ({
  ...(await orig<typeof import('@/app/components/ui')>()),
  Modal: ({ isOpen, title, children }: { isOpen: boolean; title?: string; children: React.ReactNode }) =>
    isOpen ? <div role="dialog" aria-label={title}>{children}</div> : null,
}))

vi.mock('@/app/features/calendar/GoogleCalendarCard', () => ({ default: () => <div data-testid="calendar-card" /> }))

import ProfilePage from '../ProfilePage'

describe('Mi perfil: where the Google Calendar card sits', () => {
  // COV-03 (w-profile) moved it: the right half of the top row on a computer,
  // beside her inmobiliaria, above the form — half the page, so CONTINUAR CON
  // GOOGLE still has room for one line (the 2026-12-12 finding).
  it('in the top row\'s right half, above the profile form', () => {
    render(<MemoryRouter><ProfilePage /></MemoryRouter>)
    const card = screen.getByTestId('calendar-card')
    const row = card.parentElement!.parentElement!
    expect(row.className).toContain('lg:grid-cols-2')
    expect(row.lastElementChild).toBe(card.parentElement)
    const form = document.querySelector('form')!
    expect(card.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
