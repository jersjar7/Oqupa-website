// @vitest-environment jsdom
// The privacy page tells owners about the larger private photo copy (ADR-115). Jerson's own words, 2026-12-25.
import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import PrivacyPage from '../PrivacyPage'

describe('PrivacyPage — the larger photo copy', () => {
  it('says what is kept, what for, and when it is deleted', () => {
    const { container } = render(<MemoryRouter><PrivacyPage /></MemoryRouter>)
    const text = container.textContent!.replace(/\s+/g, ' ')
    expect(text).toContain('Guardamos una copia privada de mayor calidad de las fotos de tu publicación, solo para crear videos en Estudio IA cuando el usuario dueño lo requiera. Se elimina cuando borras la foto o la publicación.')
  })
})
