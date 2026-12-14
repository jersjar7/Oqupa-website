// @vitest-environment jsdom
// NEG-11 — «Activar · tu inmobiliaria» on the website (concept w-createagency,
// w-districts, w-rucclaimed): after ACC-03's RUC, SUNAT card and public name
// come the page address (oqupa.com/<slug>, suggested from the name), the
// districts they work in (the official list, the map, chips, a counted LISTO)
// and one line saying her listings move to the inmobiliaria with her in charge
// (ADR-083). CREAR INMOBILIARIA needs all of it. Every RUC and company here is
// made up.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { CreateResult, RucLookup } from '../../services/inmobiliariaService'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean | 'loading'> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))
const svc = vi.hoisted(() => ({ lookup: vi.fn(), create: vi.fn(), count: vi.fn(), keys: 0 }))
vi.mock('../../services/inmobiliariaService', () => ({
  warmRucLookup: () => Promise.resolve(),
  lookupRuc: (...a: unknown[]) => svc.lookup(...a),
  createInmobiliaria: (...a: unknown[]) => svc.create(...a),
  newIdempotencyKey: () => `key-000000000000000${++svc.keys}`,
  CREATE_FAILED: 'No pudimos crear la inmobiliaria. Vuelve a intentarlo.',
  SIGNED_OUT: 'Inicia sesión para continuar.',
}))
vi.mock('../../services/myListingsCount', () => ({ countMyListings: (uid: string) => svc.count(uid) }))
vi.mock('../../components/DistrictPickerMap', () => ({
  default: ({ onToggle }: { onToggle: (c: string) => void }) => (
    <button type="button" onClick={() => onToggle('PE200115')}>map-click-26</button>
  ),
}))

import CreateInmobiliariaPage from '../CreateInmobiliariaPage'

const RUC = '20999999957'
const found: RucLookup = {
  state: 'found', ruc: RUC, legalName: 'BRISA DEL VALLE INMOBILIARIA S.A.C.', estado: 'ACTIVO', condicion: 'HABIDO',
  active: true, habido: true, goodStanding: true,
}
const refused = (over: Partial<Extract<CreateResult, { ok: false }>> = {}): CreateResult => ({
  ok: false, thrown: false, code: 'invalid', reason: null, message: 'x', claim: null, ...over,
})

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  state.switches = { commandGateway: true, inmobiliarias: true, inmobiliariaCreate: true }
  svc.lookup.mockReset().mockResolvedValue(found)
  svc.create.mockReset().mockResolvedValue({ ok: true, inmId: 'inm1', name: 'Brisa del Valle Inmobiliaria' })
  svc.count.mockReset().mockResolvedValue(6)
  svc.keys = 0
})

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/app/inmobiliaria/crear']}>
      <Routes>
        <Route path="/app/inmobiliaria/crear" element={<CreateInmobiliariaPage />} />
        <Route path="/app/profile" element={<div>MI PERFIL</div>} />
      </Routes>
    </MemoryRouter>,
  )

const rucBox = () => screen.getByLabelText('RUC') as HTMLInputElement
const nameBox = () => screen.getByLabelText('Nombre que verá la gente') as HTMLInputElement
const slugBox = () => screen.getByLabelText('Dirección de tu página') as HTMLInputElement
const districtsButton = () => screen.getByRole('button', { name: /distritos donde trabajan/i })
const createButton = () => screen.getByRole('button', { name: /crear inmobiliaria/i })
const isDisabled = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true'
const keyOf = (n: number) => (svc.create.mock.calls[n]?.[0] as { idempotencyKey?: string } | undefined)?.idempotencyKey

async function fillFound() {
  renderPage()
  fireEvent.change(rucBox(), { target: { value: RUC } })
  await waitFor(() => expect(nameBox().value).toBe('Brisa del Valle Inmobiliaria'))
}

function pick(...names: string[]) {
  fireEvent.click(districtsButton())
  for (const n of names) fireEvent.click(screen.getByRole('checkbox', { name: n }))
  fireEvent.click(screen.getByRole('button', { name: /^listo · /i }))
}

