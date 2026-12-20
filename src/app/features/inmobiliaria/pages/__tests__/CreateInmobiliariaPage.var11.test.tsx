// @vitest-environment jsdom
// VAR-11 — Activar Oqupa Negocio at phone width (concept m-w-createagency),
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
vi.mock('../../services/myListingsCount', () => ({ countMyListings: () => Promise.resolve(0) }))

vi.mock('../../components/DistrictPickerMap', () => ({ default: () => null }))

import CreateInmobiliariaPage from '../CreateInmobiliariaPage'

const RUC = '20999999957'
const found: RucLookup = {
  state: 'found', ruc: RUC, legalName: 'BRISA DEL VALLE INMOBILIARIA S.A.C.', estado: 'ACTIVO', condicion: 'HABIDO',
  active: true, habido: true, goodStanding: true,
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  state.switches = { commandGateway: true, inmobiliarias: true, inmobiliariaCreate: true, phoneActivar: true }
  state.phone = true
  svc.lookup.mockReset().mockResolvedValue(found)
})

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/app/inmobiliaria/crear', state: { from: '/app/profile' } }]}>
      <Routes>
        <Route path="/app/inmobiliaria/crear" element={<CreateInmobiliariaPage />} />
        <Route path="/app/profile" element={<div>MI PERFIL</div>} />
      </Routes>
    </MemoryRouter>,
  )

describe('phone header, as drawn', () => {
  it('shows Activar Oqupa Negocio, Paso 1 de 2, a close X and the title', () => {
    renderPage()
    expect(screen.getByText('Activar Oqupa Negocio')).toBeTruthy()
    expect(screen.getByText('Paso 1 de 2')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Datos de la empresa' })).toBeTruthy()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1')
  })

  it('hides the shell title only while the phone page is shown', () => {
    const r = renderPage()
    expect(document.documentElement.hasAttribute('data-phone-activar')).toBe(true)
    r.unmount()
    expect(document.documentElement.hasAttribute('data-phone-activar')).toBe(false)
  })

  it('the X goes back to where she came from', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.getByText('MI PERFIL')).toBeTruthy()
  })

  it('off, or on a computer, none of it appears', () => {
    state.switches.phoneActivar = false
    const a = renderPage()
    expect(screen.queryByText('Paso 1 de 2')).toBeNull()
    a.unmount()
    state.switches.phoneActivar = true
    state.phone = false
    renderPage()
    expect(screen.queryByText('Paso 1 de 2')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Datos de la empresa' })).toBeNull()
  })
})

describe('the RUC on a phone', () => {
  it('brings the number keypad and fills the legal name as it is typed', async () => {
    renderPage()
    const box = screen.getByLabelText('RUC') as HTMLInputElement
    expect(box.getAttribute('inputmode')).toBe('numeric')
    fireEvent.change(box, { target: { value: RUC } })
    await waitFor(() => expect(screen.getByText('Encontrado en SUNAT')).toBeTruthy())
    expect(screen.getByText('BRISA DEL VALLE INMOBILIARIA S.A.C.')).toBeTruthy()
    expect((screen.getByLabelText('Nombre que verá la gente') as HTMLInputElement).value).toBe('Brisa del Valle Inmobiliaria')
  })

  it('the page address gets a green check once it is valid', async () => {
    renderPage()
    expect(screen.queryByLabelText('Dirección libre')).toBeNull()
    fireEvent.change(screen.getByLabelText('RUC'), { target: { value: RUC } })
    await waitFor(() => expect(screen.getByLabelText('Dirección libre')).toBeTruthy())
  })

  it('a claimed RUC shows the claimed card and the sticky bar steps aside', async () => {
    svc.create.mockResolvedValue({
      ok: false, thrown: false, code: 'conflict', reason: 'ruc_taken', message: 'x',
      claim: { name: 'Sol del Norte', logoKey: null, verified: false },
    })
    renderPage()
    fireEvent.change(screen.getByLabelText('RUC'), { target: { value: RUC } })
    await waitFor(() => expect((screen.getByLabelText('Nombre que verá la gente') as HTMLInputElement).value).not.toBe(''))
    expect(document.querySelector('[data-phone-activar-bar]')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /distritos donde trabajan/i }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Castilla' }))
    fireEvent.click(screen.getByRole('button', { name: /^listo · /i }))
    fireEvent.click(screen.getByRole('button', { name: /crear inmobiliaria/i }))
    await waitFor(() => expect(screen.getByText('Este RUC ya tiene una página en Oqupa')).toBeTruthy())
    expect(screen.getByText('Sol del Norte')).toBeTruthy()
    expect(document.querySelector('[data-phone-activar-bar]')).toBeNull()
  })
})
