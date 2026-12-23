// @vitest-environment jsdom
// STU-L2 — Movimientos de créditos (V27 / V33): chips with counts, rows as drawn, Lima dates, «Disponibles ahora».
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ read: vi.fn() }))
vi.mock('../studioCreditsService', async (orig) => ({ ...(await orig<typeof import('../studioCreditsService')>()), readMovements: (...a: unknown[]) => h.read(...a) }))

import MovimientosPage from '../pages/MovimientosPage'

const at = (d: number, hh: number, mm: number) => Date.UTC(2026, 11, d, hh + 5, mm)
const ROWS = [
  { id: '1', kind: 'revision', filter: 'used', bucket: 'included', credits: -5, detail: 'Local en Centro · versión 2', atMs: at(23, 9, 40) },
  { id: '2', kind: 'released', filter: 'released', bucket: 'included', credits: 30, detail: 'Departamento en Club Grau · no pudimos completar el video', atMs: at(22, 18, 12) },
  { id: '3', kind: 'reserved', filter: 'used', bucket: 'included', credits: -30, detail: null, atMs: at(22, 17, 55) },
  { id: '4', kind: 'renewal', filter: 'buy', bucket: 'included', credits: 46, detail: 'Créditos incluidos en Negocio', atMs: at(14, 0, 0) },
  { id: '5', kind: 'expired', filter: 'expired', bucket: 'included', credits: -8, detail: null, atMs: at(14, 0, 0) },
  { id: '6', kind: 'purchase', filter: 'buy', bucket: 'purchased', credits: 20, detail: 'Paquete de 20 créditos', atMs: Date.UTC(2026, 10, 15, 19, 22) },
]
const BAL = { total: 45, included: 25, purchased: 20, renewsAtMs: Date.UTC(2027, 0, 14, 12) }
const show = () => render(<MemoryRouter><MovimientosPage accountKey="u1" /></MemoryRouter>)

describe('Movimientos de créditos', () => {
  beforeEach(() => { cleanup(); h.read.mockReset(); h.read.mockResolvedValue({ ok: true, rows: ROWS, balance: BAL }) })

  it('reads the movements of the account and draws the title and the way back', async () => {
    show()
    expect(await screen.findByText('Revisión')).toBeTruthy()
    expect(h.read).toHaveBeenCalledWith('u1')
    expect(screen.getByRole('heading', { name: 'Movimientos de créditos' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Tu saldo/ }).getAttribute('href')).toBe('/app/estudio/saldo')
  })

  it('draws each row: title, bucket pill, detail with the Lima date, signed credits', async () => {
    show()
    const list = within(await screen.findByRole('list', { name: 'Movimientos de créditos' }))
    const first = list.getAllByRole('listitem')[0]!
    expect(first.textContent).toContain('Revisión')
    expect(first.textContent).toContain('Incluidos')
    expect(first.textContent?.replace(/\u00a0/g, ' ')).toContain('Local en Centro · versión 2 · 23 dic · 09:40')
    expect(first.textContent).toContain('−5')
    const rows = list.getAllByRole('listitem').map((r) => r.textContent ?? '')
    expect(rows[1]).toContain('Créditos liberados'); expect(rows[1]).toContain('+30')
    expect(rows[2]).toContain('Créditos reservados')
    expect(rows[3]).toContain('Renovación mensual')
    expect(rows[4]).toContain('Vencieron créditos incluidos')
    expect(rows[5]).toContain('Compra'); expect(rows[5]).toContain('Comprados'); expect(rows[5]!.replace(/\u00a0/g, ' ')).toContain('15 nov · 14:22')
  })

  it('counts each chip, with reserved rows under Usados', async () => {
    show()
    await screen.findByText('Revisión')
    const label = (name: string) => screen.getByRole('tab', { name: new RegExp(`^${name}`) }).textContent
    expect(label('Todos')).toBe('Todos6')
    expect(label('Usados')).toBe('Usados2')
    expect(label('Liberados')).toBe('Liberados1')
    expect(label('Compras y renovaciones')).toBe('Compras y renovaciones2')
    expect(label('Vencidos')).toBe('Vencidos1')
  })

  it('a chip filters the list', async () => {
    show()
    await screen.findByText('Revisión')
    fireEvent.click(screen.getByRole('tab', { name: /^Compras y renovaciones/ }))
    const items = screen.getAllByRole('listitem').map((r) => r.textContent ?? '')
    expect(items).toHaveLength(2)
    expect(items.join('|')).toContain('Renovación mensual')
    expect(items.join('|')).toContain('Compra')
    expect(screen.getByRole('tab', { name: /^Compras y renovaciones/ }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('tab', { name: /^Todos/ }))
    expect(screen.getAllByRole('listitem')).toHaveLength(6)
  })

  it('«Disponibles ahora» shows the total, the included with their renewal day, the purchased, and Comprar créditos', async () => {
    show()
    const card = within(await screen.findByRole('complementary', { name: 'Disponibles ahora', hidden: true }))
    expect(card.getByText('45')).toBeTruthy()
    expect(card.getByText('se renuevan el 14 de enero')).toBeTruthy()
    expect(card.getByText('25')).toBeTruthy()
    expect(card.getByText('20')).toBeTruthy()
    expect(card.getByRole('link', { name: 'Comprar créditos' }).getAttribute('href')).toBe('/app/estudio/comprar')
  })

  it('has no refund request anywhere', async () => {
    const { container } = show()
    await screen.findByText('Revisión')
    expect(container.textContent).not.toMatch(/reembolso|devoluci/i)
  })

  it('says it could not load, with a retry', async () => {
    h.read.mockResolvedValueOnce({ ok: false, reason: 'error', message: 'x' })
    show()
    expect(await screen.findByText(/No pudimos cargar tus movimientos/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Revisión')).toBeTruthy()
  })

  it('on a phone the filter row scrolls sideways and the balance card is only for a computer', async () => {
    show()
    await screen.findByText('Revisión')
    expect(screen.getByRole('tablist').className).toContain('overflow-x-auto')
    expect(screen.getByRole('complementary', { hidden: true }).className).toContain('hidden')
    expect(screen.getByRole('complementary', { hidden: true }).className).toContain('lg:block')
  })
})
