// @vitest-environment jsdom
// PRO-16 (B23 w-agent-indep) — «Sobre mí» on the public page, under his data; none, no heading.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const svc = vi.hoisted(() => ({ resolveSlug: vi.fn(), getProfile: vi.fn(), getListingsByIds: vi.fn(), reportPage: vi.fn() }))
const sw = vi.hoisted(() => ({ on: {} as Record<string, boolean> }))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: svc, PAGE_REPORT_REASONS: ['Otro'] }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => sw.on[n] === true,
  useCapabilitySwitch: (n: string) => sw.on[n] === true,
}))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: null, user: null }) }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountShownWhenVisible: () => () => {} }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => <button type="button">Guardar</button> }))

import AsesorProfilePage from '@/app/features/companyPages/pages/AsesorProfilePage'
import { parseProfile } from '@/app/features/companyPages/lib/publicPages'

const BASE = { uid: 'miguel', reviewAccount: false, name: 'Miguel Castro', slug: 'miguel-castro', districts: [], listingIds: [], listingCount: 0 }
const show = () => render(
  <MemoryRouter initialEntries={['/a/miguel-castro']}>
    <Routes><Route path="/a/:slug" element={<AsesorProfilePage />} /></Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  sw.on = { asesorProfiles: true, webAsesorProfile: true, asesorAbout: true }
  svc.resolveSlug.mockResolvedValue({ kind: 'asesor', targetId: 'miguel', current: true })
  svc.getListingsByIds.mockResolvedValue([])
})

describe('the profile reads «Sobre mí» from the published profile', () => {
  it('keeps a text the server would publish, drops anything else', () => {
    expect(parseProfile('miguel', { ...BASE, about: ' Vendo casas. ' })?.about).toBe('Vendo casas.')
    expect(parseProfile('miguel', { ...BASE })?.about).toBeNull()
    expect(parseProfile('miguel', { ...BASE, about: 'x'.repeat(301) })?.about).toBeNull()
    expect(parseProfile('miguel', { ...BASE, about: 12 })?.about).toBeNull()
  })
})

describe('the public page', () => {
  it('shows his text under his data', async () => {
    svc.getProfile.mockResolvedValue(parseProfile('miguel', { ...BASE, about: 'Vendo y alquilo casas en Castilla desde 2021.' }))
    show()
    expect((await screen.findByTestId('asesor-about')).textContent).toBe('Vendo y alquilo casas en Castilla desde 2021.')
  })
  it('an empty «Sobre mí» shows nothing: no text, no heading', async () => {
    svc.getProfile.mockResolvedValue(parseProfile('miguel', BASE))
    show()
    await screen.findByRole('heading', { name: 'Miguel Castro' })
    expect(screen.queryByTestId('asesor-about')).toBeNull()
    expect(screen.queryByText(/sobre mí/i)).toBeNull()
  })
  it('switch off (production): his text is not shown even if the profile carries it', async () => {
    sw.on = { asesorProfiles: true }
    svc.getProfile.mockResolvedValue(parseProfile('miguel', { ...BASE, about: 'Vendo casas.' }))
    show()
    await screen.findByRole('heading', { name: 'Miguel Castro' })
    expect(screen.queryByTestId('asesor-about')).toBeNull()
  })
  it('a text is plain text, never markup', async () => {
    svc.getProfile.mockResolvedValue(parseProfile('miguel', { ...BASE, about: '<b>hola</b>' }))
    show()
    expect((await screen.findByTestId('asesor-about')).innerHTML).toBe('&lt;b&gt;hola&lt;/b&gt;')
  })
})
