// @vitest-environment jsdom
// The table scrolls inside its card, never the page: the card is positioned,
// so an sr-only (absolute) label inside is clipped by it. Without it, on a
// phone the whole page grew to the table's width and dialogs opened off-screen
// (found in the LST-05 renders at 390 px).
import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { DataTable } from '../DataTable'

describe('DataTable', () => {
  it('the scroll box is positioned, so nothing inside widens the page', () => {
    const { container } = render(<DataTable columns={['Propiedad']} label="Propiedades"><tr><td>x</td></tr></DataTable>)
    const box = container.firstElementChild!
    expect(box.className.split(/\s+/)).toEqual(expect.arrayContaining(['relative', 'overflow-x-auto']))
  })
})