describe('the page address', () => {
  it('is suggested from the name SUNAT filled, after oqupa.com/', async () => {
    await fillFound()
    expect(slugBox().value).toBe('brisa-del-valle-inmobiliaria')
    expect(screen.getByText('oqupa.com/')).toBeTruthy()
    expect(slugBox().getAttribute('maxlength')).toBe('40')
  })

  it('follows the name while the person has not touched it', async () => {
    await fillFound()
    fireEvent.change(nameBox(), { target: { value: 'Brisa Piura' } })
    expect(slugBox().value).toBe('brisa-piura')
  })

  it('once edited by hand, the name no longer changes it', async () => {
    await fillFound()
    fireEvent.change(slugBox(), { target: { value: 'brisa' } })
    fireEvent.change(nameBox(), { target: { value: 'Otra Cosa' } })
    expect(slugBox().value).toBe('brisa')
  })

  it('keeps lowercase letters, digits and hyphens; a space becomes a hyphen; accents go', async () => {
    await fillFound()
    fireEvent.change(slugBox(), { target: { value: 'Brisa Piñata.2026' } })
    expect(slugBox().value).toBe('brisa-pinata2026')
  })

  it('an address the server would refuse says why when the field is left, and blocks CREAR', async () => {
    await fillFound()
    pick('Piura')
    fireEvent.change(slugBox(), { target: { value: 'ab' } })
    fireEvent.blur(slugBox())
    expect(screen.getByText('Usa de 3 a 40 letras, números o guiones, sin espacios ni tildes.')).toBeTruthy()
    expect(isDisabled(createButton())).toBe(true)
  })

  it('a reserved word reads as taken', async () => {
    await fillFound()
    fireEvent.change(slugBox(), { target: { value: 'explorar' } })
    fireEvent.blur(slugBox())
    expect(screen.getByText('Esa dirección ya está en uso. Prueba otra.')).toBeTruthy()
  })
})

