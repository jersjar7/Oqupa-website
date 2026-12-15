// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/**
 * DISC-23 — "Soy asesor", step 1, on /app/realtor-registration with the
 * `soyAsesor` switch on: the concept's four answers reach the application
 * the team reviews; with an inmobiliaria and joining on, the same tap asks
 * it to let him in. Switch off is pinned by RealtorRegistrationPage.test.tsx.
 */

const { st, submitMock, refreshUserMock, requestMock, submittedMock } = vi.hoisted(() => ({
  st: { soy: true as boolean | 'loading', join: false, user: null as unknown },
  submitMock: vi.fn(),
  refreshUserMock: vi.fn(),
  requestMock: vi.fn(),
  submittedMock: vi.fn(),
}))

vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => (n === 'soyAsesor' ? st.soy : false),
  useCapabilitySwitch: (n: string) =>
    ['commandGateway', 'inmobiliarias', 'membershipJoin'].includes(n) ? st.join : false,
}))
vi.mock('@/lib/analytics', () => ({
  AnalyticsLogger: { realtorApplicationSubmitted: submittedMock, realtorApplicationStarted: vi.fn() },
}))
vi.mock('@/services/firestoreService', () => ({
  firestoreService: { submitRealtorApplication: submitMock },
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({
  newIdempotencyKey: () => 'key-1',
  requestToJoin: requestMock,
}))
vi.mock('@/stores/authStore', () => {
  const useAuthStore = () => ({ user: st.user, refreshUser: refreshUserMock })
  useAuthStore.getState = () => ({ user: st.user })
  return { useAuthStore }
})
// jsdom has no <dialog>.showModal: the picker's shell is not under test.
vi.mock('@/app/components/ui/Modal', () => ({
  default: ({ isOpen, children, title }: { isOpen: boolean; children: React.ReactNode; title?: string }) =>
    isOpen ? <div role="dialog" aria-label={title}>{children}</div> : null,
}))

import RealtorRegistrationPage from '../RealtorRegistrationPage'

const USER = {
  id: 'u1',
  name: 'Lucía Paz',
  email: 'lucia@example.com',
  isPhoneVerified: true,
  isVerifiedRealtor: false,
  realtorApplicationStatus: null,
  contactInfo: { whatsappPhoneNumber: '+51999888777' },
}
const RUC = '20100047218'

function renderPage() {
  return render(
    <MemoryRouter>
      <RealtorRegistrationPage />
    </MemoryRouter>,
  )
}

function chooseDistricts(...names: string[]) {
  fireEvent.click(screen.getByRole('button', { name: /En qué distritos trabajas/i }))
  const dialog = screen.getByRole('dialog', { name: 'Tus distritos' })
  for (const n of names) fireEvent.click(within(dialog).getByRole('checkbox', { name: n }))
  fireEvent.click(within(dialog).getByRole('button', { name: /Listo/ }))
}

function fill({ works = 'No, soy independiente', mvcs = '05190' } = {}) {
  chooseDistricts('Piura', 'Castilla')
  fireEvent.click(screen.getByRole('radio', { name: '1 a 5' }))
  fireEvent.change(screen.getByLabelText(/N\.º de registro del Agente Inmobiliario/i), { target: { value: mvcs } })
  fireEvent.click(screen.getByRole('radio', { name: works }))
}

const send = () => fireEvent.click(screen.getByRole('button', { name: /Enviar solicitud/i }))

beforeEach(() => {
  st.soy = true
  st.join = false
  st.user = USER
  submitMock.mockReset().mockResolvedValue(undefined)
  refreshUserMock.mockReset().mockResolvedValue(undefined)
  requestMock.mockReset()
  submittedMock.mockReset()
})

describe('Soy asesor, step 1', () => {
  it('shows the concept screen, with nothing chosen yet', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Cuéntanos de tu trabajo' })).toBeTruthy()
    expect(screen.getByText('Tu perfil de asesor en el mapa de Piura.')).toBeTruthy()
    expect(screen.queryByText(/Regístrate como agente/)).toBeNull()
    for (const r of screen.getAllByRole('radio')) expect(r.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText('Lo confirmamos en el registro del Ministerio de Vivienda y se muestra en tu perfil.')).toBeTruthy()
  })

  it('waits for the switch instead of flashing the old form', () => {
    st.soy = 'loading'
    renderPage()
    expect(screen.queryByText(/Regístrate como agente/)).toBeNull()
    expect(screen.queryByText('Cuéntanos de tu trabajo')).toBeNull()
  })

  it('sends nothing until every answer is there, and says what is missing', async () => {
    renderPage()
    send()
    await waitFor(() => expect(screen.getByText('Elige al menos un distrito.')).toBeTruthy())
    expect(screen.getByText('Elige cuántos años llevas como asesor.')).toBeTruthy()
    expect(screen.getByText(/Escribe tu número de registro/)).toBeTruthy()
    expect(screen.getByText('Dinos si trabajas con una inmobiliaria.')).toBeTruthy()
    expect(submitMock).not.toHaveBeenCalled()
  })

  it('independent: the application carries the districts, the range and the number', async () => {
    renderPage()
    fill({ mvcs: 'pn 0123' })
    send()
    await waitFor(() => expect(submitMock).toHaveBeenCalledTimes(1))
    expect(submitMock).toHaveBeenCalledWith('u1', {
      fullName: 'Lucía Paz',
      phone: '+51999888777',
      email: 'lucia@example.com',
      businessName: '',
      motivation: '',
      serviceZones: ['Castilla', 'Piura'],
      yearsExperience: 3,
      experienceRange: '1to5',
      mvcsNumber: 'PN0123',
      worksWith: 'independent',
    })
    expect(requestMock).not.toHaveBeenCalled()
    expect(submittedMock).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByText('Recibimos tu solicitud')).toBeTruthy())
  })

  it('the picker changes nothing until LISTO, and LISTO is off with nothing chosen', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /En qué distritos trabajas/i }))
    const dialog = screen.getByRole('dialog', { name: 'Tus distritos' })
    const listo = within(dialog).getByRole('button', { name: /Listo/ })
    expect(listo.getAttribute('aria-disabled')).toBe('true')
    expect(within(dialog).getByText('Elige al menos un distrito.')).toBeTruthy()
    fireEvent.click(listo)
    expect(screen.getByRole('dialog', { name: 'Tus distritos' })).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Paita' }))
    expect(within(dialog).getByRole('button', { name: 'Listo · 1 distrito' })).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText('Busca un distrito'), { target: { value: 'sull' } })
    expect(within(dialog).getByRole('checkbox', { name: 'Sullana' })).toBeTruthy()
    expect(within(dialog).queryByRole('checkbox', { name: 'Paita' })).toBeNull()
    expect(screen.getByRole('button', { name: /En qué distritos trabajas/i }).textContent).toContain('Elige tus distritos')
  })

  it('with an inmobiliaria and joining off: the RUC is recorded, no request is sent', async () => {
    renderPage()
    fill({ works: 'Sí, con una inmobiliaria' })
    expect(screen.getByText(/pide a quien la administra que te invite/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('RUC de la inmobiliaria'), { target: { value: RUC } })
    send()
    await waitFor(() => expect(submitMock).toHaveBeenCalledTimes(1))
    expect(submitMock.mock.calls[0]?.[1]).toMatchObject({ worksWith: 'inmobiliaria', inmRuc: RUC })
    expect(requestMock).not.toHaveBeenCalled()
  })

  it('with an inmobiliaria and joining on: asks to join first, then applies', async () => {
    st.join = true
    requestMock.mockResolvedValue({ ok: true, inmName: 'Sol del Norte', expiresAt: null })
    renderPage()
    fill({ works: 'Sí, con una inmobiliaria' })
    expect(screen.getByText(/La inmobiliaria lo confirma con un clic/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('RUC de la inmobiliaria'), { target: { value: RUC } })
    send()
    await waitFor(() => expect(screen.getByText('Falta que Sol del Norte confirme que trabajas ahí.')).toBeTruthy())
    expect(requestMock).toHaveBeenCalledWith('u1', RUC, 'key-1')
    expect(submitMock).toHaveBeenCalledTimes(1)
  })

  it('a refused join request stops there: its Spanish message, no application', async () => {
    st.join = true
    requestMock.mockResolvedValue({ ok: false, thrown: false, code: 'not_found', reason: 'no_inmobiliaria', message: 'Ese RUC no tiene una inmobiliaria en Oqupa.', extra: {} })
    renderPage()
    fill({ works: 'Sí, con una inmobiliaria' })
    fireEvent.change(screen.getByLabelText('RUC de la inmobiliaria'), { target: { value: RUC } })
    send()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Ese RUC no tiene una inmobiliaria en Oqupa.'))
    expect(submitMock).not.toHaveBeenCalled()
  })

  it('a RUC that fails its check digit is caught before anything is sent', async () => {
    st.join = true
    renderPage()
    fill({ works: 'Sí, con una inmobiliaria' })
    fireEvent.change(screen.getByLabelText('RUC de la inmobiliaria'), { target: { value: '20100047219' } })
    send()
    await waitFor(() => expect(screen.getByText('Escribe el RUC de la inmobiliaria: 11 números.')).toBeTruthy())
    expect(requestMock).not.toHaveBeenCalled()
    expect(submitMock).not.toHaveBeenCalled()
  })

  it('a failed write: a Spanish line, nothing counted', async () => {
    submitMock.mockRejectedValue(new Error('permission-denied'))
    renderPage()
    fill()
    send()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('No pudimos enviar tu solicitud'))
    expect(submittedMock).not.toHaveBeenCalled()
  })

  it('another tab applied meanwhile: no second application', async () => {
    renderPage()
    fill()
    st.user = { ...USER, realtorApplicationStatus: 'pending' }
    send()
    await waitFor(() => expect(screen.getByText('Solicitud en revisión')).toBeTruthy())
    expect(submitMock).not.toHaveBeenCalled()
  })
})
