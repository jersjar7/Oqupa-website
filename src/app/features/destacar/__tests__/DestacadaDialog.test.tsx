// @vitest-environment jsdom
// PUB-25 — «Destacada» (concept E15, L64; Web PDF pp. 301, 569): where Stripe sends the buyer back to after paying.
// It says «destacada» only when the listing really is boosted (read from the server, written by Stripe's event),
// «Hasta el …», the receipt by email, VER SUS NÚMEROS and LISTO — and no upsell.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({ state: { data: null as unknown, refetch: vi.fn() }, clear: vi.fn() }))
vi.mock('@/hooks/useListings', () => ({ useListingDetails: () => h.state }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => { const s = { user: { name: 'Carla Zapata' } }; return sel ? sel(s) : s } }))
vi.mock('@/app/features/profilePhoto/profilePhotoSwitch', () => ({ useOwnPhotoRef: () => null }))
vi.mock('../destacarService', async (orig) => ({ ...(await orig<typeof import('../destacarService')>()), clearPendingDestacar: () => h.clear() }))

import DestacadaDialog, { GIVE_UP_MS, POLL_MS } from '../DestacadaDialog'

const boosted = (until = '2027-01-07T17:00:00Z') => ({
  listing: { id: 'L1', isBoosted: true, boostedUntil: new Date(until) },
  property: { propertyType: 'casa' },
})
const notYet = () => ({ listing: { id: 'L1', isBoosted: false }, property: { propertyType: 'casa' } })

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}{l.search}</p> }
const show = (onClose = vi.fn()) => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  render(<MemoryRouter initialEntries={['/app/listings?destacada=L1']}><Routes><Route path="/app/listings" element={<DestacadaDialog listingId="L1" onClose={onClose} />} /><Route path="*" element={<Where />} /></Routes></MemoryRouter>)
  return onClose
}

describe('Destacada (E15)', () => {
  beforeEach(() => { cleanup(); vi.useFakeTimers(); h.state.refetch.mockReset(); h.clear.mockReset(); vi.setSystemTime(new Date('2026-12-22T15:00:00Z')) })
  afterEach(() => vi.useRealTimers())

  it('once boosted: «Tu casa está destacada», the end day, the receipt line, VER SUS NÚMEROS and LISTO', () => {
    h.state.data = boosted()
    show()
    expect(screen.getByRole('heading', { name: 'Tu casa está destacada' })).toBeTruthy()
    expect(screen.getByText('Hasta el 7 de enero de 2027. Te enviamos el comprobante a tu correo.')).toBeTruthy()
    expect((screen.getByRole('link', { name: 'Ver sus números' }) as HTMLAnchorElement).getAttribute('href')).toBe('/app/listings/L1/numeros')
    expect(screen.getByRole('button', { name: 'Listo' })).toBeTruthy()
  })

  it('has no upsell, no countdown and no amount', () => {
    h.state.data = boosted()
    show()
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/US\$|S\/|renov|otra propiedad|destaca más|días restantes|quedan/i)
  })

  it('LISTO closes it and forgets the remembered listing', () => {
    h.state.data = boosted()
    const onClose = show()
    fireEvent.click(screen.getByRole('button', { name: 'Listo' }))
    expect(onClose).toHaveBeenCalled()
    expect(h.clear).toHaveBeenCalled()
  })

  it('never says destacada before the listing is boosted; it asks again every few seconds', () => {
    h.state.data = notYet()
    show()
    expect(screen.queryByText(/está destacad/)).toBeNull()
    act(() => { vi.advanceTimersByTime(POLL_MS * 2 + 10) })
    expect(h.state.refetch.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('a boost that has already ended is not «destacada»', () => {
    h.state.data = boosted('2026-12-01T00:00:00Z')
    show()
    expect(screen.queryByText(/está destacad/)).toBeNull()
  })

  it('gives up after a minute with no boost and just closes (the receipt is by email)', () => {
    h.state.data = notYet()
    const onClose = show()
    act(() => { vi.advanceTimersByTime(GIVE_UP_MS + POLL_MS) })
    expect(onClose).toHaveBeenCalled()
  })
})
