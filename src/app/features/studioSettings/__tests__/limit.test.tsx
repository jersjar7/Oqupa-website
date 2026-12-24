// @vitest-environment jsdom
// STU-S1 — the monthly outside-AI limit screens: the chooser, the card in Conexiones de IA, and the page that holds it.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const h = vi.hoisted(() => ({
  read: vi.fn(),
  set: vi.fn(),
  sw: { aiConnections: true as boolean | 'loading', estudioSettings: true as boolean | 'loading' },
  auth: { firebaseUser: { uid: 'me' } as unknown, isInitialized: true },
  ctx: { kind: 'person' } as unknown,
}))
vi.mock('@/app/features/aiConnections/aiConnectionsService', () => ({ listConnections: async () => ({ ok: true, value: [] }) }))
vi.mock('@/app/features/aiConnections/AiTabs', () => ({ default: () => null })) // IA-24's tabs read Firebase; this page test only needs the limit card
vi.mock('../studioSettingsService', async (orig) => ({
  ...(await orig<typeof import('../studioSettingsService')>()),
  readStudioSettings: h.read,
  setAiLimit: h.set,
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: 'aiConnections' | 'estudioSettings') => h.sw[name],
  useCapabilitySwitch: (name: 'aiConnections' | 'estudioSettings') => h.sw[name] === true,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth) }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: h.ctx, settled: true, ready: true }) }))
vi.mock('@/pages/NotFoundPage', () => ({ default: () => <div>PÁGINA NO ENCONTRADA</div> }))
vi.mock('@/app/components/shell/phonePro', () => ({ usePhonePro: () => false, PhoneProHeader: () => null }))
vi.mock('@/app/features/profilePhoto/profilePhotoSwitch', () => ({ useOwnPhotoRef: () => null }))
vi.mock('@/app/features/blocking/blockedOwnersStore', () => ({ ACCOUNT_BLOCKS_SWITCH: 'accountBlocks' }))

const { default: AiLimitStep } = await import('../AiLimitStep')
const { default: AiLimitCard } = await import('../AiLimitCard')
const { default: AiConnectionsPage } = await import('@/app/features/aiConnections/AiConnectionsPage')
const { clampLimit } = await import('../AiLimitForm')

const settings = (creditsPerMonth: number, spent = 0) => ({ ok: true, value: { aiLimit: { creditsPerMonth, spent }, credits: null, company: null } })

beforeEach(() => {
  h.read.mockReset().mockResolvedValue(settings(0))
  h.set.mockReset().mockResolvedValue({ ok: true, value: 0 })
  h.sw = { aiConnections: true, estudioSettings: true }
  h.auth = { firebaseUser: { uid: 'me' }, isInitialized: true }
  h.ctx = { kind: 'person' }
})
afterEach(cleanup)

describe('what can be typed as a limit', () => {
  it('whole credits from 0 to 10000; anything else is cleaned', () => {
    expect(clampLimit('')).toBe(0)
    expect(clampLimit('abc')).toBe(0)
    expect(clampLimit('-5')).toBe(5)
    expect(clampLimit('1.5')).toBe(15)
    expect(clampLimit(-3)).toBe(0)
    expect(clampLimit('99999')).toBe(10000)
    expect(clampLimit('60')).toBe(60)
  })
})

