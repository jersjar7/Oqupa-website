// @vitest-environment jsdom
// ONB-02 — the password link's page as batch A draws it, behind the
// webEmailSignIn switch: «Crea una contraseña nueva» with the four rules and
// GUARDAR Y ENTRAR off until they are met (w-newpass); an expired link offers
// PEDIR OTRO ENLACE (w-newpass-expired); done, she is on the map, signed in,
// with «Tu contraseña cambió. Ya entraste.» (w-newpass-done). An account that
// is not finished (email not confirmed, no name) still goes through its steps.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  on: true,
  svc: { verifySetPasswordCode: vi.fn(), confirmSetPassword: vi.fn() },
  auth: {
    firebaseUser: null as { uid: string; emailVerified: boolean } | null,
    user: null as { name?: string; isPhoneVerified?: boolean } | null,
    isLoading: false,
  },
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('@/app/features/entrar/emailSignIn', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/emailSignIn')>()),
  useEmailSignIn: () => h.on,
}))

const { default: SetPasswordPage } = await import('../SetPasswordPage')

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname}</div>
}
function renderPage(search = '?mode=resetPassword&oobCode=good') {
  return render(
    <MemoryRouter initialEntries={[`/app/auth/set-password${search}`]}>
      <Routes>
        <Route path="/app/auth/set-password" element={<SetPasswordPage />} />
        <Route path="*" element={<div />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent
const fail = (code: string) => Object.assign(new Error(code), { code })
const typeNew = (v: string) => fireEvent.change(screen.getByLabelText('Contraseña nueva'), { target: { value: v } })

beforeEach(() => {
  h.on = true
  h.svc.verifySetPasswordCode.mockReset()
  h.svc.confirmSetPassword.mockReset()
  h.auth.firebaseUser = null
  h.auth.user = null
  h.auth.isLoading = false
  h.toast.success.mockReset()
})
afterEach(cleanup)

describe('w-newpass', () => {
  it('draws the page for the link’s address, one field, the four rules', async () => {
    h.svc.verifySetPasswordCode.mockResolvedValue('carmen.silva@example.com')
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Crea una contraseña nueva' })).toBeTruthy()
    expect(screen.getByText('Para carmen.silva@example.com')).toBeTruthy()
    expect(screen.queryByLabelText(/Confirma/)).toBeNull()
    for (const line of ['Al menos 8 caracteres', 'Una mayúscula y una minúscula', 'Un número', 'Un símbolo, como ! ? # o @']) {
      expect(screen.getByText(line)).toBeTruthy()
    }
  })

  it('keeps GUARDAR Y ENTRAR off until every rule is met', async () => {
    h.svc.verifySetPasswordCode.mockResolvedValue('carmen.silva@example.com')
    renderPage()
    await screen.findByRole('heading', { name: 'Crea una contraseña nueva' })
    const save = () => screen.getByRole('button', { name: 'Guardar y entrar' })
    expect(save().getAttribute('aria-disabled')).toBe("true")
    typeNew('Abcdefgh!')
    expect(save().getAttribute('aria-disabled')).toBe("true")
    typeNew('Abcdefg1!')
    expect(save().getAttribute('aria-disabled')).toBe(null)
  })

  it('a finished account lands on the map, signed in, with the toast', async () => {
    h.svc.verifySetPasswordCode.mockResolvedValue('carmen.silva@example.com')
    h.svc.confirmSetPassword.mockImplementation(async () => {
      h.auth.firebaseUser = { uid: 'u1', emailVerified: true }
      h.auth.user = { name: 'Carmen Silva', isPhoneVerified: true }
      return { uid: 'u1' }
    })
    renderPage()
    await screen.findByRole('heading', { name: 'Crea una contraseña nueva' })
    typeNew('Abcdefg1!')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y entrar' }))
    await waitFor(() => expect(h.svc.confirmSetPassword).toHaveBeenCalledWith('good', 'Abcdefg1!', 'carmen.silva@example.com'))
    await waitFor(() => expect(where()).toBe('/explorar'))
    expect(h.toast.success).toHaveBeenCalledWith('Tu contraseña cambió. Ya entraste.', expect.anything())
  })

  it('an unfinished account goes through its steps; email confirmation is never skipped', async () => {
    h.svc.verifySetPasswordCode.mockResolvedValue('carmen.silva@example.com')
    h.svc.confirmSetPassword.mockImplementation(async () => {
      h.auth.firebaseUser = { uid: 'u1', emailVerified: false }
      h.auth.user = { name: 'Carmen Silva', isPhoneVerified: true }
      return { uid: 'u1' }
    })
    renderPage()
    await screen.findByRole('heading', { name: 'Crea una contraseña nueva' })
    typeNew('Abcdefg1!')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y entrar' }))
    await waitFor(() => expect(where()).toBe('/app/verify'))
    expect(h.toast.success).not.toHaveBeenCalled()
  })
})

describe('w-newpass-expired', () => {
  it('a link that no longer works offers PEDIR OTRO ENLACE', async () => {
    h.svc.verifySetPasswordCode.mockRejectedValue(fail('auth/expired-action-code'))
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Este enlace ya no sirve' })).toBeTruthy()
    expect(screen.getByText('Venció, o pediste uno más nuevo. Pide otro para crear tu contraseña.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Pedir otro enlace' }))
    expect(where()).toBe('/app/forgot-password')
  })

  it('a link with no code reads the same', async () => {
    renderPage('?mode=resetPassword')
    expect(await screen.findByRole('heading', { name: 'Este enlace ya no sirve' })).toBeTruthy()
  })

  it('a link that expires while she types turns into the same page', async () => {
    h.svc.verifySetPasswordCode.mockResolvedValue('carmen.silva@example.com')
    h.svc.confirmSetPassword.mockRejectedValue(fail('auth/expired-action-code'))
    renderPage()
    await screen.findByRole('heading', { name: 'Crea una contraseña nueva' })
    typeNew('Abcdefg1!')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y entrar' }))
    expect(await screen.findByRole('heading', { name: 'Este enlace ya no sirve' })).toBeTruthy()
  })
})

// COV-07 — w-newpass-offline (C84): no connection while saving. The red
// line with its (!) under the rules; GUARDAR Y ENTRAR stays on to try again.
describe('w-newpass-offline', () => {
  it('says so under the rules and lets her try again', async () => {
    h.svc.verifySetPasswordCode.mockResolvedValue('carmen.silva@example.com')
    h.svc.confirmSetPassword.mockRejectedValue(fail('auth/network-request-failed'))
    renderPage()
    await screen.findByRole('heading', { name: 'Crea una contraseña nueva' })
    typeNew('Abcdefg1!')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y entrar' }))
    const line = await screen.findByRole('alert')
    expect(line.textContent).toBe('Error de conexión a internet. Verifica tu conexión e intenta de nuevo.')
    expect(line.querySelector('svg')).toBeTruthy()
    // The password is not what failed: the field is not marked.
    expect(screen.getByLabelText('Contraseña nueva').getAttribute('aria-invalid')).toBeNull()
    const again = screen.getByRole('button', { name: 'Guardar y entrar' })
    expect(again.getAttribute('aria-disabled')).toBeNull()
    expect((again as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('switch off', () => {
  it('is the page as before', async () => {
    h.on = false
    h.svc.verifySetPasswordCode.mockResolvedValue('carmen.silva@example.com')
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Crea tu contraseña' })).toBeTruthy()
  })
})
