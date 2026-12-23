// @vitest-environment jsdom
// PUB-30 gate, one identity review (concept M7 and M8): the reviewer opens the
// photos at Didit (a link; nothing passes through Oqupa), decides one of three
// outcomes with its email shown first, and a closed case shows the slots as
// «borrada en Didit» only once Didit confirmed.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { IdentityCase } from '../identity/identityApi'

const ops = vi.hoisted(() => ({ list: vi.fn(), take: vi.fn(), release: vi.fn() }))
const idn = vi.hoisted(() => ({ get: vi.fn(), decide: vi.fn() }))
vi.mock('../opsApi', async (orig) => ({ ...(await orig<typeof import('../opsApi')>()), opsApi: ops }))
vi.mock('../identity/identityApi', () => ({ identityApi: idn }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { email: 'vero@test.oqupa' }, isLoading: false, isInitialized: true }) }))
vi.mock('@/app/features/access/people', async (orig) => (await import('./peopleMock')).peopleMock(orig as never))

import IdentityCasePage from '../pages/IdentityCasePage'
import { OpsError } from '../opsApi'

const CASE = 'identity.review_c1'
const DIDIT = 'https://business.didit.me/console/org/app/kyc/verifications/s1'

function idCase(over: Partial<IdentityCase> = {}): IdentityCase {
  return {
    caseId: CASE, version: 3, state: 'open', openedAt: Date.now() - 3600_000, dueAt: Date.now() + 24 * 3600_000,
    autoDeleteAt: Date.UTC(2026, 11, 18, 12, 40),
    holder: { email: 'vero@test.oqupa', mine: true }, purpose: 'inmobiliaria_creator', subjectLabel: 'Casas Piura',
    typed: { fullName: 'Miguel Ángel Castro Ruiz', dni: '40000007' }, dniMatch: true,
    diditUrl: DIDIT, checkFinal: false, photosDeleted: false, deleteStuck: false, pendingDecision: null, outcome: null, ownCase: false,
    ...over,
  }
}

function open() {
  return render(
    <MemoryRouter initialEntries={[`/app/equipo-oqupa/identidad/${encodeURIComponent(CASE)}`]}>
      <Routes><Route path="/app/equipo-oqupa/identidad/:caseId" element={<IdentityCasePage />} /></Routes>
    </MemoryRouter>,
  )
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  for (const f of [...Object.values(ops), ...Object.values(idn)]) f.mockReset()
})

