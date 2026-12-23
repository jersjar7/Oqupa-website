// @vitest-environment jsdom
// PUB-41 — CONFIRMAR CON MI DNI: the consent, the QR, the polling, and — only when Didit approved — the server's
// «confirm», which is what publishes her offer and names her the owner.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ start: vi.fn(), read: vi.fn(), owner: vi.fn() }))
vi.mock('@/lib/firebase', () => ({ db: {}, auth: {}, functions: {}, storage: {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { name: 'Carmen Silva' } }) }))
vi.mock('@/app/features/companyPages/components/QrCode', () => ({ default: ({ text }: { text: string }) => <div data-testid="qr">{text}</div> }))
vi.mock('@/app/features/identityCheck/identityCheckService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/identityCheck/identityCheckService')>()),
  startOwnerHouseCheck: h.start,
  readCheck: h.read,
}))
vi.mock('../ownerHouseService', () => ({ callOwnerHouse: h.owner }))

import OwnerDniDialog, { POLL_MS } from '../OwnerDniDialog'

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open') }
})
beforeEach(() => {
  vi.useRealTimers()
  for (const f of [h.start, h.read, h.owner]) f.mockReset()
})

function open(over: Partial<React.ComponentProps<typeof OwnerDniDialog>> = {}) {
  const props = { open: true, listingId: 'L1', houseId: 'H1', onClose: vi.fn(), onConfirmed: vi.fn(), ...over }
  render(<MemoryRouter><OwnerDniDialog {...props} /></MemoryRouter>)
  return props
}
const off = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true'
const fill = () => {
  fireEvent.change(screen.getByLabelText('DNI'), { target: { value: '12345678' } })
  fireEvent.click(screen.getByRole('checkbox'))
}

describe('the consent', () => {
  it('CONTINUAR stays off until the DNI has 8 digits and the box is ticked; the number is sent for the HOUSE', async () => {
    h.start.mockResolvedValue({ ok: true, checkId: 'c1', url: 'https://verify.didit.me/s/1' })
    open()
    const go = screen.getByRole('button', { name: 'Aceptar y continuar' })
    expect(off(go)).toBe(true)
    fill()
    expect(off(go)).toBe(false)
    fireEvent.click(go)
    await waitFor(() => expect(h.start).toHaveBeenCalledWith({ houseId: 'H1', fullName: 'Carmen Silva', dni: '12345678', agreed: true }))
    expect(await screen.findByTestId('qr')).toBeTruthy()
  })
  it('a house that is not known yet cannot be started', () => {
    open({ houseId: null })
    fill()
    expect(off(screen.getByRole('button', { name: 'Aceptar y continuar' }))).toBe(true)
  })
  it('the server\'s sentence is shown and nothing else', async () => {
    h.start.mockResolvedValue({ ok: false, message: 'No podemos confirmar esto con tu cuenta.', already: false })
    open()
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar y continuar' }))
    expect((await screen.findByRole('alert')).textContent).toBe('No podemos confirmar esto con tu cuenta.')
  })
})

describe('after Didit', { timeout: 15000 }, () => {
  async function toQr() {
    h.start.mockResolvedValue({ ok: true, checkId: 'c1', url: 'https://verify.didit.me/s/1' })
    const props = open()
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar y continuar' }))
    await screen.findByTestId('qr')
    return props
  }
  it('approved: the server confirms, and only then is she the owner', async () => {
    h.read.mockResolvedValue({ ok: true, state: 'approved', final: true, outcome: 'approved', reviewRequested: false, canRequestReview: false })
    h.owner.mockResolvedValue({ ok: true, state: 'confirmed' })
    const props = await toQr()
    await waitFor(() => expect(h.owner).toHaveBeenCalledWith('confirm', 'L1'), { timeout: POLL_MS * 2 })
    expect((await screen.findAllByText('Confirmamos que eres tú')).length).toBeGreaterThan(0)
    expect(props.onConfirmed).toHaveBeenCalledTimes(1)
  })
  it('approved, but the house already has another owner: a person looks, nothing is promised', async () => {
    h.read.mockResolvedValue({ ok: true, state: 'approved', final: true, outcome: 'approved', reviewRequested: false, canRequestReview: false })
    h.owner.mockResolvedValue({ ok: true, state: 'review' })
    const props = await toQr()
    expect(await screen.findByText('Una persona lo revisa', {}, { timeout: POLL_MS * 2 })).toBeTruthy()
    expect(props.onConfirmed).not.toHaveBeenCalled()
  })
  it('declined: no owner call, and she may try again', async () => {
    h.read.mockResolvedValue({ ok: true, state: 'declined', final: true, outcome: 'declined', reviewRequested: false, canRequestReview: false })
    await toQr()
    expect(await screen.findByText('No pudimos confirmar que eres tú', {}, { timeout: POLL_MS * 2 })).toBeTruthy()
    expect(h.owner).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeTruthy()
  })
  it('an unanswered check is asked again, not given up on', async () => {
    h.read.mockResolvedValue({ ok: true, state: 'in_progress', final: false, outcome: null, reviewRequested: false, canRequestReview: false })
    await toQr()
    await waitFor(() => expect(h.read.mock.calls.length).toBeGreaterThanOrEqual(1), { timeout: POLL_MS * 2 })
    expect(h.owner).not.toHaveBeenCalled()
    expect(screen.getByTestId('qr')).toBeTruthy()
  })
})
