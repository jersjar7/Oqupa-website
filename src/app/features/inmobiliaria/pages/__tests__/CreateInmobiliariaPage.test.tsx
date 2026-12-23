// @vitest-environment jsdom
// ACC-03 on the website — "Crear mi inmobiliaria" (concept w-createagency,
// w-rucclaimed, m-w-createagency; only the RUC, the SUNAT card, the public
// name and CREAR INMOBILIARIA in this item). Behind three server switches:
// commandGateway, inmobiliarias, inmobiliariaCreate — any off, no page.
// Every RUC and company here is made up.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { CreateResult, RucLookup } from '../../services/inmobiliariaService'

const state = vi.hoisted(() => ({
  switches: {} as Record<string, boolean | 'loading'>,
  meta: null as unknown,
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: unknown) => { state.meta = m } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))
const svc = vi.hoisted(() => ({ warm: vi.fn(), lookup: vi.fn(), create: vi.fn(), keys: 0 }))
vi.mock('../../services/inmobiliariaService', () => ({
  warmRucLookup: (...a: unknown[]) => svc.warm(...a),
  lookupRuc: (...a: unknown[]) => svc.lookup(...a),
  createInmobiliaria: (...a: unknown[]) => svc.create(...a),
  newIdempotencyKey: () => `key-000000000000000${++svc.keys}`,
  CREATE_FAILED: 'No pudimos crear la inmobiliaria. Vuelve a intentarlo.',
  SIGNED_OUT: 'Inicia sesión para continuar.',
}))

// NEG-11 added the listings count and the districts map to the page.
vi.mock('../../services/myListingsCount', () => ({ countMyListings: () => Promise.resolve(0) }))
vi.mock('../../components/DistrictPickerMap', () => ({ default: () => null }))

import CreateInmobiliariaPage from '../CreateInmobiliariaPage'

const RUC = '20999999957'
const RUC_B = '20999999922'
const RUC_PERSON = '10999999919'
const RUC_BAD = '20999999958'
const found = (over: Partial<Extract<RucLookup, { state: 'found' }>> = {}): RucLookup => ({
  state: 'found', ruc: RUC, legalName: 'BRISA DEL VALLE INMOBILIARIA S.A.C.', estado: 'ACTIVO', condicion: 'HABIDO',
  active: true, habido: true, goodStanding: true, ...over,
})
const refused = (over: Partial<Extract<CreateResult, { ok: false }>> = {}): CreateResult => ({
  ok: false, thrown: false, code: 'invalid', reason: null, message: 'x', claim: null, ...over,
})

const renderPage = (from?: string) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/app/inmobiliaria/crear', state: from ? { from } : undefined }]}>
      <Routes>
        <Route path="/app/inmobiliaria/crear" element={<CreateInmobiliariaPage />} />
        <Route path="/app/profile" element={<div>MI PERFIL</div>} />
        <Route path="/negocio/verificar" element={<div>VERIFICAR PAGE</div>} />
        <Route path="/app/listings" element={<div>MIS PROPIEDADES</div>} />
      </Routes>
    </MemoryRouter>,
  )

const rucBox = () => screen.getByLabelText('RUC') as HTMLInputElement
const nameBox = () => screen.getByLabelText('Nombre que verá la gente') as HTMLInputElement
const createButton = () => screen.getByRole('button', { name: /crear inmobiliaria/i })
const isDisabled = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true'
const keyOf = (n: number) => (svc.create.mock.calls[n]?.[0] as { idempotencyKey?: string } | undefined)?.idempotencyKey
const typeRuc = (v: string) => fireEvent.change(rucBox(), { target: { value: v } })
const typeName = (v: string) => fireEvent.change(nameBox(), { target: { value: v } })
// NEG-11: CREAR also needs a district (and a valid page address, suggested from the name).
function pickPiura() {
  fireEvent.click(screen.getByRole('button', { name: /distritos donde trabajan/i }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'Piura' }))
  fireEvent.click(screen.getByRole('button', { name: /^listo · /i }))
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  state.switches = { commandGateway: true, inmobiliarias: true, inmobiliariaCreate: true }
  state.meta = null
  svc.warm.mockReset().mockResolvedValue(undefined)
  svc.lookup.mockReset().mockResolvedValue({ state: 'not_found' })
  svc.create.mockReset()
  svc.keys = 0
})

