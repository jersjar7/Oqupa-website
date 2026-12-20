// @vitest-environment jsdom
// PRO-16 (F49 w-editagent, F55 w-editagent-error, L94/L99/L100) — Tu perfil y QR for an independent asesor.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const h = vi.hoisted(() => ({
  access: 'on' as 'on' | 'off' | 'loading',
  aboutOn: true,
  getProfile: vi.fn(),
  saveAbout: vi.fn(),
  saveAccount: vi.fn(),
  user: null as unknown,
  setUser: vi.fn(),
}))
vi.mock('../asesorProfileSwitch', () => ({ useAsesorProfileAccess: () => h.access, useAboutOn: () => h.aboutOn }))
vi.mock('../services/asesorProfileService', () => ({ saveAbout: h.saveAbout, saveAccount: h.saveAccount }))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: { getProfile: h.getProfile } }))
vi.mock('@/stores/authStore', () => {
  const store = Object.assign((sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'miguel' }, user: h.user, setUser: h.setUser }), { getState: () => ({ user: h.user }) })
  return { useAuthStore: store }
})
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/app/features/profilePhoto/ProfilePhotoEditor', () => ({ default: () => <div>FOTO</div> }))
vi.mock('@/app/features/profilePhoto/profilePhotoService', () => ({ createProfilePhotoGateway: () => ({}) }))
vi.mock('@/app/features/profilePhoto/profilePhotoSwitch', () => ({ useProfilePhotoSwitch: () => true, ownPhotoRef: () => undefined }))
vi.mock('@/app/features/companyPages/components/QrCode', () => ({ default: ({ text }: { text: string }) => <div data-testid="qr" data-text={text} /> }))
vi.mock('@/app/features/inmobiliaria/lib/officialDistricts', () => ({
  useDistrictNames: (codes: string[]) => ({ names: codes.map((c) => (c === 'PE200105' ? 'Castilla' : c === 'PE200101' ? 'Piura' : c)), region: codes.length ? 'Piura, Piura' : null }),
}))
vi.mock('@/app/features/inmobiliaria/components/NationalDistrictPicker', () => ({
  default: ({ isOpen, onDone, initial }: { isOpen: boolean; onDone: (c: string[]) => void; initial: string[] }) =>
    isOpen ? <button onClick={() => onDone([...initial, 'PE200101'])}>ELEGIR PIURA</button> : null,
}))

import TuPerfilPage from '../pages/TuPerfilPage'

const PROFILE = {
  uid: 'miguel', name: 'Miguel Ángel Castro Ruiz', photoKey: null, slug: 'miguel-castro', districts: ['PE200105'], inmId: null, inmName: null, inmSlug: null,
  listingIds: [], listingCount: 0, mvcsNumber: '05112', about: 'Vendo y alquilo casas en Castilla desde 2021.',
}
const at = () => render(
  <MemoryRouter initialEntries={['/app/perfil']}>
    <Routes>
      <Route path="/app/perfil" element={<TuPerfilPage />} />
      <Route path="/app" element={<div>PANEL</div>} />
    </Routes>
  </MemoryRouter>,
)
const aboutBox = () => screen.getByLabelText(/sobre mí/i) as HTMLTextAreaElement
const guardar = () => screen.getByRole('button', { name: /^guardar$/i })
const type = (el: Element, value: string) => fireEvent.change(el, { target: { value } })

beforeEach(() => {
  vi.clearAllMocks()
  h.access = 'on'
  h.aboutOn = true
  h.user = { id: 'miguel', name: 'Miguel Ángel Castro Ruiz', isPhoneVerified: true, contactInfo: { whatsappPhoneNumber: '987654377', countryCode: '+51' } }
  h.getProfile.mockResolvedValue({ ...PROFILE })
  h.saveAbout.mockResolvedValue({ kind: 'saved', about: 'x' })
  h.saveAccount.mockResolvedValue({ name: undefined })
})
afterEach(cleanup)

