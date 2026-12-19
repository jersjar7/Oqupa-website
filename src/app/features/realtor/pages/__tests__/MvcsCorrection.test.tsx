// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/**
 * PUB-31 — «CORREGIR EL NÚMERO» (TEAM-04's email) opens /app/realtor-registration.
 * With `soyAsesor` on, an asesor whose number the team could not confirm sees
 * why, writes it again with DISC-23's field and validation, and sends it to
 * correctMvcsNumber. The server answers about the caller's own uid only, so
 * the page never names anyone else's number. Fake numbers only.
 */

const { st, checkMock, sendMock } = vi.hoisted(() => ({
  st: { soy: true as boolean | 'loading', user: null as unknown },
  checkMock: vi.fn(),
  sendMock: vi.fn(),
}))

vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => (n === 'soyAsesor' ? st.soy : false),
  useCapabilitySwitch: () => false,
}))
vi.mock('@/lib/analytics', () => ({
  AnalyticsLogger: { realtorApplicationSubmitted: vi.fn(), realtorApplicationStarted: vi.fn() },
}))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { submitRealtorApplication: vi.fn() } }))
vi.mock('@/stores/authStore', () => {
  const useAuthStore = () => ({ user: st.user, refreshUser: vi.fn() })
  useAuthStore.getState = () => ({ user: st.user })
  return { useAuthStore }
})
vi.mock('../../mvcsCorrection', async (orig) => ({
  ...(await orig<typeof import('../../mvcsCorrection')>()),
  checkCorrection: checkMock,
  sendCorrection: sendMock,
}))

import RealtorRegistrationPage from '../RealtorRegistrationPage'
import { REFUSALS } from '../../mvcsCorrection'

const APPROVED = {
  id: 'uAna', name: 'Ana Lucía Ruiz', email: 'ana@example.com', isPhoneVerified: true,
  isVerifiedRealtor: true, realtorApplicationStatus: 'approved',
  contactInfo: { whatsappPhoneNumber: '+51999000111' },
}

const renderPage = () => render(<MemoryRouter><RealtorRegistrationPage /></MemoryRouter>)
const box = () => screen.getByRole('textbox')

beforeEach(() => {
  checkMock.mockReset()
  sendMock.mockReset()
  st.soy = true
  st.user = APPROVED
})

describe('the MVCS correction form', () => {
  it('«no figura»: says why, with the number he typed', async () => {
    checkMock.mockResolvedValue({ status: 'correctable', state: 'no_figura', number: '00042' })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'No encontramos tu registro' })).toBeDefined()
    expect(screen.getByText(/No encontramos el N\.º\s00042 en el Registro del Agente Inmobiliario\. Revísalo y escríbelo de nuevo\./)).toBeDefined()
    expect(screen.getByText('Mientras tanto, tu perfil no muestra ningún número de registro.')).toBeDefined()
    expect(screen.queryByText('Ya eres un asesor aprobado')).toBeNull()
  })

  // COV-07 — w-mvcs-notfound (C19) order: the field and its help, then
  // «Mientras tanto…», then ENVIAR NÚMERO.
  it('COV-07: «Mientras tanto…» sits between the field\'s help and ENVIAR NÚMERO, as drawn', async () => {
    checkMock.mockResolvedValue({ status: 'correctable', state: 'no_figura', number: '00042' })
    renderPage()
    await screen.findByRole('heading', { name: 'No encontramos tu registro' })
    const help = screen.getByText('Escríbelo tal como figura en tu constancia del Ministerio de Vivienda.')
    const meanwhile = screen.getByText('Mientras tanto, tu perfil no muestra ningún número de registro.')
    const send = screen.getByRole('button', { name: 'Enviar número' })
    expect(help.compareDocumentPosition(meanwhile) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(meanwhile.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('«no vigente»: says it is not current and to write it again once renewed', async () => {
    checkMock.mockResolvedValue({ status: 'correctable', state: 'no_vigente', number: '00042' })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Tu registro no está vigente' })).toBeDefined()
    expect(screen.getByText(/figura como no vigente\. Cuando lo renueves, escríbelo de nuevo y lo confirmamos\./)).toBeDefined()
  })

  it('DISC-23\'s field: keeps only letters, digits and hyphens, upper case; a short number is refused before sending', async () => {
    checkMock.mockResolvedValue({ status: 'correctable', state: 'no_figura', number: '00042' })
    renderPage()
    await screen.findByRole('heading', { name: 'No encontramos tu registro' })
    fireEvent.change(box(), { target: { value: 'pn 0.1' } })
    expect((box() as HTMLInputElement).value).toBe('PN01')
    fireEvent.change(box(), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar número' }))
    expect(await screen.findByText('Escribe tu número de registro: de 3 a 12 letras o números.')).toBeDefined()
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('sends the corrected number and says it goes back to the team', async () => {
    checkMock.mockResolvedValue({ status: 'correctable', state: 'no_figura', number: '00042' })
    sendMock.mockResolvedValue({ ok: true, number: '00142' })
    renderPage()
    await screen.findByRole('heading', { name: 'No encontramos tu registro' })
    fireEvent.change(box(), { target: { value: '00142' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar número' }))
    expect(await screen.findByRole('heading', { name: 'Recibimos tu número' })).toBeDefined()
    expect(sendMock).toHaveBeenCalledWith('00142')
    expect(screen.getByText(/Revisamos el N\.º\s00142/)).toBeDefined()
  })

  it('a refusal is shown in Spanish, never the SDK\'s English', async () => {
    checkMock.mockResolvedValue({ status: 'correctable', state: 'no_figura', number: '00042' })
    sendMock.mockResolvedValue({ ok: false, message: REFUSALS['resource-exhausted'] })
    renderPage()
    await screen.findByRole('heading', { name: 'No encontramos tu registro' })
    fireEvent.change(box(), { target: { value: '00142' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar número' }))
    expect(await screen.findByText('Ya corregiste tu número varias veces hoy. Inténtalo mañana.')).toBeDefined()
  })

  it('no number on record: says «tu número», never a blank', async () => {
    checkMock.mockResolvedValue({ status: 'correctable', state: 'no_figura', number: null })
    renderPage()
    expect(await screen.findByText(/^No encontramos tu número en el Registro del Agente Inmobiliario\./)).toBeDefined()
  })

  it('nothing to correct (pending, confirmed, or someone who never applied): the page is as before', async () => {
    checkMock.mockResolvedValue({ status: 'none' })
    renderPage()
    expect(await screen.findByText('Ya eres un asesor aprobado')).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Enviar número' })).toBeNull()
  })

  it('with `soyAsesor` off the server is never asked', async () => {
    st.soy = false
    renderPage()
    expect(await screen.findByText('Ya eres un asesor aprobado')).toBeDefined()
    expect(checkMock).not.toHaveBeenCalled()
  })
})
