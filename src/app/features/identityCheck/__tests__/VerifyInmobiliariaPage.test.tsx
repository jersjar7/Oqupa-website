// @vitest-environment jsdom
// NEG-44 — «Verificar la inmobiliaria» on a computer (concept F78–F84, Web PDF pp. 392–398): the intro, the consent
// (box unticked, button off until ticked and the DNI has 8 digits), the QR hand-off, and each answer as drawn.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, act, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  sw: true as boolean | 'loading',
  ctx: { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' } as unknown,
  team: vi.fn(),
  start: vi.fn(),
  read: vi.fn(),
  review: vi.fn(),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => h.sw, useCapabilitySwitch: () => h.sw === true }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: h.ctx, settled: true, ready: true }) }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => { const s = { user: { name: 'Carla Zapata Ruiz' } }; return sel ? sel(s) : s } }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ readTeam: (...a: unknown[]) => h.team(...a) }))
vi.mock('../identityCheckService', async (orig) => ({
  ...(await orig<typeof import('../identityCheckService')>()),
  startInmobiliariaCheck: (...a: unknown[]) => h.start(...a),
  readCheck: (...a: unknown[]) => h.read(...a),
  askForReview: (...a: unknown[]) => h.review(...a),
}))
vi.mock('@/app/features/companyPages/components/QrCode', () => ({ default: ({ text, label }: { text: string; label: string }) => <div role="img" aria-label={label} data-qr-text={text} /> }))

