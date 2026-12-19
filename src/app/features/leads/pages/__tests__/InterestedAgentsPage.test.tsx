// @vitest-environment jsdom
// "Asesores interesados" (PUB-16, concept w-interested / w-chosen; the app's
// PUB-15 screen). The asesores side by side; ELEGIR A … and WHATSAPP (no
// profile page yet, as in the app); her asesor first with "Trabajas con …" and
// DEJAR DE TRABAJAR CON …, the others CAMBIAR A …; "Ninguno por ahora" only
// closes the banner on Mis propiedades. With the gateway off (production) the
// choice is today's invitation. Kept from before: a deleted listing says so
// (audit 2026-11-02), the page links to Buenas prácticas (ADR-046 #20), a
// pending invitation is cancelled, not "removed".
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const state = vi.hoisted(() => ({
  details: { isLoading: false, data: undefined as unknown },
  claims: { data: [] as unknown[], isLoading: false, isError: false, refetch: () => {} },
  gateway: true as boolean | 'loading',
}))
const svc = vi.hoisted(() => ({ choose: vi.fn(), stop: vi.fn() }))
const legacy = vi.hoisted(() => ({ assign: vi.fn(), unassign: vi.fn() }))

vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { id: 'owner-1' }, firebaseUser: { uid: 'owner-1' } }),
}))
vi.mock('@/hooks/useListings', () => ({ useListingDetails: () => state.details }))
vi.mock('@/hooks/useRealtorLeads', () => ({ useListingClaims: () => state.claims }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: () => state.gateway === true,
  useCapabilitySwitchState: () => state.gateway,
}))
vi.mock('@/app/features/asesores/services/asesorChoiceService', () => ({
  chooseAsesor: (...a: unknown[]) => svc.choose(...a),
  stopAsesor: (...a: unknown[]) => svc.stop(...a),
  newIdempotencyKey: () => 'key-1',
}))
vi.mock('@/services/firestoreService', () => ({
  firestoreService: {
    assignRealtorToListing: (...a: unknown[]) => legacy.assign(...a),
    unassignRealtor: (...a: unknown[]) => legacy.unassign(...a),
  },
}))

import InterestedAgentsPage from '../InterestedAgentsPage'
import { readNinguno } from '@/app/features/asesores/lib/ninguno'

const DAY = 86400000
const claim = (realtorId: string, realtorName: string, extra: Record<string, unknown> = {}) => ({
  id: `L1_${realtorId}`, listingId: 'L1', realtorId, realtorName, realtorPhone: '+51 900 000 001',
  realtorBusinessName: '', claimedAt: new Date(Date.now() - 2 * DAY), ...extra,
})
const MIGUEL = claim('m', 'Miguel Castro')
const ROSA = claim('r', 'Rosa Chunga', { realtorBusinessName: 'Grupo Tallán', realtorPhone: '+51 900 000 002' })
const JORGE = claim('j', 'Jorge Morales', { realtorPhone: '+51 900 000 003' })

function listingWith(extra: Record<string, unknown> = {}) {
  return {
    listing: {
      id: 'L1', ownerId: 'owner-1', description: '', viewCount: 0, maxRealtors: 3, status: 'active',
      wantsRealtorHelp: true, currentClaimsCount: 3, declinedRealtorIds: [],
      price: { amount: 100, currency: 'PEN' }, ...extra,
    },
    property: {
      operationType: 'venta', propertyType: 'casa', location: { distrito: 'Castilla' },
      media: { photoKeys: [], propertyPhotoUrls: [] },
    },
  }
}

