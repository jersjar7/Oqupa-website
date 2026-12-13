// @vitest-environment jsdom
// PUB-16 — the lines at the top of Mis propiedades (concept w-misprops /
// w-mispropschosen): "3 asesores quieren ayudarte…" with VER ASESORES, and
// "Trabajas con Miguel Castro en tu casa en Castilla" with CAMBIAR and
// "Dejar de trabajar con Miguel".
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const svc = vi.hoisted(() => ({ stop: vi.fn() }))
vi.mock('../../services/asesorChoiceService', () => ({
  chooseAsesor: vi.fn(),
  stopAsesor: (...a: unknown[]) => svc.stop(...a),
  newIdempotencyKey: () => 'key-1',
}))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { unassignRealtor: vi.fn(), assignRealtorToListing: vi.fn() } }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'owner-1' } }),
}))

import AsesorBanners, { type BannerEntry } from '../AsesorBanners'
import { writeNinguno } from '../../lib/ninguno'

const claim = (realtorId: string, realtorName: string) => ({
  id: `L1_${realtorId}`, realtorId, realtorName, realtorBusinessName: '', realtorPhone: '+51900000001', claimedAt: new Date(),
})
const MIGUEL = claim('m', 'Miguel Castro')
const ROSA = claim('r', 'Rosa Chunga')
const JORGE = claim('j', 'Jorge Morales')

function entry(listing: Record<string, unknown>, claims: ReturnType<typeof claim>[] | undefined, propertyType = 'casa'): BannerEntry {
  return {
    listing: { id: 'L1', status: 'active', wantsRealtorHelp: true, currentClaimsCount: claims?.length ?? 0, ...listing },
    property: { propertyType, operationType: 'venta', location: { distrito: 'Castilla' } },
    claims,
  } as unknown as BannerEntry
}

function renderBanners(entries: BannerEntry[], onNotice = vi.fn()) {
  const qc = new QueryClient()
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter><AsesorBanners entries={entries} gatewayOn onNotice={onNotice} /></MemoryRouter>
    </QueryClientProvider>,
  )
  return onNotice
}

beforeEach(() => {
  svc.stop.mockReset()
  try { localStorage.clear() } catch { /* none */ }
})

describe('AsesorBanners', () => {
  it('offers waiting: how many, who, "Tú eliges", and VER ASESORES to the screen', () => {
    renderBanners([entry({}, [MIGUEL, ROSA, JORGE])])
    expect(screen.getByText('3 asesores quieren ayudarte a vender tu casa en Castilla')).toBeTruthy()
    expect(screen.getByText('Miguel, Rosa y Jorge. Tú eliges a uno, o a ninguno.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver asesores' }).getAttribute('href')).toBe('/app/listings/L1/agents')
    expect(screen.getByText('MC')).toBeTruthy()
  })

  it('Ninguno por ahora closed it; a new asesor offering opens it again', () => {
    writeNinguno('L1', 'm,r')
    renderBanners([entry({}, [MIGUEL, ROSA])])
    expect(screen.queryByText(/quieren ayudarte/)).toBeNull()
  })

  it('…and opens again when someone new offers', () => {
    writeNinguno('L1', 'm,r')
    renderBanners([entry({}, [MIGUEL, ROSA, JORGE])])
    expect(screen.getByText('3 asesores quieren ayudarte a vender tu casa en Castilla')).toBeTruthy()
  })

  it('chosen: "Trabajas con …", who gets the messages, CAMBIAR and Dejar de trabajar', () => {
    renderBanners([entry({ assignedRealtorId: 'm', assignmentStatus: 'accepted' }, [MIGUEL, ROSA])])
    expect(screen.getByText('Trabajas con Miguel Castro en tu casa en Castilla')).toBeTruthy()
    expect(screen.getByText('Miguel recibe los mensajes de compradores.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Cambiar' }).getAttribute('href')).toBe('/app/listings/L1/agents')
    expect(screen.getByRole('button', { name: 'Dejar de trabajar con Miguel' })).toBeTruthy()
  })

  it('Dejar de trabajar asks with the concept\'s window, stops, and says buyers write to her', async () => {
    svc.stop.mockResolvedValue({ ok: true })
    const onNotice = renderBanners([entry({ assignedRealtorId: 'm', assignmentStatus: 'accepted' }, [MIGUEL])])
    fireEvent.click(screen.getByRole('button', { name: 'Dejar de trabajar con Miguel' }))
    expect(screen.getByRole('alertdialog', { name: '¿Dejar de trabajar con Miguel?' })).toBeTruthy()
    expect(screen.getByText('Tu casa en Castilla')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dejar de trabajar' }))
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith('stopped'))
    expect(svc.stop).toHaveBeenCalledWith(expect.objectContaining({ listingId: 'L1', asesorUid: 'm' }))
  })

  it('an invitation pending: buyers still reach her; Cancelar invitación', () => {
    renderBanners([entry({ assignedRealtorId: 'm', assignmentStatus: 'pending_acceptance' }, [MIGUEL])])
    expect(screen.getByText('Invitaste a Miguel Castro para tu casa en Castilla')).toBeTruthy()
    expect(screen.getByText('Los compradores te escriben a ti hasta que Miguel acepte.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar invitación' })).toBeTruthy()
  })

  it('nothing while the offers are still loading, and nothing for a listing with no help and no asesor', () => {
    renderBanners([entry({ assignedRealtorId: 'm', assignmentStatus: 'accepted' }, undefined), entry({ wantsRealtorHelp: false }, [])])
    expect(screen.queryByRole('region')).toBeNull()
    expect(screen.queryByText(/Trabajas con/)).toBeNull()
  })

  it('one line per listing', () => {
    renderBanners([
      entry({ assignedRealtorId: 'm', assignmentStatus: 'accepted' }, [MIGUEL]),
      { ...entry({}, [ROSA], 'departamento'), listing: { id: 'L2', status: 'active', wantsRealtorHelp: true } } as unknown as BannerEntry,
    ])
    expect(screen.getByText('Trabajas con Miguel Castro en tu casa en Castilla')).toBeTruthy()
    expect(screen.getByText('1 asesor quiere ayudarte a vender tu departamento en Castilla')).toBeTruthy()
  })
})