import VerifyInmobiliariaPage, { POLL_MS, GIVE_UP_MS } from '../VerifyInmobiliariaPage'

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p> }
const renderIt = () => render(
  <MemoryRouter initialEntries={['/negocio/verificar']}>
    <Routes>
      <Route path="/negocio/verificar" element={<VerifyInmobiliariaPage />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)
const waitingCheck = { ok: true, state: 'session_open', final: false, outcome: null, reviewRequested: false, canRequestReview: false }
const text = () => document.body.textContent ?? ''

async function toConsent() {
  renderIt()
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar' }))
  await screen.findByText('Tu rostro es un dato sensible')
}
async function acceptAndGo() {
  fireEvent.change(screen.getByLabelText('DNI'), { target: { value: '12345678' } })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', { name: 'Aceptar y continuar' }))
}

beforeEach(() => {
  cleanup()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  h.sw = true
  h.ctx = { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
  h.team = vi.fn(async () => ({ ok: true, team: { name: 'Sol del Norte', me: { uid: 'u1', titular: true } } }))
  h.start = vi.fn(async () => ({ ok: true, checkId: 'chk1', url: 'https://verify.didit.me/s/abc' }))
  h.read = vi.fn(async () => waitingCheck)
  h.review = vi.fn(async () => ({ ok: true }))
})
afterEach(() => { vi.useRealTimers() })

describe('who sees it', () => {
  it('is Página no encontrada while the switch is off', async () => {
    h.sw = false
    renderIt()
    expect(await screen.findByText(/no encontrada/i)).toBeTruthy()
  })
  it('sends someone who is not the titular back to the Resumen', async () => {
    h.team = vi.fn(async () => ({ ok: true, team: { name: 'Sol del Norte', me: { uid: 'u2', titular: false } } }))
    renderIt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
  })
  it('sends a person with no inmobiliaria back to the Resumen', async () => {
    h.ctx = { kind: 'person' }
    renderIt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
  })
})

describe('F78 — Confirma que eres tú', () => {
  it('shows the three steps and the privacy line under the inmobiliaria\'s name', async () => {
    renderIt()
    expect(await screen.findByRole('heading', { name: 'Confirma que eres tú' })).toBeTruthy()
    expect(text()).toContain('Verificar Sol del Norte')
    for (const s of ['1. Foto del frente de tu DNI', '2. Una selfie en vivo', '3. Revisamos el RUC']) expect(text()).toContain(s)
    expect(text()).toContain('Borramos tus fotos cuando termina la verificación')
  })
  it('Ahora no and the X leave without starting anything', async () => {
    renderIt()
    fireEvent.click(await screen.findByRole('link', { name: 'Ahora no' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
    expect(h.start).not.toHaveBeenCalled()
  })
  it('never says the face is matched against the national registry (V-16)', async () => {
    await toConsent()
    expect(text()).not.toMatch(/reniec/i)
  })
})

describe('F79 — Permiso para tu rostro', () => {
  it('starts with her name filled, the DNI empty, the box unticked and the button off', async () => {
    await toConsent()
    expect((screen.getByLabelText('Nombre completo') as HTMLInputElement).value).toBe('Carla Zapata Ruiz')
    expect((screen.getByLabelText('DNI') as HTMLInputElement).value).toBe('')
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('false')
    expect(screen.getByRole('button', { name: 'Aceptar y continuar' }).getAttribute('aria-disabled')).toBe('true')
  })
  it('stays off until the box is ticked AND the DNI has 8 digits', async () => {
    await toConsent()
    const go = () => ({ disabled: screen.getByRole('button', { name: 'Aceptar y continuar' }).getAttribute('aria-disabled') === 'true' })
    fireEvent.click(screen.getByRole('checkbox'))
    expect(go().disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('DNI'), { target: { value: '1234567' } })
    expect(go().disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('DNI'), { target: { value: '12345678' } })
    expect(go().disabled).toBe(false)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(go().disabled).toBe(true)
  })
  it('keeps only digits in the DNI', async () => {
    await toConsent()
    fireEvent.change(screen.getByLabelText('DNI'), { target: { value: '12a3 45-678' } })
    expect((screen.getByLabelText('DNI') as HTMLInputElement).value).toBe('12345678')
  })
  it('links the privacy policy and says how to withdraw (no Ajustes promise)', async () => {
    await toConsent()
    expect(screen.getByRole('link', { name: 'Política de privacidad' }).getAttribute('href')).toBe('/privacy')
    expect(text()).toContain('admin@oqupa.com')
    expect(text()).not.toContain('Ajustes')
  })
  it('sends the typed name and DNI for her inmobiliaria and nothing else', async () => {
    await toConsent()
    await acceptAndGo()
    await waitFor(() => expect(h.start).toHaveBeenCalledWith({ inmId: 'inmAaaaa11', fullName: 'Carla Zapata Ruiz', dni: '12345678', agreed: true }))
  })
  it('says the server\'s refusal in place and stays on the consent', async () => {
    h.start = vi.fn(async () => ({ ok: false, message: 'Ya hiciste varios intentos. Escríbenos a admin@oqupa.com.', already: false }))
    await toConsent()
    await acceptAndGo()
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(text()).toContain('Ya hiciste varios intentos')
    expect(screen.getByText('Tu rostro es un dato sensible')).toBeTruthy()
  })
  it('already confirmed goes straight to Confirmamos que eres tú', async () => {
    h.start = vi.fn(async () => ({ ok: false, message: 'Tu identidad ya está confirmada.', already: true }))
    await toConsent()
    await acceptAndGo()
    expect(await screen.findByRole('heading', { name: 'Confirmamos que eres tú' })).toBeTruthy()
  })
})

describe('F80 — Sigue en tu celular', () => {
  it('shows the QR of Didit\'s link, waits, and offers this computer\'s camera', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    await toConsent()
    await acceptAndGo()
    expect(await screen.findByRole('heading', { name: 'Sigue en tu celular' })).toBeTruthy()
    expect(screen.getByRole('img', { name: /Código QR/ }).getAttribute('data-qr-text')).toBe('https://verify.didit.me/s/abc')
    expect(text()).toContain('Esperando a tu celular…')
    expect(text()).toContain('Vence en 10 minutos')
    fireEvent.click(screen.getByRole('button', { name: 'Mejor uso la cámara de esta computadora' }))
    expect(open).toHaveBeenCalledWith('https://verify.didit.me/s/abc', '_blank', 'noopener,noreferrer')
    open.mockRestore()
  })
  it('follows by itself when the answer arrives', async () => {
    await toConsent()
    await acceptAndGo()
    await screen.findByRole('heading', { name: 'Sigue en tu celular' })
    h.read = vi.fn(async () => ({ ok: true, state: 'approved', final: true, outcome: 'approved', reviewRequested: false, canRequestReview: false }))
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS + 50) })
    expect(await screen.findByRole('heading', { name: 'Confirmamos que eres tú' })).toBeTruthy()
    expect(text()).toContain('Revisamos el RUC en 1 día hábil y te avisamos cuando Sol del Norte esté verificada. Ya borramos tus fotos.')
  })
  it('stops asking after the ten minutes the QR says it lasts, and offers to try again', async () => {
    await toConsent()
    await acceptAndGo()
    await screen.findByRole('heading', { name: 'Sigue en tu celular' })
    await act(async () => { await vi.advanceTimersByTimeAsync(GIVE_UP_MS + 30_000) })
    expect(await screen.findByRole('heading', { name: 'No pudimos confirmar que eres tú' })).toBeTruthy()
  })
  it('stops asking once she leaves the page', async () => {
    await toConsent()
    await acceptAndGo()
    await screen.findByRole('heading', { name: 'Sigue en tu celular' })
    cleanup()
    h.read.mockClear()
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS * 3) })
    expect(h.read).not.toHaveBeenCalled()
  })
})

