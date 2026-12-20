// @vitest-environment jsdom
// The phone page title never breaks inside a word («Propiedad / es»): it wraps
// the action under it instead.
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PhoneProTitle } from '../phonePro'

describe('PhoneProTitle', () => {
  it('no mid-word break, and the row wraps so the action drops under a long title', () => {
    render(<PhoneProTitle title="Propiedades" onSlot={() => {}} />)
    const h1 = screen.getByRole('heading', { name: 'Propiedades' })
    expect(h1.className).not.toContain('break-words')
    expect(h1.parentElement!.className).toContain('flex-wrap')
  })
})
