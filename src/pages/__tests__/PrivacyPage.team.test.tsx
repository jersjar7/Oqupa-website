// @vitest-environment jsdom
// The privacy page says, in broad terms, that anyone on the Oqupa team may
// contact users and may see their data when the service needs it (Jerson,
// 2026-11-28, with the Usuarios list — ADR-063). Written the way large
// platforms write it: "may", examples not an exhaustive list, and no promise
// the team would have to keep track of.
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import PrivacyPage from '../PrivacyPage'
import TermsPage from '../TermsPage'

const pageText = () => {
  const { container } = render(<MemoryRouter><PrivacyPage /></MemoryRouter>)
  return container.textContent!.replace(/\s+/g, ' ')
}

describe('PrivacyPage — the Oqupa team', () => {
  it('lists contacting users, by anyone on the team, among the uses', () => {
    const text = pageText()
    expect(text).toMatch(/Comunicarnos contigo, directamente o a través de cualquier miembro del equipo de Oqupa/)
    expect(text).toMatch(/llamadas, WhatsApp, SMS o correo electrónico/)
    expect(text).toMatch(/encuestas, investigación y mejoras/)
  })

  it('says authorised staff may access contact data, and no longer says only buyers see the number', () => {
    const text = pageText()
    expect(text).toMatch(/El personal autorizado de Oqupa y quienes actúan en nuestro nombre pueden acceder a tu información, incluidos tus datos de contacto/)
    expect(text).toMatch(/Entre los usuarios, solo lo ven quienes tienen cuenta/)
    expect(text).not.toMatch(/anuncios públicos: solo lo ven/)
  })

  it('makes no promise the team would have to track (who was called, opting out)', () => {
    const text = pageText()
    expect(text).not.toMatch(/no lo volveremos a hacer|no te volveremos a llamar/)
  })
})

// Jerson 2026-11-28: the legal pages use the deck's Legal style (Roboto Serif
// Light). DISC-16 (build plan, 2026-12-12) keeps that typeface and sets it at
// 16 px with 25 px lines, so the text reads in one column on a phone.
describe('legal pages are set in the Legal type, at a readable 16 px (Jerson 2026-11-28, DISC-16)', () => {
  it.each([
    ['privacy', PrivacyPage],
    ['terms', TermsPage],
  ])('%s body uses the Legal style', (_label, Page) => {
    render(<MemoryRouter><Page /></MemoryRouter>)
    const body = screen.getAllByRole('heading', { level: 2 })[0]!.closest('section')!.parentElement!
    expect(body.className).toMatch(/\btext-base\b/)
    expect(body.className).toMatch(/font-serif/)
    expect(body.className).toMatch(/font-light/)
  })
})
