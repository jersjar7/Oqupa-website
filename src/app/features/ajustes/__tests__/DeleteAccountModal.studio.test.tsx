// @vitest-environment jsdom
// STU-S1 — the drawn account-deletion pages (concept I9, I12, L49) as Batch Y changed them, behind `estudioSettings`:
// «¿Eliminar tu cuenta?», the personal Estudio IA credits she would lose, «Esta acción es irreversible.»,
// CONSERVAR MI CUENTA and «Eliminar definitivamente». Off, the words are as before and nothing is read.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({
  studio: true as boolean | 'loading',
  titularExit: false as boolean | 'loading',
  read: vi.fn(),
  svc: { deleteAccount: vi.fn(), accountGone: vi.fn(), logout: vi.fn(), confirmAppleBeforeDeletion: vi.fn() },
  readTeam: vi.fn(),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (name: string) => (name === 'estudioSettings' ? h.studio : h.titularExit) }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ firebaseUser: { uid: 'ana' } }) }))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/app/features/whatsapp/whatsappService', () => ({ loadStatus: async () => null }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ readTeam: h.readTeam }))
vi.mock('@/app/features/studioSettings/studioSettingsService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/studioSettings/studioSettingsService')>()),
  readStudioSettings: h.read,
}))

const { default: DeleteAccountModal } = await import('../DeleteAccountModal')

const credits = (n: number | null) => ({ ok: true, value: { aiLimit: { creditsPerMonth: 0, spent: 0 }, credits: n, company: null } })
const person = null
const member = { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', role: 'asesor' } as never

function open(over: Record<string, unknown> = {}) {
  const onDeleted = vi.fn()
  const onClose = vi.fn()
  render(<DeleteAccountModal open onClose={onClose} ctx={person} isTitular={false} onDeleted={onDeleted} {...over} />)
  return { onDeleted, onClose }
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  h.studio = true
  h.titularExit = false
  h.read.mockReset().mockResolvedValue(credits(20))
  h.svc.deleteAccount.mockReset().mockResolvedValue({ status: 'deleted' })
  h.svc.confirmAppleBeforeDeletion.mockReset().mockResolvedValue({ proceed: true })
  h.readTeam.mockReset().mockResolvedValue({ ok: true, team: { members: [] } })
})
afterEach(cleanup)

