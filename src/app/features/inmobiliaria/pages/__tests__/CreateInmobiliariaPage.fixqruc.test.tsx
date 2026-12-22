// @vitest-environment jsdom
// FIX-Q-w-ruc — «Activar Negocio · este RUC ya tiene una página» at phone width (concept m-w-rucclaimed, L134),
// behind the phoneActivar switch: off, or on a computer, nothing changes.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { RucLookup } from '../../services/inmobiliariaService'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean | 'loading'>, phone: true }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => state.switches[n] ?? false,
  useCapabilitySwitch: (n: string) => state.switches[n] === true,
}))
vi.mock('@/app/components/shell/phoneShell', () => ({ usePhoneWidth: () => state.phone }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))
const svc = vi.hoisted(() => ({ lookup: vi.fn(), create: vi.fn() }))
vi.mock('../../services/inmobiliariaService', () => ({
  warmRucLookup: () => Promise.resolve(),
  lookupRuc: (...a: unknown[]) => svc.lookup(...a),
  createInmobiliaria: (...a: unknown[]) => svc.create(...a),
  newIdempotencyKey: () => 'key-0000000000000001',
}))
vi.mock('../../services/membershipService', async (orig) => ({
  ...(await orig<typeof import('../../services/membershipService')>()),
  readMine: () => Promise.resolve({ ok: true, mine: { member: null, request: null } }),
}))
vi.mock('../../services/myListingsCount', () => ({ countMyListings: () => Promise.resolve(0) }))

vi.mock('../../components/DistrictPickerMap', () => ({ default: () => null }))

import CreateInmobiliariaPage from '../CreateInmobiliariaPage'


const RUC = '20999999957'
const found: RucLookup = {
  state: 'found', ruc: RUC, legalName: 'SOL DEL NORTE INMOBILIARIA S.A.C.', estado: 'ACTIVO', condicion: 'HABIDO',
  active: true, habido: true, goodStanding: true,
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  state.switches = { commandGateway: true, inmobiliarias: true, inmobiliariaCreate: true, membershipJoin: true, webConceptAlign: true, phoneActivar: true }
  state.phone = true
  svc.lookup.mockReset().mockResolvedValue(found)
  svc.create.mockReset().mockResolvedValue({
    ok: false, thrown: false, code: 'conflict', reason: 'ruc_taken', message: 'x',
    claim: { name: 'Sol del Norte', logoKey: null, verified: false },
  })
})

async function claim() {
  render(
    <MemoryRouter initialEntries={['/app/inmobiliaria/crear']}>
      <Routes><Route path="/app/inmobiliaria/crear" element={<CreateInmobiliariaPage />} /></Routes>
    </MemoryRouter>,
  )
  fireEvent.change(screen.getByLabelText('RUC'), { target: { value: RUC } })
  await waitFor(() => expect((screen.getByLabelText('Nombre que verá la gente') as HTMLInputElement).value).not.toBe(''))
  fireEvent.click(screen.getByRole('button', { name: /distritos donde trabajan/i }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'Castilla' }))
  fireEvent.click(screen.getByRole('button', { name: /^listo · /i }))
  fireEvent.click(screen.getByRole('button', { name: /crear inmobiliaria/i }))
  await waitFor(() => expect(screen.getByText('Este RUC ya tiene una página en Oqupa')).toBeTruthy())
}

describe('a RUC that already has a page, at phone width (m-w-rucclaimed)', () => {
  it('the header is just the close and the name: no step, no bars, no intro line', async () => {
    await claim()
    expect(screen.getByText('Activar Oqupa Negocio')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Datos de la empresa' })).toBeTruthy()
    expect(screen.queryByText('Paso 1 de 2')).toBeNull()
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.queryByText('Con tu RUC completamos los datos de tu empresa.')).toBeNull()
  })

  it('the card says what to do and offers PEDIR ENTRAR and SOY REPRESENTANTE LEGAL', async () => {
    await claim()
    expect(screen.getByText('Si trabajas ahí, pide entrar. Si eres representante legal, confirma tu identidad para administrarla.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pedir entrar' })).toBeTruthy()
    const legal = screen.getByRole('link', { name: 'Soy representante legal' })
    expect(legal.getAttribute('href')).toMatch(/^mailto:/)
    expect(decodeURIComponent(legal.getAttribute('href') ?? '')).toContain('Soy representante legal de Sol del Norte')
  })

  it('the RUC box carries the info mark in place of the green check', async () => {
    await claim()
    expect(screen.getByTestId('ruc-claimed-info')).toBeTruthy()
  })

  it('on a computer none of it changes', async () => {
    state.phone = false
    render(
      <MemoryRouter initialEntries={['/app/inmobiliaria/crear']}>
        <Routes><Route path="/app/inmobiliaria/crear" element={<CreateInmobiliariaPage />} /></Routes>
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText('RUC'), { target: { value: RUC } })
    await waitFor(() => expect((screen.getByLabelText('Nombre que verá la gente') as HTMLInputElement).value).not.toBe(''))
    fireEvent.click(screen.getByRole('button', { name: /distritos donde trabajan/i }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Castilla' }))
    fireEvent.click(screen.getByRole('button', { name: /^listo · /i }))
    fireEvent.click(screen.getByRole('button', { name: /crear inmobiliaria/i }))
    await waitFor(() => expect(screen.getByText('Este RUC ya tiene una página en Oqupa')).toBeTruthy())
    expect(screen.queryByRole('link', { name: 'Soy representante legal' })).toBeNull()
    expect(screen.getByText('Si trabajas ahí, pide entrar. Un administrador te acepta.')).toBeTruthy()
    expect(screen.queryByTestId('ruc-claimed-info')).toBeNull()
  })
})