describe('CreateInmobiliariaPage — switches', () => {
  it.each(['commandGateway', 'inmobiliarias', 'inmobiliariaCreate'])('%s off: no page — back to Mi perfil', (name) => {
    state.switches[name] = false
    renderPage()
    expect(screen.getByText('MI PERFIL')).toBeTruthy()
    expect(svc.warm).not.toHaveBeenCalled()
  })

  it('a switch still loading: neither the form nor a redirect', () => {
    state.switches.inmobiliariaCreate = 'loading'
    renderPage()
    expect(screen.queryByText('MI PERFIL')).toBeNull()
    expect(screen.queryByLabelText('RUC')).toBeNull()
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeTruthy()
  })
})

describe('CreateInmobiliariaPage — the form', () => {
  it('titles itself and says what it does', () => {
    renderPage()
    expect(state.meta).toEqual({ title: 'Crear mi inmobiliaria' })
    // The page title lives in the top bar; no second heading under it.
    expect(screen.queryByText('Datos de la empresa')).toBeNull()
    expect(screen.getByText('Con tu RUC completamos los datos de tu empresa.')).toBeTruthy()
  })

  it('warms the lookup up once on open', () => {
    renderPage()
    expect(svc.warm).toHaveBeenCalledTimes(1)
  })

  it('empty: CREAR INMOBILIARIA is disabled', () => {
    renderPage()
    expect(isDisabled(createButton())).toBe(true)
  })

  it('CREAR INMOBILIARIA spans the whole column at every width', () => {
    renderPage()
    // Width classes land on Button's wrapper; check the button, the wrapper and its row.
    const wrap = createButton().closest('[data-button-wrap]') ?? createButton()
    const classes = [createButton(), wrap, wrap.parentElement!].map((e) => e.className).join(' ')
    expect(classes).toContain('w-full')
    expect(classes).not.toMatch(/sm:w-auto|sm:min-w|sm:justify-end/)
  })

  it('the RUC box keeps digits only, 11 at most, with a number keyboard', () => {
    renderPage()
    typeRuc('20-999 999.95799')
    expect(rucBox().value).toBe(RUC)
    expect(rucBox().getAttribute('inputmode')).toBe('numeric')
  })

  it('no lookup until 11 digits; looking up shows "Buscando en SUNAT…"', async () => {
    let resolve!: (v: RucLookup) => void
    svc.lookup.mockReturnValue(new Promise<RucLookup>((r) => { resolve = r }))
    renderPage()
    typeRuc('2099999995')
    expect(svc.lookup).not.toHaveBeenCalled()
    typeRuc(RUC)
    expect(svc.lookup).toHaveBeenCalledWith(RUC)
    expect(screen.getByText('Buscando en SUNAT…')).toBeTruthy()
    await act(async () => resolve({ state: 'not_found' }))
    expect(screen.queryByText('Buscando en SUNAT…')).toBeNull()
  })

  it('a RUC that fails the local check: error line, no lookup, disabled', () => {
    renderPage()
    typeRuc(RUC_BAD)
    expect(screen.getByText('Ese RUC no es válido. Revisa los números.')).toBeTruthy()
    expect(svc.lookup).not.toHaveBeenCalled()
    typeName('Casas Arena')
    expect(isDisabled(createButton())).toBe(true)
  })

  it('one lookup per distinct RUC — going back to one already asked about does not ask again', async () => {
    svc.lookup.mockImplementation(async (ruc: string) => found({ ruc }))
    renderPage()
    typeRuc(RUC)
    await screen.findByText('Encontrado en SUNAT')
    typeRuc(RUC_B)
    await waitFor(() => expect(svc.lookup).toHaveBeenCalledTimes(2))
    typeRuc('2099999995')
    typeRuc(RUC)
    await screen.findByText('Encontrado en SUNAT')
    expect(svc.lookup).toHaveBeenCalledTimes(2)
  })

  it('found and active: the SUNAT card, the legal name, Activo · Habido; the name filled in', async () => {
    svc.lookup.mockResolvedValue(found())
    renderPage()
    typeRuc(RUC)
    expect(await screen.findByText('Encontrado en SUNAT')).toBeTruthy()
    expect(screen.getByText('BRISA DEL VALLE INMOBILIARIA S.A.C.')).toBeTruthy()
    expect(screen.getByText('Activo · Habido')).toBeTruthy()
    expect(nameBox().value).toBe('Brisa del Valle Inmobiliaria')
    pickPiura()
    expect(isDisabled(createButton())).toBe(false)
  })

  it('found and active but not habido: Activo · No habido', async () => {
    svc.lookup.mockResolvedValue(found({ habido: false, condicion: 'NO HABIDO' }))
    renderPage()
    typeRuc(RUC)
    expect(await screen.findByText('Activo · No habido')).toBeTruthy()
  })

  it('the name is filled in once: a name the person changed is never replaced', async () => {
    svc.lookup.mockImplementation(async (ruc: string) =>
      found({ ruc, legalName: ruc === RUC ? 'BRISA DEL VALLE INMOBILIARIA S.A.C.' : 'CASAS ARENA SAC' }))
    renderPage()
    typeRuc(RUC)
    await waitFor(() => expect(nameBox().value).toBe('Brisa del Valle Inmobiliaria'))
    typeName('Mi Marca')
    typeRuc(RUC_B)
    await waitFor(() => expect(svc.lookup).toHaveBeenCalledTimes(2))
    await screen.findByText('CASAS ARENA SAC')
    expect(nameBox().value).toBe('Mi Marca')
  })

  it('the name is not filled in when the person already wrote one', async () => {
    svc.lookup.mockResolvedValue(found())
    renderPage()
    typeName('Mi Marca')
    typeRuc(RUC)
    await screen.findByText('Encontrado en SUNAT')
    expect(nameBox().value).toBe('Mi Marca')
  })

  it('a RUC 10 (a person\'s own name) never fills the name in', async () => {
    svc.lookup.mockResolvedValue(found({ ruc: RUC_PERSON, legalName: 'APELLIDO OTRO NOMBRE' }))
    renderPage()
    typeRuc(RUC_PERSON)
    await screen.findByText('Encontrado en SUNAT')
    expect(nameBox().value).toBe('')
  })

  it('found but not active: red error with the estado in sentence case; no name field, no button', async () => {
    svc.lookup.mockResolvedValue(found({ active: false, habido: false, estado: 'BAJA DE OFICIO', goodStanding: false }))
    renderPage()
    typeRuc(RUC)
    expect(await screen.findByText('Este RUC no está activo en SUNAT (Baja de oficio). Revisa el número o usa el RUC de una empresa activa.')).toBeTruthy()
    expect(rucBox().getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByText('Encontrado en SUNAT')).toBeNull()
    expect(screen.queryByLabelText('Nombre que verá la gente')).toBeNull()
    expect(screen.queryByRole('button', { name: /crear inmobiliaria/i })).toBeNull()
  })

  it('not active clears a name already written; another RUC brings the form back empty', async () => {
    svc.lookup.mockImplementation(async (ruc: string) =>
      ruc === RUC ? found({ active: false, habido: false, estado: 'BAJA DE OFICIO', goodStanding: false }) : { state: 'not_found' })
    renderPage()
    typeName('Casas Arena')
    typeRuc(RUC)
    await screen.findByText(/Este RUC no está activo en SUNAT/)
    typeRuc(RUC_B)
    await screen.findByText(/No encontramos ese RUC/)
    expect(nameBox().value).toBe('')
    expect(createButton()).toBeTruthy()
  })

  it('not found: the neutral note; the person may continue', async () => {
    svc.lookup.mockResolvedValue({ state: 'not_found' })
    renderPage()
    typeRuc(RUC)
    expect(await screen.findByText('No encontramos ese RUC en SUNAT. Si es correcto, puedes continuar y lo revisamos.')).toBeTruthy()
    typeName('Casas Arena')
    pickPiura()
    expect(isDisabled(createButton())).toBe(false)
  })

  it('not found: the name field takes focus, and asks for the inmobiliaria name', async () => {
    svc.lookup.mockResolvedValue({ state: 'not_found' })
    renderPage()
    expect(nameBox().getAttribute('placeholder')).toBe('Nombre de tu inmobiliaria')
    rucBox().focus()
    typeRuc(RUC)
    await screen.findByText(/No encontramos ese RUC/)
    await waitFor(() => expect(document.activeElement).toBe(nameBox()))
  })

  it('found: the focus stays where it was', async () => {
    svc.lookup.mockResolvedValue(found())
    renderPage()
    rucBox().focus()
    typeRuc(RUC)
    await screen.findByText('Encontrado en SUNAT')
    expect(document.activeElement).toBe(rucBox())
  })

  it.each(['not_ready', 'error', 'stale'] as const)('unavailable (%s): the neutral note; may continue', async (reason) => {
    svc.lookup.mockResolvedValue({ state: 'unavailable', reason })
    renderPage()
    typeRuc(RUC)
    expect(await screen.findByText('No pudimos consultar SUNAT ahora. Puedes continuar y lo revisamos.')).toBeTruthy()
    typeName('Casas Arena')
    pickPiura()
    expect(isDisabled(createButton())).toBe(false)
  })

  it('too many lookups: the server\'s sentence as is; may continue', async () => {
    svc.lookup.mockResolvedValue({ state: 'unavailable', reason: 'limit', message: 'Hiciste muchas consultas. Prueba en unos minutos.' })
    renderPage()
    typeRuc(RUC)
    expect(await screen.findByText('Hiciste muchas consultas. Prueba en unos minutos.')).toBeTruthy()
    typeName('Casas Arena')
    pickPiura()
    expect(isDisabled(createButton())).toBe(false)
  })

  it('too many lookups without a sentence: the neutral note', async () => {
    svc.lookup.mockResolvedValue({ state: 'unavailable', reason: 'limit' })
    renderPage()
    typeRuc(RUC)
    expect(await screen.findByText('No pudimos consultar SUNAT ahora. Puedes continuar y lo revisamos.')).toBeTruthy()
  })

  it('lookup off: no note at all; the form works by hand', async () => {
    svc.lookup.mockResolvedValue({ state: 'unavailable', reason: 'off' })
    renderPage()
    typeRuc(RUC)
    await waitFor(() => expect(svc.lookup).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByText('Buscando en SUNAT…')).toBeNull())
    expect(screen.queryByText(/SUNAT/)).toBeNull()
    typeName('Casas Arena')
    pickPiura()
    expect(isDisabled(createButton())).toBe(false)
  })

  it('phone_required: says so; disabled', async () => {
    svc.lookup.mockResolvedValue({ state: 'unavailable', reason: 'phone_required' })
    renderPage()
    typeRuc(RUC)
    expect(await screen.findByText('Verifica tu número de celular para continuar.')).toBeTruthy()
    typeName('Casas Arena')
    expect(isDisabled(createButton())).toBe(true)
  })

  it('signed out: "Inicia sesión para continuar."', async () => {
    svc.lookup.mockResolvedValue({ state: 'unavailable', reason: 'signed_out', message: 'Inicia sesión para continuar.' })
    renderPage()
    typeRuc(RUC)
    expect(await screen.findByText('Inicia sesión para continuar.')).toBeTruthy()
  })

  it('the server calling the RUC invalid: the invalid line; disabled', async () => {
    svc.lookup.mockResolvedValue({ state: 'invalid', reason: 'check_digit' })
    renderPage()
    typeRuc(RUC)
    expect(await screen.findByText('Ese RUC no es válido. Revisa los números.')).toBeTruthy()
    typeName('Casas Arena')
    expect(isDisabled(createButton())).toBe(true)
  })

  it('a name of 1 character or only spaces keeps it disabled; 2 enables it', async () => {
    renderPage()
    typeRuc(RUC)
    await screen.findByText(/No encontramos ese RUC/)
    typeName('A')
    expect(isDisabled(createButton())).toBe(true)
    typeName('     ')
    expect(isDisabled(createButton())).toBe(true)
    typeName(' Ab ')
    pickPiura()
    // NEG-11: "ab" is too short for a page address; the person writes one.
    fireEvent.change(screen.getByLabelText('Dirección de tu página'), { target: { value: 'casas-ab' } })
    expect(isDisabled(createButton())).toBe(false)
  })

  it('the name box takes at most 80 characters', () => {
    renderPage()
    expect(nameBox().getAttribute('maxlength')).toBe('80')
  })

  it('a result for a RUC no longer in the box is ignored', async () => {
    let resolve!: (v: RucLookup) => void
    svc.lookup.mockReturnValueOnce(new Promise<RucLookup>((r) => { resolve = r }))
    renderPage()
    typeRuc(RUC)
    typeRuc('2099999995')
    await act(async () => resolve(found()))
    expect(screen.queryByText('Encontrado en SUNAT')).toBeNull()
    expect(nameBox().value).toBe('')
  })
})

