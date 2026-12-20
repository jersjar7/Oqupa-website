// @vitest-environment jsdom
// FIX-Q-w-team — «Devolver a <inmobiliaria>» in the row menu of a house the
// member has in charge (A-I115 to A-I117, as the app builds it): the sheet
// names who attends by default (the server says it), the refusal has only
// ENTENDIDO.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Row } from '../../services/negocioService'

vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { name: 'Bea Paz' }, firebaseUser: { uid: 'bea' } }) }))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))

const svc = vi.hoisted(() => ({ list: vi.fn(), rows: vi.fn(), back: vi.fn(), keys: 0 }))
vi.mock('../../services/negocioService', async (orig) => ({
  ...(await orig<typeof import('../../services/negocioService')>()),
  listCompanyListings: (...a: unknown[]) => svc.list(...a),
  loadRows: (...a: unknown[]) => svc.rows(...a),
  handBackListing: (...a: unknown[]) => svc.back(...a),
  newIdempotencyKey: () => `key-${++svc.keys}`,
}))

vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: async () => ({ ok: false, thrown: false, code: 'error', reason: null, message: 'x', extra: {} }),
}))

import PropiedadesPage from '../PropiedadesPage'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const row = (id: string, over: Partial<Row> = {}): Row => ({
  id, status: 'active', asesorUid: 'bea', price: { amount: 96000, currency: 'USD' }, operationType: 'venta',
  propertyType: 'casa', rentalDurationType: null, district: 'Castilla', urbanizacion: null, photoKey: null,
  boosted: false, aTuCargo: true, numbers: null, version: 3, groupId: null, ...over,
})
const SENTENCE = 'Dejas de estar a cargo. La casa sigue publicada y pasa a Lucía Paredes, la asesora que atiende por defecto.'

const listed = (extra: Record<string, unknown> = {}) => ({
  ok: true, truncated: false, listings: [{ id: 'L1', status: 'active', aTuCargo: true }], ...extra,
})

beforeEach(() => {
  svc.keys = 0
  for (const f of [svc.list, svc.rows, svc.back]) f.mockReset()
  svc.list.mockResolvedValue(listed({ defaultAttendeeName: 'Lucía Paredes' }))
  svc.rows.mockResolvedValue([row('L1')])
})
afterEach(cleanup)

const renderAsesor = () => render(
  <MemoryRouter><PropiedadesPage inmId="inmA" inmName="Sol del Norte" role="asesor" /></MemoryRouter>,
)
const openDevolver = async () => {
  const trigger = await screen.findByRole('button', { name: /^Opciones de/ })
  fireEvent.click(trigger)
  fireEvent.click(screen.getByRole('menuitem', { name: /Devolver a Sol del Norte/ }))
}

describe('Devolver a la inmobiliaria', () => {
  it('the menu row: «Devolver a Sol del Norte» with «Dejas de estar a cargo»', async () => {
    renderAsesor()
    fireEvent.click(await screen.findByRole('button', { name: /^Opciones de/ }))
    const item = screen.getByRole('menuitem', { name: /Devolver a Sol del Norte/ })
    expect(item.textContent).toContain('Dejas de estar a cargo')
  })

  it('a house not in her charge has no Devolver', async () => {
    svc.list.mockResolvedValue({ ok: true, truncated: false, listings: [{ id: 'L1', status: 'active', aTuCargo: false }] })
    svc.rows.mockResolvedValue([row('L1', { aTuCargo: false })])
    render(<MemoryRouter><PropiedadesPage inmId="inmA" inmName="Sol del Norte" role="admin" /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /^Opciones de/ }))
    expect(screen.queryByRole('menuitem', { name: /Devolver/ })).toBeNull()
  })

  it('the sheet names who takes the house, DEVOLVER and Cancelar', async () => {
    renderAsesor()
    await openDevolver()
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Devolver a Sol del Norte')).toBeTruthy()
    expect(within(dialog).getByText(SENTENCE)).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Devolver' })).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeTruthy()
  })

  it('the server did not name her: the plain sentence', async () => {
    svc.list.mockResolvedValue(listed())
    renderAsesor()
    await openDevolver()
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Dejas de estar a cargo. La casa sigue publicada y pasa a quien atiende por defecto.')).toBeTruthy()
  })

  it('DEVOLVER sends the command once, says «Devolviste la casa a Sol del Norte» and reads again', async () => {
    svc.back.mockResolvedValue({ ok: true })
    renderAsesor()
    await openDevolver()
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Devolver' }))
    await waitFor(() => expect(svc.back).toHaveBeenCalledTimes(1))
    expect(svc.back.mock.calls[0]!.slice(0, 2)).toEqual(['inmA', 'L1'])
    await screen.findByText('Devolviste la casa a Sol del Norte')
    await waitFor(() => expect(svc.list).toHaveBeenCalledTimes(2))
  })

  it('refused (no titular): the server\'s line in red and only ENTENDIDO', async () => {
    svc.back.mockResolvedValue({ ok: false, thrown: false, code: 'invalid', reason: null, message: 'Mientras Sol del Norte no tenga titular, sigues a cargo.', extra: {} })
    renderAsesor()
    await openDevolver()
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Devolver' }))
    const dialog = await screen.findByRole('dialog', { name: /Devolver a Sol del Norte/ })
    expect(within(dialog).getByRole('alert').textContent).toBe('Mientras Sol del Norte no tenga titular, sigues a cargo.')
    expect(within(dialog).queryByRole('button', { name: 'Devolver' })).toBeNull()
    expect(within(dialog).queryByRole('button', { name: 'Cancelar' })).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Entendido' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Devolver a Sol del Norte/ })).toBeNull())
  })

  it('a lost answer keeps the question open with the same key on retry', async () => {
    svc.back.mockResolvedValueOnce({ ok: false, thrown: true, code: 'error', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} })
    svc.back.mockResolvedValueOnce({ ok: true })
    renderAsesor()
    await openDevolver()
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Devolver' }))
    await within(dialog).findByText('No pudimos completar esto. Vuelve a intentarlo.')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Devolver' }))
    await waitFor(() => expect(svc.back).toHaveBeenCalledTimes(2))
    expect(svc.back.mock.calls[0]![2]).toBe(svc.back.mock.calls[1]![2])
  })
})