describe('who gets the page', () => {
  it('switch off or not an independent asesor: back to the panel', async () => {
    h.access = 'off'
    at()
    expect(await screen.findByText('PANEL')).toBeTruthy()
  })
})

describe('as drawn (F49)', () => {
  it('four name fields, Sobre mí with its counter, districts, MVCS, the preview and his QR', async () => {
    at()
    expect(await screen.findByLabelText('Primer nombre')).toHaveProperty('value', 'Miguel')
    expect(screen.getByLabelText(/otros nombres/i)).toHaveProperty('value', 'Ángel')
    expect(screen.getByLabelText('Apellido paterno')).toHaveProperty('value', 'Castro')
    expect(screen.getByLabelText('Apellido materno')).toHaveProperty('value', 'Ruiz')
    expect(aboutBox().value).toBe(PROFILE.about)
    expect(screen.getByTestId('about-count').textContent).toBe('45 / 300')
    expect(screen.getByText('Se ve en tu perfil')).toBeTruthy()
    expect(screen.getByText('Desde aquí te llegan las Oportunidades.')).toBeTruthy()
    expect(screen.getByTestId('mvcs-box').textContent).toContain('05112')
    expect(screen.getByText('Registro MVCS N.º 05112')).toBeTruthy()
    expect(screen.getByTestId('seen-as').textContent).toBe('Los compradores te ven como Miguel Ángel Castro Ruiz. Si cambias tu nombre, revisamos de nuevo tu registro MVCS.')
    expect(screen.getByTestId('seen-about').textContent).toBe(PROFILE.about)
    expect(screen.getByTestId('qr').getAttribute('data-text')).toMatch(/\/a\/miguel-castro$/)
    expect(screen.getByText(/Tu perfil no lo muestra\./).textContent).toContain('+51 9** *** 377')
    expect(screen.getByRole('link', { name: /ver mi perfil/i }).getAttribute('href')).toBe('/a/miguel-castro')
  })
  it('no «Sobre mí» field while its server switch is off', async () => {
    h.aboutOn = false
    at()
    await screen.findByLabelText('Primer nombre')
    expect(screen.queryByLabelText(/sobre mí/i)).toBeNull()
  })
  it('the counter follows typing and typing stops at 300 letters', async () => {
    at()
    await screen.findByLabelText('Primer nombre')
    type(aboutBox(), 'Hola')
    expect(screen.getByTestId('about-count').textContent).toBe('4 / 300')
    type(aboutBox(), 'a'.repeat(350))
    expect(screen.getByTestId('about-count').textContent).toBe('300 / 300')
  })
  it('a name with no maternal surname: the box is ticked and the field off', async () => {
    h.user = { id: 'miguel', name: 'Miguel Castro' }
    h.getProfile.mockResolvedValue({ ...PROFILE, name: 'Miguel Castro' })
    at()
    await screen.findByLabelText('Primer nombre')
    expect(screen.getByRole('checkbox', { name: 'No tengo apellido materno' }).getAttribute('aria-checked')).toBe('true')
    expect((screen.getByLabelText('Apellido materno') as HTMLInputElement).disabled).toBe(true)
  })
})

