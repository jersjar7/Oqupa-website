// @vitest-environment jsdom
// COV-02 — «RUC ya registrado: falta que confirmen» as drawn (concept
// w-rucclaimed-waiting F33), behind `webConceptAlign`: the card's title in
// Gotham with no label above it, the inmobiliaria in a muted box, and the
// waiting box with a clock, «Falta que … confirme», until when the ask lasts
// and Retirar at its side. With the switch off, ACC-03/ACC-05 as built.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' }, user: { isVerifiedRealtor: false } }),
}))
const svc = vi.hoisted(() => ({ withdraw: vi.fn(), mine: vi.fn() }))
vi.mock('../../services/membershipService', async (orig) => ({
  ...(await orig<typeof import('../../services/membershipService')>()),
  withdrawRequest: (...a: unknown[]) => svc.withdraw(...a),
  readMine: (...a: unknown[]) => svc.mine(...a),
}))

vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))
vi.mock('../../services/inmobiliariaService', () => ({
  createInmobiliaria: vi.fn(), lookupRuc: vi.fn(), newIdempotencyKey: () => 'k', warmRucLookup: vi.fn(),
}))
vi.mock('../../services/myListingsCount', () => ({ countMyListings: () => Promise.resolve(0) }))
vi.mock('../../components/DistrictPickerMap', () => ({ default: () => null }))

import { ClaimCard } from '../../pages/CreateInmobiliariaPage'

const ON = { commandGateway: true, inmobiliarias: true, membershipJoin: true, webConceptAlign: true }
const DEC23 = Date.parse('2026-12-23T17:00:00Z')
const CLAIM = { name: 'Sol del Norte', logoKey: null, verified: false }

const view = () => render(<MemoryRouter><ClaimCard claim={CLAIM as never} ruc="20601234567" /></MemoryRouter>)

beforeEach(() => {
  state.switches = { ...ON }
  svc.withdraw.mockReset(); svc.mine.mockReset()
  svc.mine.mockResolvedValue({ ok: true, mine: { member: null, request: { inmName: 'Sol del Norte', expiresAt: DEC23 } } })
})

describe('drawn (switch on)', () => {
  it('the title alone, the inmobiliaria in a muted box', async () => {
    view()
    expect(screen.getByRole('heading', { name: 'Este RUC ya tiene una página en Oqupa' }).className).toContain('font-sans')
    expect(screen.queryByText('RUC ya registrado')).toBeNull()
    const box = screen.getByTestId('claim-company')
    expect(within(box).getByText('Sol del Norte')).toBeTruthy()
    expect(within(box).getByText('Sin verificar')).toBeTruthy()
    expect(within(box).getByText('SN')).toBeTruthy()
    await screen.findByText('Falta que Sol del Norte confirme')
  })

  it('the waiting box: a clock, until when, and Retirar beside it', async () => {
    svc.withdraw.mockResolvedValue({ ok: true })
    view()
    const box = await screen.findByTestId('join-waiting')
    expect(within(box).getByTestId('join-waiting-clock')).toBeTruthy()
    expect(within(box).getByText('Falta que Sol del Norte confirme')).toBeTruthy()
    expect(within(box).getByText('Un administrador tiene que aceptarte. Tu pedido vence el 23 de diciembre.')).toBeTruthy()
    fireEvent.click(within(box).getByRole('button', { name: 'Retirar' }))
    await screen.findByRole('button', { name: /pedir entrar/i })
    expect(svc.withdraw).toHaveBeenCalledTimes(1)
  })
})

describe('switch off: as built', () => {
  it('the RUC YA REGISTRADO label and the serif title; no waiting clock', async () => {
    state.switches = { ...ON, webConceptAlign: false }
    view()
    expect(screen.getByText('RUC ya registrado')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Este RUC ya tiene una página en Oqupa' }).className).toContain('font-serif')
    await screen.findByText('Falta que Sol del Norte confirme')
    expect(screen.queryByTestId('join-waiting-clock')).toBeNull()
  })
})
