// @vitest-environment jsdom
// NEG-44 — F84 «No figuras como representante»: who figures (initials only) and a link for that person.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import NotRepresentativeCard, { initialsOf, whatsappLink } from '../NotRepresentativeCard'

beforeEach(() => { cleanup() })

describe('initialsOf', () => {
  it('keeps initials only, never a name', () => {
    expect(initialsOf('María Pérez Ríos')).toBe('M. P. R.')
    expect(initialsOf('  ')).toBe('')
  })
})
describe('whatsappLink', () => {
  it('carries the link, not a phone number', () => {
    const u = whatsappLink('https://oqupa.com/negocio/verificar', 'Sol del Norte')
    expect(u.startsWith('https://wa.me/?text=')).toBe(true)
    expect(decodeURIComponent(u)).toContain('https://oqupa.com/negocio/verificar')
  })
})
describe('card', () => {
  const props = { ruc: '20601234567', name: 'Sol del Norte', role: 'Gerente general', initials: 'M. P. R.', link: 'https://oqupa.com/negocio/verificar', onLater: vi.fn() }
  const renderIt = () => render(<MemoryRouter><NotRepresentativeCard {...props} /></MemoryRouter>)
  it('says who figures by initials and what to do', () => {
    renderIt()
    expect(screen.getByRole('heading', { name: 'No figuras como representante' })).toBeTruthy()
    expect(document.body.textContent).toContain('Revisamos el RUC 20601234567 y figura otra persona. Pídele que verifique Sol del Norte con su propia cuenta.')
    expect(document.body.textContent).toContain('Gerente general · M. P. R.')
  })
  it('copies the link', async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderIt()
    fireEvent.click(screen.getByRole('button', { name: /Copiar enlace/ }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://oqupa.com/negocio/verificar'))
  })
  it('Enviarle el enlace opens WhatsApp', () => {
    renderIt()
    const a = screen.getByRole('link', { name: /Enviarle el enlace/ })
    expect(a.getAttribute('href')).toContain('https://wa.me/?text=')
    expect(a.getAttribute('rel')).toContain('noopener')
  })
})