describe('GUARDAR', () => {
  it('nothing changed: nothing is sent, and it still says it is saved', async () => {
    at()
    await screen.findByLabelText('Primer nombre')
    fireEvent.click(guardar())
    await screen.findByText('Guardamos tu perfil')
    expect(h.saveAbout).not.toHaveBeenCalled()
    expect(h.saveAccount).not.toHaveBeenCalled()
  })
  it('a new text goes through the server first (trimmed), then the preview shows what the server kept', async () => {
    h.saveAbout.mockResolvedValue({ kind: 'saved', about: 'Te acompaño hasta la firma.' })
    at()
    await screen.findByLabelText('Primer nombre')
    type(aboutBox(), '  Te acompaño hasta la firma.  ')
    fireEvent.click(guardar())
    await screen.findByText('Guardamos tu perfil')
    expect(h.saveAbout).toHaveBeenCalledWith('Te acompaño hasta la firma.')
    expect(h.saveAccount).not.toHaveBeenCalled()
    expect(screen.getByTestId('seen-about').textContent).toBe('Te acompaño hasta la firma.')
  })
  it('emptied: sends an empty text and the preview has no text', async () => {
    h.saveAbout.mockResolvedValue({ kind: 'saved', about: null })
    at()
    await screen.findByLabelText('Primer nombre')
    type(aboutBox(), '')
    fireEvent.click(guardar())
    await screen.findByText('Guardamos tu perfil')
    expect(h.saveAbout).toHaveBeenCalledWith('')
    expect(screen.queryByTestId('seen-about')).toBeNull()
  })
  it('a new name and new districts go to his account, only what changed, after the text', async () => {
    h.saveAccount.mockResolvedValue({ name: 'Miguel Ángel Castro Paz' })
    at()
    await screen.findByLabelText('Primer nombre')
    type(screen.getByLabelText('Apellido materno'), 'Paz')
    fireEvent.click(screen.getByRole('button', { name: /distritos donde trabajas/i }))
    fireEvent.click(await screen.findByText('ELEGIR PIURA'))
    fireEvent.click(guardar())
    await screen.findByText('Guardamos tu perfil')
    expect(h.saveAbout).not.toHaveBeenCalled()
    expect(h.saveAccount).toHaveBeenCalledWith('miguel', { name: 'Miguel Ángel Castro Paz', zones: ['PE200105', 'PE200101'] })
    expect(screen.getByTestId('seen-card').textContent).toContain('Miguel Ángel Castro Paz')
  })
  it('a missing surname is asked for and nothing is sent', async () => {
    at()
    await screen.findByLabelText('Primer nombre')
    type(screen.getByLabelText('Apellido paterno'), '')
    type(aboutBox(), 'Otro texto')
    fireEvent.click(guardar())
    expect(await screen.findByText('Escribe tu apellido paterno.')).toBeTruthy()
    expect(h.saveAbout).not.toHaveBeenCalled()
    expect(h.saveAccount).not.toHaveBeenCalled()
  })
})

describe('the refused «Sobre mí» (F55, L100)', () => {
  async function refuse() {
    h.saveAbout.mockResolvedValue({ kind: 'refused', reason: 'contact' })
    at()
    await screen.findByLabelText('Primer nombre')
    type(aboutBox(), 'Vendo casas en Castilla. Escríbeme al 987 654 321.')
    type(screen.getByLabelText('Apellido materno'), 'Paz')
    fireEvent.click(guardar())
    await screen.findByText('Sin teléfonos, correos, enlaces ni @. Los compradores te escriben desde tu perfil.')
  }
  it('his text stays, the box is red with the drawn line, the counter keeps counting', async () => {
    await refuse()
    expect(aboutBox().value).toBe('Vendo casas en Castilla. Escríbeme al 987 654 321.')
    expect(aboutBox().getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByTestId('about-count').textContent).toBe('50 / 300')
  })
  it('nothing else is saved — not even the name — and no «Guardamos» is said', async () => {
    await refuse()
    expect(h.saveAccount).not.toHaveBeenCalled()
    expect(screen.queryByText('Guardamos tu perfil')).toBeNull()
  })
  it('«Así te verán» keeps what was saved before', async () => {
    await refuse()
    expect(screen.getByTestId('seen-about').textContent).toBe(PROFILE.about)
    expect(screen.getByTestId('seen-card').textContent).not.toContain('Paz')
  })
  it('GUARDAR stays on; the line goes when he changes the text, and a good text then saves', async () => {
    await refuse()
    type(aboutBox(), 'Vendo casas en Castilla.')
    expect(screen.queryByText(/Sin teléfonos, correos/)).toBeNull()
    expect(aboutBox().getAttribute('aria-invalid')).toBeNull()
    h.saveAbout.mockResolvedValue({ kind: 'saved', about: 'Vendo casas en Castilla.' })
    h.saveAccount.mockResolvedValue({ name: 'Miguel Ángel Castro Paz' })
    fireEvent.click(guardar())
    await screen.findByText('Guardamos tu perfil')
    expect(h.saveAccount).toHaveBeenCalledWith('miguel', { name: 'Miguel Ángel Castro Paz' })
  })
})