describe('CreateInmobiliariaPage — CREAR INMOBILIARIA', () => {
  async function fillFound() {
    svc.lookup.mockResolvedValue(found())
    renderPage('/app/listings')
    typeRuc(RUC)
    await waitFor(() => expect(nameBox().value).toBe('Brisa del Valle Inmobiliaria'))
    pickPiura()
  }

  it('sends the RUC, the name and a new key; applied → "Creaste …", "Tú la administras.", LISTO goes back', async () => {
    svc.create.mockResolvedValue({ ok: true, inmId: 'inm1', name: 'Brisa del Valle Inmobiliaria' })
    await fillFound()
    fireEvent.click(createButton())
    await screen.findByRole('heading', { name: 'Creaste Brisa del Valle Inmobiliaria' })
    expect(svc.create).toHaveBeenCalledWith({
      uid: 'me', ruc: RUC, name: 'Brisa del Valle Inmobiliaria', idempotencyKey: 'key-0000000000000001',
      // NEG-11 adds the page address and the districts.
      slug: 'brisa-del-valle-inmobiliaria', districts: ['PE200101'],
    })
    const owns = screen.getByText('Tú la administras.')
    expect(owns.className).toContain('text-ink')
    expect(owns.className).not.toContain('text-ink-secondary')
    expect(screen.queryByLabelText('RUC')).toBeNull()
    const listo = screen.getByRole('button', { name: /^listo$/i })
    expect(listo.className).toContain('w-full')
    expect(listo.className).not.toContain('sm:w-auto')
    fireEvent.click(listo)
    expect(screen.getByText('MIS PROPIEDADES')).toBeTruthy()
  })

  it('LISTO without a known origin goes to Mi perfil', async () => {
    svc.create.mockResolvedValue({ ok: true, inmId: 'inm1', name: 'Casas Arena' })
    renderPage()
    typeRuc(RUC)
    typeName('Casas Arena')
    await screen.findByText(/No encontramos ese RUC/)
    pickPiura()
    fireEvent.click(createButton())
    fireEvent.click(await screen.findByRole('button', { name: /^listo$/i }))
    expect(screen.getByText('MI PERFIL')).toBeTruthy()
  })

  it('while sending: busy, and a second press sends nothing', async () => {
    let resolve!: (v: CreateResult) => void
    svc.create.mockReturnValue(new Promise<CreateResult>((r) => { resolve = r }))
    await fillFound()
    fireEvent.click(createButton())
    expect(createButton().getAttribute('aria-busy')).toBe('true')
    fireEvent.click(createButton())
    expect(svc.create).toHaveBeenCalledTimes(1)
    await act(async () => resolve({ ok: true, inmId: 'inm1', name: 'Brisa del Valle Inmobiliaria' }))
  })

  it('a thrown error: the retry sentence; the retry reuses the same key', async () => {
    svc.create
      .mockResolvedValueOnce(refused({ thrown: true, code: 'error', message: 'No pudimos crear la inmobiliaria. Vuelve a intentarlo.' }))
      .mockResolvedValueOnce({ ok: true, inmId: 'inm1', name: 'Brisa del Valle Inmobiliaria' })
    await fillFound()
    fireEvent.click(createButton())
    expect(await screen.findByText('No pudimos crear la inmobiliaria. Vuelve a intentarlo.')).toBeTruthy()
    fireEvent.click(createButton())
    await screen.findByRole('heading', { name: 'Creaste Brisa del Valle Inmobiliaria' })
    expect(keyOf(0)).toBe(keyOf(1))
  })

  it('NEG-44b (Z52): with identityCheck on, «Creaste …» offers VERIFICAR LA INMOBILIARIA and Ahora no', async () => {
    state.switches.identityCheck = true
    svc.create.mockResolvedValue({ ok: true, inmId: 'inm1', name: 'Brisa del Valle Inmobiliaria' })
    await fillFound()
    fireEvent.click(createButton())
    await screen.findByRole('heading', { name: 'Creaste Brisa del Valle Inmobiliaria' })
    expect(screen.getByText('Tu página ya está en Oqupa. Falta un paso para que diga «Verificada»: confirmar que eres tú.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Listo' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }))
    expect(await screen.findByText('MIS PROPIEDADES')).toBeTruthy()
  })

  it('NEG-44b (Z52): VERIFICAR LA INMOBILIARIA opens the check page', async () => {
    state.switches.identityCheck = true
    svc.create.mockResolvedValue({ ok: true, inmId: 'inm1', name: 'Brisa' })
    await fillFound()
    fireEvent.click(createButton())
    fireEvent.click(await screen.findByRole('button', { name: 'Verificar la inmobiliaria' }))
    expect(await screen.findByText('VERIFICAR PAGE')).toBeTruthy()
  })

  it('after a thrown error, changing the name is a new attempt with a new key', async () => {
    svc.create
      .mockResolvedValueOnce(refused({ thrown: true, code: 'error', message: 'No pudimos crear la inmobiliaria. Vuelve a intentarlo.' }))
      .mockResolvedValueOnce({ ok: true, inmId: 'inm1', name: 'Brisa' })
    await fillFound()
    fireEvent.click(createButton())
    await screen.findByText('No pudimos crear la inmobiliaria. Vuelve a intentarlo.')
    typeName('Brisa')
    fireEvent.click(createButton())
    await screen.findByRole('heading', { name: 'Creaste Brisa' })
    expect(keyOf(0)).not.toBe(keyOf(1))
  })

  it('after a refusal, the next press is a new attempt with a new key', async () => {
    svc.create.mockResolvedValue(refused({ code: 'rate_limited', message: 'Espera un momento.' }))
    await fillFound()
    fireEvent.click(createButton())
    await screen.findByText('Espera un momento.')
    fireEvent.click(createButton())
    await waitFor(() => expect(svc.create).toHaveBeenCalledTimes(2))
    expect(keyOf(0)).not.toBe(keyOf(1))
  })

  it.each([
    ['already_member', 'forbidden', 'Ya eres parte de una inmobiliaria.'],
    ['phone_required', 'forbidden', 'Verifica tu número de celular para crear una inmobiliaria.'],
    ['name', 'invalid', 'Escribe un nombre de 2 a 80 caracteres.'],
    ['ruc_inactive', 'invalid', 'Este RUC no está activo en SUNAT.'],
    [null, 'not_available', 'Esto todavía no está disponible.'],
  ])('refused (%s): the server\'s sentence above the button', async (reason, code, message) => {
    svc.create.mockResolvedValue(refused({ reason, code, message }))
    await fillFound()
    fireEvent.click(createButton())
    const line = await screen.findByRole('alert')
    expect(line.textContent).toContain(message)
  })

  it('ruc_taken: only the page that has it — verified', async () => {
    svc.create.mockResolvedValue(refused({
      reason: 'ruc_taken', message: 'RUC ya registrado.',
      claim: { name: 'Casas Arena', logoKey: 'agency-logos/a/1.webp', verified: true },
    }))
    await fillFound()
    fireEvent.click(createButton())
    const heading = await screen.findByRole('heading', { name: 'Este RUC ya tiene una página en Oqupa' })
    for (const c of ['font-serif', 'font-normal', 'text-[22px]']) expect(heading.className).toContain(c)
    // A neutral label above the heading says it in words — not a red error.
    const label = screen.getByText('RUC ya registrado')
    for (const c of ['font-sans', 'text-sm', 'font-medium', 'uppercase', 'text-ink']) expect(label.className).toContain(c)
    expect(label.className).not.toMatch(/error|red/)
    expect(label.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The card is the whole answer: neutral RUC field, no name, no button.
    expect(rucBox().getAttribute('aria-invalid')).not.toBe('true')
    expect(screen.queryByLabelText('Nombre que verá la gente')).toBeNull()
    expect(screen.queryByRole('button', { name: /crear inmobiliaria/i })).toBeNull()
    expect(heading.parentElement!.className).not.toMatch(/shadow/)
    // The company row sits on the white card, no grey fill.
    expect(screen.getByText('Casas Arena').closest('div.flex')!.className).not.toMatch(/bg-/)
    expect(screen.getByText('Casas Arena')).toBeTruthy()
    expect(screen.getByText('Verificada')).toBeTruthy()
    expect(screen.getByText('Si trabajas ahí, pide a quien la administra que te invite.')).toBeTruthy()
    expect((screen.getByRole('img', { name: 'Casas Arena' }) as HTMLImageElement).src).toBe('https://img/agency-logos/a/1.webp')
    // No Pedir entrar / Soy representante legal in ACC-03.
    expect(screen.queryByRole('button', { name: /pedir entrar/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /representante/i })).toBeNull()
  })

  it('ruc_taken, unverified and no logo: initials and Sin verificar', async () => {
    svc.create.mockResolvedValue(refused({
      reason: 'ruc_taken', message: 'RUC ya registrado.', claim: { name: 'casas arena del norte', logoKey: null, verified: false },
    }))
    await fillFound()
    fireEvent.click(createButton())
    expect(await screen.findByText('Sin verificar')).toBeTruthy()
    expect(screen.getByText('CA')).toBeTruthy()
  })

  it('ruc_taken: editing the RUC clears it', async () => {
    svc.create.mockResolvedValue(refused({
      reason: 'ruc_taken', message: 'RUC ya registrado.', claim: { name: 'Casas Arena', logoKey: null, verified: true },
    }))
    await fillFound()
    fireEvent.click(createButton())
    await screen.findByText('Este RUC ya tiene una página en Oqupa')
    typeRuc('2099999995')
    expect(screen.queryByText('Este RUC ya tiene una página en Oqupa')).toBeNull()
    expect(screen.queryByText('RUC ya registrado')).toBeNull()
    expect(nameBox().value).toBe('Brisa del Valle Inmobiliaria')
    expect(createButton()).toBeTruthy()
  })

  it('ruc_taken stays put while the RUC is unchanged: no button until the RUC changes', async () => {
    svc.create.mockResolvedValue(refused({
      reason: 'ruc_taken', message: 'RUC ya registrado.', claim: { name: 'Casas Arena', logoKey: null, verified: true },
    }))
    await fillFound()
    fireEvent.click(createButton())
    await screen.findByText('Este RUC ya tiene una página en Oqupa')
    expect(screen.queryByRole('button', { name: /crear inmobiliaria/i })).toBeNull()
  })
})