describe('the districts', () => {
  it('empty: the field invites a choice', async () => {
    await fillFound()
    expect(districtsButton().textContent).toContain('Elige en la lista o en el mapa')
    expect(districtsButton().textContent).toContain('Elegir')
  })

  it('opens the picker; LISTO puts the names, the count and Cambiar in the field', async () => {
    await fillFound()
    pick('Piura', 'Castilla')
    expect(screen.queryByRole('heading', { name: '¿En qué distritos trabajan?' })).toBeNull()
    expect(districtsButton().textContent).toContain('Piura, Castilla')
    expect(districtsButton().textContent).toContain('2 distritos')
    expect(districtsButton().textContent).toContain('Cambiar')
  })

  it('three districts, one of them from the map', async () => {
    await fillFound()
    fireEvent.click(districtsButton())
    fireEvent.click(screen.getByRole('checkbox', { name: 'Piura' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Castilla' }))
    fireEvent.click(screen.getByText('map-click-26'))
    fireEvent.click(screen.getByRole('button', { name: /listo · 3 distritos/i }))
    expect(districtsButton().textContent).toContain('Piura, Castilla, Veintiséis de Octubre')
  })

  it('CANCELAR keeps what the field had', async () => {
    await fillFound()
    pick('Piura')
    fireEvent.click(districtsButton())
    fireEvent.click(screen.getByRole('checkbox', { name: 'Castilla' }))
    fireEvent.click(screen.getByRole('button', { name: /^cancelar$/i }))
    expect(districtsButton().textContent).toContain('Piura')
    expect(districtsButton().textContent).not.toContain('Castilla')
    expect(districtsButton().textContent).toContain('1 distrito')
  })

  it('reopening starts from what the field holds', async () => {
    await fillFound()
    pick('Castilla')
    fireEvent.click(districtsButton())
    expect(screen.getByRole('checkbox', { name: 'Castilla' }).getAttribute('aria-checked')).toBe('true')
  })
})

describe('the listings line (ADR-083)', () => {
  it('names how many of her listings move and to which name', async () => {
    await fillFound()
    expect(await screen.findByText('Tú administrarás la página. Tus 6 publicaciones pasan a Brisa del Valle Inmobiliaria, contigo a cargo.')).toBeTruthy()
    expect(svc.count).toHaveBeenCalledWith('me')
  })

  it('one listing', async () => {
    svc.count.mockResolvedValue(1)
    await fillFound()
    expect(await screen.findByText('Tú administrarás la página. Tu publicación pasa a Brisa del Valle Inmobiliaria, contigo a cargo.')).toBeTruthy()
  })

  it('none: only that she will run the page', async () => {
    svc.count.mockResolvedValue(0)
    await fillFound()
    expect(await screen.findByText('Tú administrarás la página.')).toBeTruthy()
  })

  it('the count could not be read: the line without a number', async () => {
    svc.count.mockResolvedValue(null)
    await fillFound()
    expect(await screen.findByText('Tú administrarás la página. Tus publicaciones pasan a Brisa del Valle Inmobiliaria, contigo a cargo.')).toBeTruthy()
  })

  it('no name yet: "tu inmobiliaria"', async () => {
    svc.lookup.mockResolvedValue({ state: 'not_found' })
    renderPage()
    fireEvent.change(rucBox(), { target: { value: RUC } })
    expect(await screen.findByText('Tú administrarás la página. Tus 6 publicaciones pasan a tu inmobiliaria, contigo a cargo.')).toBeTruthy()
  })
})

describe('CREAR INMOBILIARIA', () => {
  it('needs the RUC, the name, an address and at least one district', async () => {
    await fillFound()
    expect(isDisabled(createButton())).toBe(true)
    pick('Piura')
    expect(isDisabled(createButton())).toBe(false)
    fireEvent.change(slugBox(), { target: { value: '' } })
    expect(isDisabled(createButton())).toBe(true)
  })

  it('sends the address and the district codes in the order chosen', async () => {
    await fillFound()
    pick('Castilla', 'Piura')
    fireEvent.click(createButton())
    await screen.findByRole('heading', { name: 'Creaste Brisa del Valle Inmobiliaria' })
    expect(svc.create).toHaveBeenCalledWith({
      uid: 'me', ruc: RUC, name: 'Brisa del Valle Inmobiliaria', idempotencyKey: 'key-0000000000000001',
      slug: 'brisa-del-valle-inmobiliaria', districts: ['PE200104', 'PE200101'],
    })
  })

  it('an address already in use: said under the address field, not as a general error; a new address is a new attempt', async () => {
    svc.create
      .mockResolvedValueOnce(refused({ reason: 'slug_taken', message: 'Esa dirección ya está en uso. Prueba otra.' }))
      .mockResolvedValueOnce({ ok: true, inmId: 'inm1', name: 'Brisa del Valle Inmobiliaria' })
    await fillFound()
    pick('Piura')
    fireEvent.click(createButton())
    expect(await screen.findByText('Esa dirección ya está en uso. Prueba otra.')).toBeTruthy()
    expect(slugBox().getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByRole('alert', { name: /dirección/ })).toBeNull()
    expect(isDisabled(createButton())).toBe(true)
    fireEvent.change(slugBox(), { target: { value: 'brisa-piura' } })
    expect(screen.queryByText('Esa dirección ya está en uso. Prueba otra.')).toBeNull()
    fireEvent.click(createButton())
    await screen.findByRole('heading', { name: 'Creaste Brisa del Valle Inmobiliaria' })
    expect(keyOf(0)).not.toBe(keyOf(1))
  })

  it('after a lost answer, changing the districts is a new attempt with a new key', async () => {
    svc.create
      .mockResolvedValueOnce(refused({ thrown: true, code: 'error', message: 'No pudimos crear la inmobiliaria. Vuelve a intentarlo.' }))
      .mockResolvedValueOnce({ ok: true, inmId: 'inm1', name: 'Brisa del Valle Inmobiliaria' })
    await fillFound()
    pick('Piura')
    fireEvent.click(createButton())
    await screen.findByText('No pudimos crear la inmobiliaria. Vuelve a intentarlo.')
    pick('Castilla')
    fireEvent.click(createButton())
    await screen.findByRole('heading', { name: 'Creaste Brisa del Valle Inmobiliaria' })
    expect(keyOf(0)).not.toBe(keyOf(1))
  })

  it('after a lost answer with nothing changed, the retry reuses the key', async () => {
    svc.create
      .mockResolvedValueOnce(refused({ thrown: true, code: 'error', message: 'No pudimos crear la inmobiliaria. Vuelve a intentarlo.' }))
      .mockResolvedValueOnce({ ok: true, inmId: 'inm1', name: 'Brisa del Valle Inmobiliaria' })
    await fillFound()
    pick('Piura')
    fireEvent.click(createButton())
    await screen.findByText('No pudimos crear la inmobiliaria. Vuelve a intentarlo.')
    await act(async () => { fireEvent.click(createButton()) })
    expect(keyOf(0)).toBe(keyOf(1))
  })

  it('a districts refusal: the server\'s sentence above the button', async () => {
    svc.create.mockResolvedValue(refused({ reason: 'districts', message: 'Elige los distritos de la lista.' }))
    await fillFound()
    pick('Piura')
    fireEvent.click(createButton())
    expect((await screen.findByRole('alert')).textContent).toContain('Elige los distritos de la lista.')
  })
})

describe('RUC ya registrado hides the rest of the form', () => {
  it('no address, no districts, no listings line', async () => {
    svc.create.mockResolvedValue(refused({
      reason: 'ruc_taken', message: 'RUC ya registrado.', claim: { name: 'Casas Arena', logoKey: null, verified: false },
    }))
    await fillFound()
    pick('Piura')
    fireEvent.click(createButton())
    await screen.findByText('Este RUC ya tiene una página en Oqupa')
    expect(screen.queryByLabelText('Dirección de tu página')).toBeNull()
    expect(screen.queryByRole('button', { name: /distritos donde trabajan/i })).toBeNull()
    expect(screen.queryByText(/Tú administrarás la página/)).toBeNull()
  })
})
