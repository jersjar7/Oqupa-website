// @vitest-environment jsdom
// The privacy page names the delete button the way both apps label it:
// "Eliminar cuenta" in Mi perfil (copy fixes 2026-12-10).
import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import PrivacyPage from '../PrivacyPage'

describe('PrivacyPage — deleting the account', () => {
  it('names the button "Eliminar cuenta", as on screen', () => {
    const { container } = render(<MemoryRouter><PrivacyPage /></MemoryRouter>)
    const text = container.textContent!.replace(/\s+/g, ' ')
    expect(text).toContain('selecciona la opción "Eliminar cuenta"')
    expect(text).not.toContain('selecciona la opción "Eliminar mi cuenta"')
  })
})