describe('with the switch on', () => {
  it('shows the personal credits, the loss sentence, the irreversible line and the two drawn buttons', async () => {
    open()
    expect(await screen.findByText('Tienes 20 créditos disponibles.')).toBeTruthy()
    expect(screen.getByText('¿Eliminar tu cuenta?')).toBeTruthy()
    expect(screen.getByText(/Al eliminar tu cuenta, perderás el acceso a tus proyectos, contenido generado y créditos disponibles\. Te recomendamos utilizar tus créditos y descargar tus archivos antes de continuar\./)).toBeTruthy()
    expect(screen.getByText('Esta acción es irreversible.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'CONSERVAR MI CUENTA' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Eliminar definitivamente' })).toBeTruthy()
    expect(screen.queryByText('No se puede deshacer.')).toBeNull()
    expect(screen.queryByRole('button', { name: /No, volver/ })).toBeNull()
    expect(h.read).toHaveBeenCalledWith('ana', 'ana')
  })

  it('one credit is said in the singular', async () => {
    h.read.mockResolvedValue(credits(1))
    open()
    expect(await screen.findByText('Tienes 1 crédito disponible.')).toBeTruthy()
  })

  it('a member of an inmobiliaria is told its credits stay with it; a person with no company is not', async () => {
    open({ ctx: member })
    expect(await screen.findByText('Los créditos de Sol del Norte se quedan con la inmobiliaria.')).toBeTruthy()
    cleanup()
    open()
    await screen.findByText('Tienes 20 créditos disponibles.')
    expect(screen.queryByText(/se quedan con la inmobiliaria/)).toBeNull()
  })

  it('no credits (0): no card, the rest of the page is the same', async () => {
    h.read.mockResolvedValue(credits(0))
    open()
    await waitFor(() => expect(h.read).toHaveBeenCalled())
    await screen.findByRole('button', { name: 'Eliminar definitivamente' })
    await waitFor(() => expect(screen.queryByTestId('studio-credits-card')).toBeNull())
    expect(screen.getByText('Esta acción es irreversible.')).toBeTruthy()
  })

  it('a read that fails claims nothing: no card, and she can still delete', async () => {
    h.read.mockResolvedValue({ ok: false, message: '' })
    const { onDeleted } = open()
    const del = await screen.findByRole('button', { name: 'Eliminar definitivamente' })
    await waitFor(() => expect(del.getAttribute('aria-disabled')).not.toBe('true'))
    expect(screen.queryByTestId('studio-credits-card')).toBeNull()
    fireEvent.click(del)
    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
  })

  it('the deletion waits for the number: pressed before it arrives, nothing is deleted', async () => {
    let release: (v: unknown) => void = () => {}
    h.read.mockReturnValue(new Promise((r) => { release = r }))
    open()
    const del = screen.getByRole('button', { name: 'Eliminar definitivamente' })
    expect(del.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(del)
    expect(h.svc.deleteAccount).not.toHaveBeenCalled()
    release(credits(20))
    expect(await screen.findByText('Tienes 20 créditos disponibles.')).toBeTruthy()
    await waitFor(() => expect(del.getAttribute('aria-disabled')).not.toBe('true'))
  })

  it('CONSERVAR MI CUENTA closes and deletes nothing; Eliminar definitivamente deletes', async () => {
    const { onClose, onDeleted } = open()
    fireEvent.click(await screen.findByRole('button', { name: 'CONSERVAR MI CUENTA' }))
    expect(onClose).toHaveBeenCalled()
    expect(h.svc.deleteAccount).not.toHaveBeenCalled()
    await waitFor(() => expect((screen.getByRole('button', { name: 'Eliminar definitivamente' }) as HTMLElement).getAttribute('aria-disabled')).not.toBe('true'))
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar definitivamente' }))
    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
  })

  it('as the phone page (L49) it is the same words, with her address under the title', async () => {
    open({ asPage: true, email: 'carmen@example.com' })
    expect(await screen.findByRole('heading', { name: '¿Eliminar tu cuenta?' })).toBeTruthy()
    expect(screen.getByText('carmen@example.com')).toBeTruthy()
    expect(await screen.findByText('Tienes 20 créditos disponibles.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'CONSERVAR MI CUENTA' })).toBeTruthy()
  })

  it('the Apple stop (I12) keeps «Eliminar definitivamente» and the quiet bypass link inside its card', async () => {
    h.svc.confirmAppleBeforeDeletion.mockResolvedValueOnce({ proceed: false, message: 'No se eliminó tu cuenta. Para eliminarla, confirma con Apple que eres tú.' })
    open()
    await waitFor(() => expect((screen.getByRole('button', { name: 'Eliminar definitivamente' }) as HTMLElement).getAttribute('aria-disabled')).not.toBe('true'))
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar definitivamente' }))
    expect(await screen.findByTestId('apple-notice')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Eliminar sin confirmar con Apple' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Eliminar definitivamente' })).toBeTruthy()
  })

  it('the titular\'s hand-over button says «… y eliminar definitivamente»', async () => {
    h.titularExit = true
    h.readTeam.mockResolvedValue({ ok: true, team: { members: [
      { uid: 'ana', name: 'Ana Ríos', photoKey: null, role: 'admin', attends: true, titular: true, defaultAssignee: false, since: 1 },
      { uid: 'carla', name: 'Carla Zapata', photoKey: null, role: 'admin', attends: true, titular: false, defaultAssignee: false, since: 4 },
    ] } })
    open({ ctx: { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', role: 'admin' }, isTitular: true })
    fireEvent.click(await screen.findByRole('radio', { name: /Carla Zapata/ }))
    expect(screen.getByRole('button', { name: 'Pasar a Carla y eliminar definitivamente' })).toBeTruthy()
    expect(await screen.findByText('Tienes 20 créditos disponibles.')).toBeTruthy()
  })
})

describe('with the switch off (production today)', () => {
  it('the old words, and no read of anything', async () => {
    h.studio = false
    open()
    expect(await screen.findByText('Antes de eliminar tu cuenta')).toBeTruthy()
    expect(screen.getByText('No se puede deshacer.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /No, volver/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Eliminar mi cuenta/ })).toBeTruthy()
    expect(screen.queryByText(/créditos/)).toBeNull()
    expect(h.read).not.toHaveBeenCalled()
  })
})