function MisPropiedades() {
  const loc = useLocation()
  return <p>MIS PROPIEDADES {JSON.stringify(loc.state ?? null)}</p>
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/app/listings/L1/agents']}>
        <Routes>
          <Route path="/app/listings/:id/agents" element={<InterestedAgentsPage />} />
          <Route path="/app/listings" element={<MisPropiedades />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
const cards = () => screen.getAllByTestId('asesor-card')
const btn = (name: string | RegExp) => screen.getByRole('button', { name })

describe('InterestedAgentsPage', () => {
  beforeEach(() => {
    state.claims = { data: [MIGUEL, ROSA, JORGE], isLoading: false, isError: false, refetch: () => {} }
    state.gateway = true
    svc.choose.mockReset(); svc.stop.mockReset(); legacy.assign.mockReset(); legacy.unassign.mockReset()
    try { localStorage.clear() } catch { /* none */ }
  })

  it('a deleted listing says so, with a way back, instead of bouncing', () => {
    state.details = { isLoading: false, data: undefined }
    renderPage()
    expect(screen.getByText('Esta publicación ya no existe.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Volver' })).toBeTruthy()
  })

  it('the concept\'s header: back to Mis propiedades, the title, the house and "Tú eliges", Ninguno por ahora', () => {
    state.details = { isLoading: false, data: listingWith() }
    renderPage()
    expect(screen.getByRole('link', { name: /mis propiedades/i }).getAttribute('href')).toBe('/app/listings')
    expect(screen.getByRole('heading', { level: 1, name: 'Asesores interesados' })).toBeTruthy()
    expect(screen.getByText('Casa en Castilla · Tú eliges a uno, o a ninguno.')).toBeTruthy()
    expect(btn('Ninguno por ahora')).toBeTruthy()
  })

  it('one card per asesor: initials, name, who he works for, when he offered; ELEGIR and WHATSAPP; no number printed', () => {
    state.details = { isLoading: false, data: listingWith() }
    renderPage()
    expect(cards()).toHaveLength(3)
    const rosa = within(cards()[1]!)
    expect(rosa.getByText('RC')).toBeTruthy()
    expect(rosa.getByRole('heading', { name: 'Rosa Chunga' })).toBeTruthy()
    expect(rosa.getByText('Grupo Tallán')).toBeTruthy()
    expect(rosa.getByText('Se ofreció hace 2 días')).toBeTruthy()
    expect(rosa.getByRole('button', { name: 'Elegir a Rosa' })).toBeTruthy()
    const wa = rosa.getByRole('link', { name: /whatsapp/i })
    expect(wa.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/51900000002\?text=/)
    expect(within(cards()[0]!).getByText('Asesor independiente')).toBeTruthy()
    expect(screen.queryByText(/900 000/)).toBeNull()
    expect(screen.queryByRole('button', { name: /ver perfil/i })).toBeNull()
  })

  it('choosing: the window, then back on Mis propiedades with "Ahora trabajas con Miguel"', async () => {
    svc.choose.mockResolvedValue({ ok: true })
    state.details = { isLoading: false, data: listingWith() }
    renderPage()
    fireEvent.click(btn('Elegir a Miguel'))
    expect(screen.getByRole('alertdialog', { name: '¿Trabajar con Miguel?' })).toBeTruthy()
    fireEvent.click(btn('Sí, elegir a Miguel'))
    expect(await screen.findByText(/MIS PROPIEDADES/)).toBeTruthy()
    expect(screen.getByText(/"asesorNotice":"chosen"/)).toBeTruthy()
    expect(screen.getByText(/"first":"Miguel"/)).toBeTruthy()
  })

  it('once chosen: his card first, "Trabajas con Miguel", DEJAR DE TRABAJAR; the others CAMBIAR A; "Tú eliges" and Ninguno gone', () => {
    state.details = { isLoading: false, data: listingWith({ assignedRealtorId: 'j', assignmentStatus: 'accepted' }) }
    renderPage()
    const first = within(cards()[0]!)
    expect(first.getByRole('heading', { name: 'Jorge Morales' })).toBeTruthy()
    expect(first.getByText('Trabajas con Jorge')).toBeTruthy()
    expect(first.getByRole('button', { name: 'Dejar de trabajar con Jorge' })).toBeTruthy()
    expect(first.queryByRole('button', { name: /elegir/i })).toBeNull()
    expect(within(cards()[1]!).getByRole('button', { name: 'Cambiar a Miguel' })).toBeTruthy()
    expect(screen.queryByText(/Tú eliges/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ninguno por ahora' })).toBeNull()
  })

  it('CAMBIAR A: the window says who stops receiving the messages', () => {
    state.details = { isLoading: false, data: listingWith({ assignedRealtorId: 'j', assignmentStatus: 'accepted' }) }
    renderPage()
    fireEvent.click(btn('Cambiar a Rosa'))
    expect(screen.getByText('Rosa recibe tu WhatsApp. Jorge deja de recibir los mensajes de compradores.')).toBeTruthy()
  })

  it('DEJAR DE TRABAJAR: asks, stops through the gateway, and the card offers ELEGIR again after the reload', async () => {
    svc.stop.mockResolvedValue({ ok: true })
    state.details = { isLoading: false, data: listingWith({ assignedRealtorId: 'm', assignmentStatus: 'accepted' }) }
    renderPage()
    fireEvent.click(btn('Dejar de trabajar con Miguel'))
    expect(screen.getByRole('alertdialog', { name: '¿Dejar de trabajar con Miguel?' })).toBeTruthy()
    fireEvent.click(btn('Dejar de trabajar'))
    await waitFor(() => expect(svc.stop).toHaveBeenCalledWith(expect.objectContaining({ listingId: 'L1', asesorUid: 'm' })))
    expect(await screen.findByText(/MIS PROPIEDADES/)).toBeTruthy()
    expect(screen.getByText(/"asesorNotice":"stopped"/)).toBeTruthy()
  })

  it('Ninguno por ahora closes the banner for these offers and goes back; nobody is told, nothing is written', async () => {
    state.details = { isLoading: false, data: listingWith() }
    renderPage()
    fireEvent.click(btn('Ninguno por ahora'))
    expect(await screen.findByText(/MIS PROPIEDADES/)).toBeTruthy()
    expect(readNinguno('L1')).toBe('j,m,r')
    expect(svc.choose).not.toHaveBeenCalled()
    expect(svc.stop).not.toHaveBeenCalled()
    expect(legacy.assign).not.toHaveBeenCalled()
  })

  it('gateway off (production): ELEGIR opens today\'s invitation, in those words', () => {
    state.gateway = false
    state.details = { isLoading: false, data: listingWith() }
    renderPage()
    fireEvent.click(btn('Elegir a Rosa'))
    expect(screen.getByText('Le enviamos una invitación a Rosa. Cuando acepte, recibe los mensajes de compradores.')).toBeTruthy()
    expect(btn('Sí, invitar a Rosa')).toBeTruthy()
  })

  it('gateway off, an invitation pending: "Invitaste a", CANCELAR INVITACIÓN, and no other choice meanwhile', () => {
    state.gateway = false
    state.details = { isLoading: false, data: listingWith({ assignedRealtorId: 'm', assignmentStatus: 'pending_acceptance' }) }
    renderPage()
    const first = within(cards()[0]!)
    expect(first.getByText('Invitaste a Miguel')).toBeTruthy()
    expect(first.getByText('Espera su respuesta.')).toBeTruthy()
    expect(first.getByRole('button', { name: 'Cancelar invitación' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /quitar asesor/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /^elegir/i })).toBeNull()
  })

  it('who declined sits apart under "No aceptaron", without buttons', () => {
    state.details = { isLoading: false, data: listingWith({ declinedRealtorIds: ['r'] }) }
    renderPage()
    expect(screen.getByText('No aceptaron')).toBeTruthy()
    const declined = screen.getByTestId('asesores-declined')
    expect(within(declined).getByText('Rosa Chunga')).toBeTruthy()
    expect(within(declined).queryByRole('button')).toBeNull()
  })

  it('nobody yet: the app\'s empty words', () => {
    state.claims = { data: [], isLoading: false, isError: false, refetch: () => {} }
    state.details = { isLoading: false, data: listingWith() }
    renderPage()
    expect(screen.getByText('Aún no hay asesores interesados')).toBeTruthy()
  })

  it('links to Buenas prácticas', () => {
    state.details = { isLoading: false, data: listingWith() }
    renderPage()
    expect(screen.getByRole('link', { name: /buenas prácticas/i }).getAttribute('href')).toBe('/app/buenas-practicas')
  })
})
