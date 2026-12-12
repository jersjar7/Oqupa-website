// @vitest-environment jsdom
// The Google Calendar card sits in Mi perfil's wide column (found in the
// LEAD-05 staging proof, 2026-12-12): in the narrow side column its
// CONTINUAR CON GOOGLE button wrapped onto two lines at 390 and 1280 px.
// The wording may not get shorter, so the card gets the room.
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
  it('in the wide column, right after the profile form', () => {
    render(<MemoryRouter><ProfilePage /></MemoryRouter>)
    const card = screen.getByTestId('calendar-card')
    const column = card.parentElement!
    expect(column.className).toContain('lg:col-span-2')
    // Right after the form's card, so a phone still reaches it early.
    expect(card.previousElementSibling?.querySelector('form')).toBeTruthy()
  })
})
