// @vitest-environment jsdom
// ADR-080 (Jerson, 2026-12-11): the boost rules go in the Terms shown at
// purchase — the boost belongs to its listing, deactivating keeps the unused
// days, removing the listing gives no refund, and a full refund only within
// the first 24 hours (48 for purchases made while 48 was promised).
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import TermsPage from '../TermsPage'

function refundsSection(): string {
  render(<MemoryRouter><TermsPage /></MemoryRouter>)
  const heading = screen.getByText('9. Reembolsos')
  return heading.closest('section')?.textContent ?? heading.parentElement?.textContent ?? ''
}

describe('TermsPage — boost rules (ADR-080)', () => {
  it('a full refund only within the first 24 hours of the boost starting', () => {
    const text = refundsSection()
    expect(text).toContain('24 horas')
    expect(text).toMatch(/reembolso completo/i)
  })

  it('keeps 48 hours for purchases made when 48 was shown', () => {
    expect(refundsSection()).toMatch(/48 horas/)
  })

  it('the boost belongs to its listing; deactivating keeps the days; removing it gives no refund', () => {
    const text = refundsSection()
    expect(text).toMatch(/solo a la publicación para la que lo compraste/)
    expect(text).toMatch(/no se puede pasar a otra/)
    expect(text).toMatch(/Si la desactivas, los días que no usaste se guardan/)
    expect(text).toMatch(/Si eliminas una publicación destacada, no corresponde reembolso/)
  })
})