describe('the answers', () => {
  async function reach(answer: Record<string, unknown>) {
    await toConsent()
    await acceptAndGo()
    await screen.findByRole('heading', { name: 'Sigue en tu celular' })
    h.read = vi.fn(async () => ({ ...waitingCheck, ...answer }))
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS + 50) })
  }
  it('F82 — not confirmed: try again or ask for a person', async () => {
    await reach({ state: 'declined', canRequestReview: true })
    expect(await screen.findByRole('heading', { name: 'No pudimos confirmar que eres tú' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Pedir revisión de una persona' }))
    await waitFor(() => expect(h.review).toHaveBeenCalledWith('chk1'))
    // F83 — a person reviews it
    expect(await screen.findByRole('heading', { name: 'Una persona lo revisa' })).toBeTruthy()
    expect(text()).toContain('Te avisamos en 1 día hábil. Mientras tanto, todo lo demás sigue igual.')
  })
  it('F82 — Intentar de nuevo goes back to a fresh, unticked consent', async () => {
    await reach({ state: 'declined', canRequestReview: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Intentar de nuevo' }))
    expect(await screen.findByText('Tu rostro es un dato sensible')).toBeTruthy()
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('false')
  })
  it('F82 without the review button once the window is over', async () => {
    await reach({ state: 'declined', final: true, outcome: 'declined' })
    expect(await screen.findByRole('heading', { name: 'No pudimos confirmar que eres tú' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Pedir revisión de una persona' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeTruthy()
  })
  it('a review already asked is F83, not a second ask', async () => {
    await reach({ state: 'declined', reviewRequested: true })
    expect(await screen.findByRole('heading', { name: 'Una persona lo revisa' })).toBeTruthy()
  })
  it('F81/F83 — Listo goes to the Resumen', async () => {
    await reach({ state: 'approved', final: true, outcome: 'approved' })
    fireEvent.click(await screen.findByRole('link', { name: 'Listo' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
  })
  it('«Intentar de nuevo» goes back to the consent step and starts a fresh check', async () => {
    await reach({ state: 'declined', canRequestReview: true })
    expect(h.start).toHaveBeenCalledTimes(1)
    fireEvent.click(await screen.findByRole('button', { name: 'Intentar de nuevo' }))
    await screen.findByText('Tu rostro es un dato sensible')
    // The tick starts unticked again: a new check needs a new permission.
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('false')
    h.start = vi.fn(async () => ({ ok: true, checkId: 'chk2', url: 'https://verify.didit.me/s/new' }))
    h.read = vi.fn(async () => waitingCheck)
    fireEvent.change(screen.getByLabelText('DNI'), { target: { value: '12345678' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar y continuar' }))
    await screen.findByText('Sigue en tu celular')
    expect(h.start).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('img', { name: /código qr/i }).getAttribute('data-qr-text')).toBe('https://verify.didit.me/s/new')
  })
  it('no more «sigue abierta» workaround: a refusal shows only the server sentence', async () => {
    await reach({ state: 'declined', canRequestReview: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Intentar de nuevo' }))
    await screen.findByText('Tu rostro es un dato sensible')
    h.start = vi.fn(async () => ({ ok: false, message: 'No podemos confirmar esto con tu cuenta.', already: false }))
    await acceptAndGo()
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(text()).toContain('No podemos confirmar esto con tu cuenta.')
    expect(text()).not.toContain('sigue abierta')
  })
  it('says a refused review in place', async () => {
    h.review = vi.fn(async () => ({ ok: false, message: 'Ya no puedes pedir una revisión de esta verificación.', already: false }))
    await reach({ state: 'declined', canRequestReview: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir revisión de una persona' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(text()).toContain('Ya no puedes pedir una revisión')
  })
})