describe('the step offered after the connector grant (w-ea-conectar-limite)', () => {
  const step = (over: Partial<Parameters<typeof AiLimitStep>[0]> = {}) => {
    const p = { onSave: vi.fn(), onBack: vi.fn(), onCancel: vi.fn(), ...over }
    render(<AiLimitStep {...p} />)
    return p
  }

  it('starts at 0 «no gastar», says what 0 means and what the limit is', () => {
    step()
    expect(screen.getByRole('heading', { name: '¿Cuánto puede gastar tu IA cada mes?' })).toBeTruthy()
    expect(screen.getByText('Es un solo límite para ChatGPT y Claude. Antes de crear, siempre te pedirán tu confirmación.')).toBeTruthy()
    expect((screen.getByLabelText('Créditos al mes') as HTMLInputElement).value).toBe('0')
    expect(screen.getByRole('button', { name: '0 · no gastar' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText(/Con 0, tu IA puede ver tus propiedades, explorar plantillas, prepararte un pedido y darte su costo, pero no crear\./)).toBeTruthy()
    expect(screen.getByText(/No es un saldo aparte: se gastan tus mismos créditos\. Tu IA no puede subirlo, comprar créditos ni cambiar sus permisos\./)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Bajar el límite' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('the quick choices, the + and − and typing all change the same number; saving sends that number', () => {
    const p = step()
    fireEvent.click(screen.getByRole('button', { name: '120' }))
    expect((screen.getByLabelText('Créditos al mes') as HTMLInputElement).value).toBe('120')
    expect(screen.queryByText(/Con 0, tu IA puede ver/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Bajar el límite' }))
    expect((screen.getByLabelText('Créditos al mes') as HTMLInputElement).value).toBe('110')
    fireEvent.click(screen.getByRole('button', { name: 'Subir el límite' }))
    fireEvent.change(screen.getByLabelText('Créditos al mes'), { target: { value: '45' } })
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR LÍMITE Y CONTINUAR' }))
    expect(p.onSave).toHaveBeenCalledWith(45)
  })

  it('ATRÁS and Cancelar call back; while saving nothing can be pressed twice; an error is shown', () => {
    const p = step()
    fireEvent.click(screen.getByRole('button', { name: 'ATRÁS' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(p.onBack).toHaveBeenCalledTimes(1)
    expect(p.onCancel).toHaveBeenCalledTimes(1)
    cleanup()
    step({ busy: true, error: 'No pudimos guardar el límite. Intenta de nuevo.' })
    expect(screen.getByRole('button', { name: 'ATRÁS' }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByRole('alert').textContent).toMatch(/No pudimos guardar/)
  })
})

describe('the card in Conexiones de IA (w-ea-conexiones)', () => {
  it('shows the limit with this month\'s use; at 0 it says what that means', async () => {
    render(<AiLimitCard uid="me" accountKey="me" />)
    expect(await screen.findByTestId('ai-limit-value')).toBeTruthy()
    expect(screen.getByText('Límite de gasto mensual de tus IA')).toBeTruthy()
    expect(screen.getByTestId('ai-limit-value').textContent).toBe('0')
    expect(screen.getByText(/Usados este mes: 0/)).toBeTruthy()
    expect(screen.getByText(/Con 0, tu IA puede ver tus propiedades, explorar plantillas y darte el costo, pero no crear\./)).toBeTruthy()
    expect(h.read).toHaveBeenCalledWith('me', 'me')
  })

  it('CAMBIAR LÍMITE → a new number → GUARDAR LÍMITE sends it for the right account, then shows the saved value', async () => {
    h.read.mockResolvedValueOnce(settings(50, 40)).mockResolvedValue(settings(0, 40))
    render(<AiLimitCard uid="me" accountKey="inm_inmA" />)
    expect(await screen.findByText(/Usados este mes: 40/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'CAMBIAR LÍMITE' }))
    expect((screen.getByLabelText('Créditos al mes') as HTMLInputElement).value).toBe('50')
    fireEvent.click(screen.getByRole('button', { name: '0 · no gastar' }))
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR LÍMITE' }))
    await waitFor(() => expect(h.set).toHaveBeenCalledWith('me', 'inm_inmA', 0))
    await waitFor(() => expect(screen.getByTestId('ai-limit-value').textContent).toBe('0'))
    expect(screen.getByText(/Usados este mes: 40/)).toBeTruthy()
  })

  it('a save that fails keeps the editor open with the server\'s words; Cancelar leaves it unchanged', async () => {
    h.read.mockResolvedValue(settings(30))
    h.set.mockResolvedValueOnce({ ok: false, message: 'Algo salió mal.' })
    render(<AiLimitCard uid="me" accountKey="me" />)
    fireEvent.click(await screen.findByRole('button', { name: 'CAMBIAR LÍMITE' }))
    fireEvent.click(screen.getByRole('button', { name: '120' }))
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR LÍMITE' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Algo salió mal.')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByTestId('ai-limit-value').textContent).toBe('30')
  })

  it('a limit that cannot be read is not shown as 0: it says so and can retry', async () => {
    h.read.mockResolvedValueOnce({ ok: false, message: '' }).mockResolvedValue(settings(60))
    render(<AiLimitCard uid="me" accountKey="me" />)
    expect((await screen.findByRole('alert')).textContent).toMatch(/No pudimos leer tu límite/)
    expect(screen.queryByTestId('ai-limit-value')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect((await screen.findByTestId('ai-limit-value')).textContent).toBe('60')
  })
})

describe('the Conexiones de IA page', () => {
  const page = () => render(
    <MemoryRouter initialEntries={['/ajustes/conexiones-ia']}>
      <Routes>
        <Route path="/ajustes/conexiones-ia" element={<AiConnectionsPage />} />
        <Route path="/app/login" element={<div>ENTRAR</div>} />
      </Routes>
    </MemoryRouter>,
  )

  it('aiConnections off: Página no encontrada, and nothing is read; estudioSettings off: the list, without the limit card', async () => {
    h.sw = { aiConnections: false, estudioSettings: true }
    page()
    expect(screen.getByText('PÁGINA NO ENCONTRADA')).toBeTruthy()
    expect(h.read).not.toHaveBeenCalled()
    cleanup()
    h.sw = { aiConnections: true, estudioSettings: false }
    page()
    expect(await screen.findByText('Conecta tu inteligencia artificial')).toBeTruthy()
    expect(screen.queryByTestId('ai-limit-card')).toBeNull()
    expect(h.read).not.toHaveBeenCalled()
  })

  it('signed out: goes to sign-in', () => {
    h.auth = { firebaseUser: null, isInitialized: true }
    page()
    expect(screen.getByText('ENTRAR')).toBeTruthy()
  })

  it('on: the limit of her own account; a member\'s is read and set in her inmobiliaria\'s account', async () => {
    h.ctx = { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    page()
    expect(await screen.findByTestId('ai-limit-card')).toBeTruthy()
    expect(h.read).toHaveBeenCalledWith('me', 'inm_inmA')
    expect(screen.getAllByText('Conexiones de IA').length).toBeGreaterThan(0)
  })
})
