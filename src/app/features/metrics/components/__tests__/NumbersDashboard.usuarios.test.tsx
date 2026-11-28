// @vitest-environment jsdom
// The Usuarios tab (ADR-063): every active owner's WhatsApp number, for Branko
// to phone them. Only the 'contacts' area sees it — being on Números is not
// enough. The server refuses everyone else on its own; these tests pin the
// screen half and that nothing on it lets the numbers be moved in bulk.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, fireEvent, waitFor, cleanup } from '@testing-library/react'
import NumbersDashboard from '../NumbersDashboard'
import type { DashboardSeries } from '@/hooks/useDashboardSeries'
import { canAccess } from '@/app/features/access/people'

vi.mock('recharts', async (orig) => {
  const actual = await orig<typeof import('recharts')>()
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div style={{ width: 400, height: 200 }}>{children}</div> }
})

const listMock = vi.fn()
vi.mock('@/services/ownerContactsService', () => ({
  listActiveOwnerContacts: () => listMock(),
  OwnerContactsDenied: class OwnerContactsDenied extends Error {
    constructor(public readonly reason: string) { super(reason) }
  },
}))

function data(): DashboardSeries {
  const empty = {}
  return {
    today: '2026-11-28',
    generatedAt: new Date('2026-11-28T09:00:00Z'),
    series: {
      views: empty, verifiedNew: empty, activeListings: empty, spendUSD: empty, accountsNew: empty,
      contactsReal: empty, checkoutsStarted: empty, checkoutsPaid: empty, revenuePEN: empty,
    },
    analytics: null,
    listings: [],
    metaReported: null,
    since: { snapshots: null, contactLog: null, analytics: null, phoneStepFailures: null },
  } as unknown as DashboardSeries
}

// The page passes the tab in exactly this way (MetricsPage).
let signedIn: string | null = null
function signIn(email: string | null) {
  signedIn = email
}
function Page() {
  return <NumbersDashboard data={data()} showUsuarios={canAccess(signedIn, 'contacts')} />
}

const ROWS = [
  { name: 'Rosa Flores', phone: '+51911111111', activeListings: 2, listingIds: ['L1', 'L2'] },
  { name: 'Luis Paz', phone: null, activeListings: 1, listingIds: ['L3'] },
]

beforeEach(() => {
  localStorage.clear()
  listMock.mockReset()
  listMock.mockResolvedValue(ROWS)
})
afterEach(() => {
  cleanup()
  signIn(null)
})

describe('who sees the Usuarios tab', () => {
  it.each([
    ['Sarah (Números, no contacts)', 'sarahwalkerdev@gmail.com'],
    ['Becca (Números, no contacts)', 'becjanmor@gmail.com'],
    ['Sam (Números, no contacts)', 'samuelsotointernational@gmail.com'],
    ['nobody signed in', null],
  ])('%s does not see it, and nothing is asked of the server', (_label, email) => {
    signIn(email)
    render(<Page />)
    expect(screen.queryByRole('tab', { name: 'Usuarios' })).toBeNull()
    expect(listMock).not.toHaveBeenCalled()
  })

  it('a remembered "usuarios" tab from another account does not open it', () => {
    localStorage.setItem('oqupa:numeros-view', JSON.stringify({ tab: 'usuarios', range: '30' }))
    signIn('sarahwalkerdev@gmail.com')
    render(<Page />)
    expect(listMock).not.toHaveBeenCalled()
    expect(screen.queryByText('Rosa Flores')).toBeNull()
  })

  it.each([['Jerson', 'admin@oqupa.com'], ['Branko', 'bbarba@oqupa.com']])('%s sees it', (_label, email) => {
    signIn(email)
    render(<Page />)
    expect(screen.getByRole('tab', { name: 'Usuarios' })).toBeTruthy()
  })

  it('Jerson reloading Números after using Usuarios does not fetch or log it again', () => {
    localStorage.setItem('oqupa:numeros-view', JSON.stringify({ tab: 'usuarios', range: '30' }))
    signIn('admin@oqupa.com')
    render(<Page />)
    expect(listMock).not.toHaveBeenCalled()
    expect(screen.getByRole('tab', { name: 'Resumen' }).getAttribute('aria-selected')).toBe('true')
  })

  it('opening Números does not fetch the list; opening the tab does', async () => {
    signIn('admin@oqupa.com')
    render(<Page />)
    expect(listMock).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('tab', { name: 'Usuarios' }))
    await screen.findByText('Rosa Flores')
    expect(listMock).toHaveBeenCalledTimes(1)
  })
})

describe('what a row shows', () => {
  async function openTab() {
    signIn('bbarba@oqupa.com')
    render(<Page />)
    fireEvent.click(screen.getByRole('tab', { name: 'Usuarios' }))
    await screen.findByText('Rosa Flores')
  }

  it('name, count, a wa.me link and a link to each listing', async () => {
    await openTab()
    const wa = screen.getByRole('link', { name: /WhatsApp a Rosa Flores/ })
    expect(wa.getAttribute('href')).toBe('https://wa.me/51911111111')
    expect(screen.getByText('2 publicaciones activas')).toBeTruthy()
    const rosaListings = within(screen.getByRole('list', { name: 'Publicaciones de Rosa Flores' })).getAllByRole('link')
    expect(rosaListings.map((a) => a.getAttribute('href'))).toEqual([
      `${window.location.origin}/property/L1`,
      `${window.location.origin}/property/L2`,
    ])
  })

  it('someone with no saved number says so, with no broken link', async () => {
    await openTab()
    expect(screen.getByText('Sin número guardado')).toBeTruthy()
    expect(screen.queryByRole('link', { name: /WhatsApp a Luis Paz/ })).toBeNull()
    expect(screen.getByText('1 publicación activa')).toBeTruthy()
  })

  it('no export, download or copy-all anywhere on the tab', async () => {
    await openTab()
    for (const word of [/export/i, /descarg/i, /download/i, /copiar/i, /csv/i, /copy/i]) {
      expect(screen.queryByRole('button', { name: word })).toBeNull()
      expect(screen.queryByRole('link', { name: word })).toBeNull()
    }
  })

  it('a refusal from the server shows no rows', async () => {
    const { OwnerContactsDenied } = await import('@/services/ownerContactsService')
    listMock.mockRejectedValue(new OwnerContactsDenied('no-access'))
    signIn('admin@oqupa.com')
    render(<Page />)
    fireEvent.click(screen.getByRole('tab', { name: 'Usuarios' }))
    await waitFor(() => expect(screen.getByText('Esta lista es solo para Jerson y Branko.')).toBeTruthy())
    expect(screen.queryByText('Rosa Flores')).toBeNull()
  })
})