describe('a failure that is not about the text', () => {
  it('the connection line, he stays, nothing else is saved', async () => {
    h.saveAbout.mockResolvedValue({ kind: 'failed' })
    at()
    await screen.findByLabelText('Primer nombre')
    type(aboutBox(), 'Otro texto')
    fireEvent.click(guardar())
    expect(await screen.findByText('No pudimos guardar tu perfil. Revisa tu conexión.')).toBeTruthy()
    expect(h.saveAccount).not.toHaveBeenCalled()
    expect(screen.queryByText(/Sin teléfonos/)).toBeNull()
  })
  it('the text saved but the account write failed: the toast of failure, and a second GUARDAR does not send the text again', async () => {
    h.saveAbout.mockResolvedValue({ kind: 'saved', about: 'Otro texto' })
    h.saveAccount.mockResolvedValueOnce(false)
    at()
    await screen.findByLabelText('Primer nombre')
    type(aboutBox(), 'Otro texto')
    type(screen.getByLabelText('Apellido materno'), 'Paz')
    fireEvent.click(guardar())
    expect(await screen.findByText('No pudimos guardar tu perfil. Revisa tu conexión.')).toBeTruthy()
    h.saveAccount.mockResolvedValue({ name: 'Miguel Ángel Castro Paz' })
    fireEvent.click(guardar())
    await screen.findByText('Guardamos tu perfil')
    await waitFor(() => expect(h.saveAbout).toHaveBeenCalledTimes(1))
  })
})

describe('hostile review r1', () => {
  it('two quick taps on GUARDAR are one save', async () => {
    let release: (v: unknown) => void = () => {}
    h.saveAbout.mockReturnValue(new Promise((r) => { release = r }))
    at()
    await screen.findByLabelText('Primer nombre')
    type(aboutBox(), 'Otro texto')
    const button = guardar()
    fireEvent.click(button)
    fireEvent.click(button)
    release({ kind: 'saved', about: 'Otro texto' })
    await screen.findByText('Guardamos tu perfil')
    expect(h.saveAbout).toHaveBeenCalledTimes(1)
  })
  it('no districts: asked for one, and nothing at all is saved', async () => {
    h.getProfile.mockResolvedValue({ ...PROFILE, districts: [] })
    at()
    await screen.findByLabelText('Primer nombre')
    type(aboutBox(), 'Otro texto')
    fireEvent.click(guardar())
    expect(await screen.findByText('Elige al menos un distrito.')).toBeTruthy()
    expect(h.saveAbout).not.toHaveBeenCalled()
    expect(h.saveAccount).not.toHaveBeenCalled()
  })
  it('a text the server calls too long never gets the phone-and-links line', async () => {
    h.saveAbout.mockResolvedValue({ kind: 'refused', reason: 'too_long' })
    at()
    await screen.findByLabelText('Primer nombre')
    type(aboutBox(), 'Otro texto')
    fireEvent.click(guardar())
    expect(await screen.findByText('No pudimos guardar tu perfil. Revisa tu conexión.')).toBeTruthy()
    expect(screen.queryByText(/Sin teléfonos/)).toBeNull()
  })
  it('the preview shows no text while «Sobre mí» is switched off', async () => {
    h.aboutOn = false
    at()
    await screen.findByLabelText('Primer nombre')
    expect(screen.queryByTestId('seen-about')).toBeNull()
  })
  it('a foreign number is never shown as +51', async () => {
    h.user = { id: 'miguel', name: 'Miguel Castro', isPhoneVerified: true, contactInfo: { whatsappPhoneNumber: '6505550142', countryCode: 'unitedStates' } }
    at()
    await screen.findByLabelText('Primer nombre')
    expect(screen.queryByText(/Tu perfil no lo muestra/)).toBeNull()
  })
})
