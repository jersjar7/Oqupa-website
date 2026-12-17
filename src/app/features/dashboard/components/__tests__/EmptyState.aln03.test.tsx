// @vitest-environment jsdom
// ALN-03 — Mis propiedades with nothing published, as drawn in batch B
// (w-misprops-empty, m-w-misprops-empty), behind the webConceptAlign switch:
// the app's title «No tienes propiedades publicadas», a house, and the orange
// PUBLICAR that starts Publicar. Off: as before.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const align = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/conceptAlign', () => ({ useConceptAlign: () => align.on }))

import EmptyState from '../EmptyState'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}
const show = () => render(
  <MemoryRouter initialEntries={['/app/listings']}>
    <Routes>
      <Route path="/app/listings" element={<EmptyState />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => { align.on = true })

describe('Mis propiedades empty (w-misprops-empty)', () => {
  it('on: the drawn title, the line, and the orange PUBLICAR that opens Publicar', () => {
    show()
    expect(screen.getByRole('heading', { name: 'No tienes propiedades publicadas' }).className).toMatch(/font-serif/)
    expect(screen.queryByText('No tienes publicaciones')).toBeNull()
    expect(screen.getByText('Publica gratis tu propiedad en el mapa de Piura.')).toBeTruthy()
    const publish = screen.getByRole('button', { name: /Publicar/i })
    expect(publish.className).toMatch(/bg-primary/)
    fireEvent.click(publish)
    expect(screen.getByTestId('where').textContent).toBe('/app/listings/new')
  })
  it('off: as before', () => {
    align.on = false
    show()
    expect(screen.getByRole('heading', { name: 'No tienes publicaciones' })).toBeTruthy()
  })
})
