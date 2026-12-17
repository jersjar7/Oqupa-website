// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import OfferersPanel from '../OfferersPanel'

describe('the offerers side panel (DISC-04, one offerer until shared houses)', () => {
  it('a private owner: "Lo ofrece" · Dueño directo, a house mark, no photo, no name', () => {
    render(<OfferersPanel offerer={{ kind: 'owner', name: 'Dueño directo', photoKey: null, handledBy: null }} since="Publicado hace 2 días" contact={<button>WhatsApp</button>} />)
    const panel = screen.getByRole('region', { name: 'Lo ofrece' })
    expect(panel.textContent).toContain('Dueño directo')
    expect(panel.textContent).toContain('Publicado hace 2 días')
    expect(panel.querySelector('img')).toBeNull()
    expect(screen.getByRole('button', { name: 'WhatsApp' })).toBeTruthy()
  })

  it('an asesor who published it: his name and photo', () => {
    render(<OfferersPanel offerer={{ kind: 'asesor', name: 'Miguel Castro', photoKey: 'user-photos/u/1.webp', handledBy: null }} since={null} contact={null} />)
    const panel = screen.getByRole('region', { name: 'Lo ofrece' })
    expect(panel.textContent).toContain('Miguel Castro')
    expect(panel.textContent).toContain('Asesor')
    expect(panel.querySelector('img')?.getAttribute('src')).toContain('user-photos/u/1.webp')
  })

  it('an asesor the owner chose answers: the panel says so under the owner', () => {
    render(<OfferersPanel offerer={{ kind: 'owner', name: 'Dueño directo', photoKey: null, handledBy: 'Lo atiende un asesor' }} since={null} contact={null} />)
    expect(screen.getByRole('region', { name: 'Lo ofrece' }).textContent).toContain('Lo atiende un asesor')
  })
  it('an asesor with no photo: his initial, never the house mark', () => {
    render(<OfferersPanel offerer={{ kind: 'asesor', name: 'Miguel Castro', photoKey: null, handledBy: null }} since={null} contact={null} />)
    expect(screen.getByTestId('offerer-initial').textContent).toBe('M')
  })

  // LST-04: "Registro MVCS N.º …" under the asesor, only when present (concept w10 m-w-agent).
  it('the MVCS line shows under the asesor when the listing has the number', () => {
    render(<OfferersPanel offerer={{ kind: 'asesor', name: 'Miguel Castro', photoKey: null, handledBy: null, mvcs: '04821' }} since={null} contact={null} />)
    // "N.º" and the number never split across two lines (non-breaking space).
    const line = screen.getByText('Registro MVCS N.º 04821')
    expect(line.textContent).toBe('Registro MVCS N.º\u00a004821')
    expect(line.closest('p')?.querySelector('svg')).toBeTruthy()
  })

  it('no number: no MVCS line, no empty line', () => {
    render(<OfferersPanel offerer={{ kind: 'asesor', name: 'Miguel Castro', photoKey: null, handledBy: null }} since={null} contact={null} />)
    expect(screen.getByRole('region', { name: 'Lo ofrece' }).textContent).not.toContain('MVCS')
  })
})