describe('one identity review', () => {
  it('no access: asked, refused, nothing of the case shows', async () => {
    idn.get.mockRejectedValue(new OpsError('permission-denied', 'No tienes acceso a esta página.'))
    open()
    expect(await screen.findByText('No tienes acceso a esta página')).toBeDefined()
    expect(idn.get).toHaveBeenCalledWith(CASE)
    expect(screen.queryByText(/Miguel/)).toBeNull()
  })

  it('the switch off: nothing shows', async () => {
    idn.get.mockRejectedValue(new OpsError('failed-precondition', 'x'))
    open()
    expect(await screen.findByText(/aún no/i)).toBeDefined()
  })

  it('the photos are a link to Didit in another tab, and the page says they are not kept here', async () => {
    idn.get.mockResolvedValue(idCase())
    open()
    expect(await screen.findByRole('heading', { name: 'Revisión de identidad' })).toBeDefined()
    const link = screen.getByRole('link', { name: /Abrir las fotos en Didit/ })
    expect(link.getAttribute('href')).toBe(DIDIT)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(screen.getByText(/Las fotos se ven en Didit y no pasan ni se guardan en Oqupa/)).toBeDefined()
    expect(screen.getByText(/vie 18 dic a las 7:40/)).toBeDefined()
    expect(document.querySelector('img')).toBeNull()
  })

  it('shows what she typed (for comparing at Didit) and the RENIEC result', async () => {
    idn.get.mockResolvedValue(idCase())
    open()
    await screen.findByRole('heading', { name: 'Revisión de identidad' })
    expect(screen.getByText('Miguel Ángel Castro Ruiz')).toBeDefined()
    expect(screen.queryByText('40000007')).toBeNull()
    expect(screen.getByText('4•••••07')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar' }))
    expect(screen.getByText('40000007')).toBeDefined()
    expect(screen.getByText('El DNI existe y el nombre coincide')).toBeDefined()
    expect(screen.getByText('Crea la inmobiliaria Casas Piura')).toBeDefined()
  })

  it('a link that is not https at Didit is never rendered', async () => {
    idn.get.mockResolvedValue(idCase({ diditUrl: 'javascript:alert(1)' }))
    open()
    expect(await screen.findByText(/Todavía no hay enlace a Didit/)).toBeDefined()
    expect(screen.queryByRole('link', { name: /Didit/ })).toBeNull()
  })

  it('no Didit link in this environment: says so, decision still possible', async () => {
    idn.get.mockResolvedValue(idCase({ diditUrl: null }))
    open()
    expect(await screen.findByText(/Todavía no hay enlace a Didit/)).toBeDefined()
    expect(screen.queryByRole('link', { name: /Didit/ })).toBeNull()
  })

  it('Sí, es la misma persona: shows the email first; decides on the version she saw', async () => {
    idn.get.mockResolvedValue(idCase())
    idn.decide.mockResolvedValue({ status: 'decided', caseId: CASE })
    open()
    await screen.findByRole('heading', { name: 'Revisión de identidad' })
    // Nothing is chosen for her: the decision deletes photos and sends an email.
    expect(button('Decidir y borrar fotos').getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Elige una opción.')).toBeDefined()
    fireEvent.click(screen.getByRole('radio', { name: /Sí, es la misma persona/ }))
    expect(screen.getByText('Revisamos tu verificación')).toBeDefined()
    expect(screen.getByText('Tus fotos: Ya las borramos.')).toBeDefined()
    fireEvent.click(button('Decidir y borrar fotos'))
    expect(await screen.findByText(/Fotos borradas en Didit/)).toBeDefined()
    expect(idn.decide).toHaveBeenCalledWith(expect.objectContaining({ caseId: CASE, version: 3 }), 'same')
  })

  it('No se ve bien and No es la misma persona send their own emails and decisions', async () => {
    idn.get.mockResolvedValue(idCase())
    idn.decide.mockResolvedValue({ status: 'decided', caseId: CASE })
    open()
    await screen.findByRole('heading', { name: 'Revisión de identidad' })
    fireEvent.click(screen.getByRole('radio', { name: /No se ve bien/ }))
    expect(screen.getByText(/La foto del DNI no se lee bien/)).toBeDefined()
    expect(screen.getByText(/Botón: Intentar de nuevo/)).toBeDefined()
    fireEvent.click(screen.getByRole('radio', { name: /No es la misma persona/ }))
    expect(screen.getByText(/La selfie no coincide con la foto del DNI/)).toBeDefined()
    fireEvent.click(button('Decidir y borrar fotos'))
    await screen.findByText(/Fotos borradas en Didit/)
    expect(idn.decide).toHaveBeenCalledWith(expect.anything(), 'different')
  })

  it('Didit did not confirm the deletion: said plainly, the case stays', async () => {
    idn.get.mockResolvedValue(idCase())
    idn.decide.mockResolvedValue({ status: 'deleting', caseId: CASE })
    open()
    await screen.findByRole('heading', { name: 'Revisión de identidad' })
    fireEvent.click(screen.getByRole('radio', { name: /Sí, es la misma persona/ }))
    fireEvent.click(button('Decidir y borrar fotos'))
    expect(await screen.findAllByText(/Didit aún no confirmó el borrado/)).toBeDefined()
  })

  it('a decision already recorded, waiting on Didit: no second decision, the red notice shows', async () => {
    idn.get.mockResolvedValue(idCase({ pendingDecision: 'same', deleteStuck: true }))
    open()
    expect(await screen.findByText('Didit no confirmó el borrado.')).toBeDefined()
    expect(screen.getByText(/Ya hay una decisión: «Es la misma persona»/)).toBeDefined()
    expect(screen.queryByRole('radio')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Decidir y borrar fotos' })).toBeNull()
  })

  it('held by someone else: read-only', async () => {
    idn.get.mockResolvedValue(idCase({ holder: { email: 'luis@test.oqupa', mine: false }, typed: null }))
    open()
    expect(await screen.findByText('Luis Paz tiene este caso.')).toBeDefined()
    expect(button('Decidir y borrar fotos').getAttribute('aria-disabled')).toBe('true')
    expect(screen.queryByText('40000007')).toBeNull()
  })

  it('unheld: TOMAR takes it', async () => {
    idn.get.mockResolvedValue(idCase({ holder: null, typed: null }))
    ops.take.mockResolvedValue({ status: 'taken', caseId: CASE, version: 4 })
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Tomar' }))
    expect(await screen.findByText('Tomaste el caso.')).toBeDefined()
    expect(ops.take).toHaveBeenCalledWith(CASE, {})
  })

  it('her own check: said first, decision locked', async () => {
    idn.get.mockResolvedValue(idCase({ ownCase: true }))
    open()
    expect((await screen.findAllByText('Este caso es sobre ti.')).length).toBeGreaterThan(0)
    expect(button('Decidir y borrar fotos').getAttribute('aria-disabled')).toBe('true')
  })

  it('two people at once: the stale answer reloads and says so', async () => {
    idn.get.mockResolvedValue(idCase())
    idn.decide.mockResolvedValue({ status: 'stale', caseId: CASE, version: 4 })
    open()
    await screen.findByRole('heading', { name: 'Revisión de identidad' })
    fireEvent.click(screen.getByRole('radio', { name: /Sí, es la misma persona/ }))
    fireEvent.click(button('Decidir y borrar fotos'))
    expect(await screen.findByText(/El caso cambió mientras lo mirabas/)).toBeDefined()
    expect(idn.get).toHaveBeenCalledTimes(2)
  })

  it('M8: a closed case shows both slots «borrada en Didit» only once Didit confirmed; no link', async () => {
    idn.get.mockResolvedValue(idCase({ state: 'closed', outcome: 'approved', holder: null, typed: null, diditUrl: null, photosDeleted: true, checkFinal: true }))
    open()
    expect(await screen.findByText('Foto del DNI borrada')).toBeDefined()
    expect(screen.getByText('Selfie borrada')).toBeDefined()
    expect(screen.getAllByText(/Borrada en Didit/).length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Es la misma persona')).toBeDefined()
    expect(screen.getByText('Resultado, fecha y quién decidió')).toBeDefined()
    expect(screen.getByText('Confirmamos que eres tú')).toBeDefined()
    expect(screen.queryByRole('link', { name: /Didit/ })).toBeNull()
    expect(screen.queryByRole('radio')).toBeNull()
  })

  it('a closed case whose photos Didit did not confirm never claims they are deleted', async () => {
    idn.get.mockResolvedValue(idCase({ state: 'closed', outcome: 'void', holder: null, typed: null, diditUrl: null, photosDeleted: false }))
    open()
    await screen.findByText('Cerrado sin decidir')
    expect(screen.queryByText(/Borrada en Didit/)).toBeNull()
  })

  it('timed out: says nobody reviewed it in time', async () => {
    idn.get.mockResolvedValue(idCase({ state: 'closed', outcome: 'vencido', holder: null, typed: null, diditUrl: null, photosDeleted: true }))
    open()
    expect(await screen.findByText('Nadie la revisó a tiempo')).toBeDefined()
    expect(screen.getByText('No alcanzamos a revisar tu verificación')).toBeDefined()
  })
})
