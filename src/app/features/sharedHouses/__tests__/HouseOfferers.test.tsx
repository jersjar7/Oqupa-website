// @vitest-environment jsdom
// DISC-37 — the offerers of a shared house on the listing page: the side panel
// on a computer (w-listing), the «Lo ofrecen 2» row and its sheet on a phone
// (m-w-listing, m-w-offerers), and the line on a closed offer's page
// (m-w-offerclosed). Equal cards, newest first, no favourite; a private owner
// is only «Dueño directo», never by name.
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { HouseOfferersPanel, HouseOffersRow, HouseOffersSheet, OfferClosedLine, offerRowsOf } from '../HouseOfferers'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import type { Listing } from '@/types/listing'
import type { HouseDoc } from '../sharedHouse'

afterEach(cleanup)
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})

const NOW = new Date('2026-12-16T12:00:00Z').getTime()
const DAY = 86_400_000

function offer(id: string, o: Partial<Listing>): Listing {
  return { ...mapListing({ id }).listing, ...o }
}
const lucia = offer('lucia', { role: 'realtor', ownerDisplayName: 'Lucía Paredes', price: { amount: 185000, currency: 'USD' } })
const owner = offer('owner', { role: 'owner', ownerDisplayName: 'Miguel Castro', price: { amount: 182000, currency: 'USD' }, assignmentStatus: 'accepted', assignedRealtorId: 'r1' })
const house: HouseDoc = {
  id: 'h1', status: 'open', leadListingId: 'owner',
  offers: {
    lucia: { operationType: 'venta', price: { amount: 185000, currency: 'USD' }, publishedAt: NOW - 2 * DAY, onPin: true },
    owner: { operationType: 'venta', price: { amount: 182000, currency: 'USD' }, publishedAt: NOW - 9 * DAY, onPin: true },
  },
  summary: { venta: { onPinCount: 2, minPrice: { amount: 182000, currency: 'USD' }, anyBoosted: false, newestPublishedAt: NOW - 2 * DAY }, alquiler: null },
}
const rows = offerRowsOf([lucia, owner], house, NOW)

describe('offerRowsOf', () => {
  it('each offer with its own price and its own time', () => {
    expect(rows.map((r) => [r.listing.id, r.offerer.name, r.price, r.ago])).toEqual([
      ['lucia', 'Lucía Paredes', 'US$ 185,000', 'hace 2 días'],
      ['owner', 'Dueño directo', 'US$ 182,000', 'hace 9 días'],
    ])
  })
})

describe('the side panel (computer)', () => {
  it('«Lo ofrecen 2», newest first, the words of the drawing, a WhatsApp per offer', () => {
    const onContact = vi.fn()
    render(<HouseOfferersPanel rows={rows} onContact={onContact} busyId={null} />)
    const panel = screen.getByRole('region', { name: 'Lo ofrecen 2' })
    expect(panel.textContent).toContain('lo más reciente primero')
    expect(panel.textContent).toContain('Es la misma casa. Elige con quién hablar.')
    const items = within(panel).getAllByRole('listitem')
    expect(items[0]!.textContent).toContain('Lucía Paredes')
    expect(items[0]!.textContent).toContain('hace 2 días')
    expect(items[1]!.textContent).toContain('Dueño directo')
    expect(items[1]!.textContent).toContain('Lo atiende un asesor')
    expect(panel.textContent).not.toContain('Miguel Castro')
    fireEvent.click(within(items[1]!).getByRole('button', { name: /WhatsApp/ }))
    expect(onContact).toHaveBeenCalledWith(owner)
  })

  it('a company offer nobody attends yet: its line instead of the button', () => {
    const choosing = offer('inm', { role: 'realtor', ownerDisplayName: 'Sol del Norte', inmId: 'i1', representationUid: null })
    render(<HouseOfferersPanel rows={offerRowsOf([choosing, owner], house, NOW)} onContact={vi.fn()} busyId={null} />)
    const first = screen.getAllByRole('listitem')[0]!
    expect(first.textContent).toContain('Sol del Norte está eligiendo quién te atiende')
    expect(within(first).queryByRole('button')).toBeNull()
  })

  it('the offer being opened says so and cannot be pressed twice', () => {
    render(<HouseOfferersPanel rows={rows} onContact={vi.fn()} busyId="lucia" />)
    const btn = within(screen.getAllByRole('listitem')[0]!).getByRole('button')
    expect((btn as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('the phone', () => {
  it('the row: «Lo ofrecen 2», the price range, opens the sheet', () => {
    const onOpen = vi.fn()
    render(<HouseOffersRow rows={rows} range="De US$ 182,000 a 185,000" onOpen={onOpen} />)
    const btn = screen.getByRole('button', { name: /Lo ofrecen 2/ })
    expect(btn.textContent).toContain('De US$ 182,000 a 185,000')
    fireEvent.click(btn)
    expect(onOpen).toHaveBeenCalled()
  })

  it('the sheet: each offer with its price, time, WhatsApp and the phone', () => {
    const onContact = vi.fn()
    render(<HouseOffersSheet open onClose={vi.fn()} rows={rows} onContact={onContact} busyId={null} />)
    expect(screen.getByText('Es la misma casa. Elige con quién quieres hablar; el precio puede variar.')).toBeTruthy()
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]!.textContent).toContain('US$ 185,000')
    fireEvent.click(within(items[0]!).getByRole('button', { name: /Llamar/ }))
    expect(onContact).toHaveBeenCalledWith(lucia)
  })
})

describe('a closed offer while others still offer it', () => {
  it('«Este anunciante ya no la ofrece» and how many still do', () => {
    render(<OfferClosedLine others={2} />)
    expect(screen.getByRole('status').textContent).toBe('Este anunciante ya no la ofreceLa ofrecen otros 2.')
  })
  it('one other: only the drawn first line', () => {
    render(<OfferClosedLine others={1} />)
    expect(screen.getByRole('status').textContent).toBe('Este anunciante ya no la ofrece')
  })
})
