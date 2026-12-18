// @vitest-environment jsdom
// AN-BETA-OFF (Jerson, 2026-12-18): «remove my note from all interfaces» but keep the beta
// subscript. The «Analítica está en beta…» card is gone from every state the page can show;
// the raised BETA beside Analítica in the menu stays.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Block, OwnerAnalytics, OwnerListing } from '../types'

vi.mock('recharts', async (orig) => {
  const actual = await orig<typeof import('recharts')>()
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div style={{ width: 400, height: 200 }}>{children}</div> }
})
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'owner-1' } }) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => undefined }))

const hooks = vi.hoisted(() => ({ owner: { status: 'loading' } as unknown }))
vi.mock('../useOwnerAnalytics', () => ({
  useOwnerAnalytics: () => hooks.owner,
  useListingAnalytics: () => ({ data: null, loading: false, missing: true }),
}))

import AnalyticsPage from '../pages/AnalyticsPage'
import Sidebar from '@/app/components/shell/Sidebar'
import type { Capabilities } from '@/app/components/shell/capabilities'

const block = (): Block => ({
  from: '2026-11-05', to: '2026-11-14',
  totals: { shown: 120, seen: 15, contacts: 1, saved: 2, whatsapp: null },
  previous: null,
  heat: { status: 'too-few', n: 15, min: 20 },
  sources: { status: 'not-recorded' },
  places: { status: 'not-recorded' },
  marks: { status: 'ok', list: [], pricesSince: '2026-11-05', photosSince: null },
  demand: { status: 'not-recorded' },
} as unknown as Block)

const listing = { id: 'L1', name: 'Casa', sub: '', propertyType: 'casa', operationType: 'venta', status: 'active', district: 'Piura',
  publishedDay: '2026-11-01', daysPublished: 14, photoCount: 1, photoKey: null, saves: 0,
  totals: { '7': { shown: 1, seen: 1, contacts: 0 }, '30': { shown: 1, seen: 1, contacts: 0 }, '90': { shown: 1, seen: 1, contacts: 0 } },
  seen: [1], note: { kind: 'ok' } } as unknown as OwnerListing

const ready = (): OwnerAnalytics => ({
  ownerId: 'owner-1', today: '2026-11-15', dataTo: '2026-11-14',
  countingSince: { counts: '2026-11-05', via: null, place: null, whatsapp: null, prices: null, photos: null, searches: null },
  thresholds: {}, featuredListingId: 'L1',
  series: { start: '2026-11-05', shown: [1], seen: [1], contacts: [0] },
  listings: [listing, { ...listing, id: 'L2' }],
  periods: { '7': block(), '30': block(), '90': block() },
} as unknown as OwnerAnalytics)

const owner: Capabilities = { isAdmin: false, isRealtor: false, isMetricsViewer: false, isTeamMember: false, isMarketingMember: false }

/** The menu and the page together, as the signed-in shell shows them. */
function renderShell() {
  return render(
    <MemoryRouter initialEntries={['/app/analitica']}>
      <Sidebar caps={owner} userName="Ana Pérez" roleLabel="Propietario" onLogout={() => {}} />
      <AnalyticsPage />
    </MemoryRouter>,
  )
}

function expectBadgeAndNoNote() {
  expect(screen.queryByRole('region', { name: /en beta/i })).toBeNull()
  expect(screen.queryByText(/seguimos aprendiendo/i)).toBeNull()
  expect(screen.queryByText(/está en beta/i)).toBeNull()
  const link = screen.getByRole('link', { name: 'Analítica (beta)' })
  expect(link.querySelector('sup')?.textContent).toBe('BETA')
}

describe('Analítica — no beta note, BETA badge kept', () => {
  beforeEach(() => { localStorage.clear() })

  it('with numbers', () => {
    hooks.owner = { status: 'ready', data: ready(), refreshing: false }
    renderShell()
    expectBadgeAndNoNote()
  })

  it('with no listings yet (the invitation)', () => {
    hooks.owner = { status: 'none' }
    renderShell()
    expectBadgeAndNoNote()
    expect(screen.getByText(/Cuando publiques una propiedad/)).toBeTruthy()
  })

  it('when the numbers could not load', () => {
    hooks.owner = { status: 'error' }
    renderShell()
    expectBadgeAndNoNote()
    expect(screen.getByText('No pudimos abrir tu analítica.')).toBeTruthy()
  })
})
