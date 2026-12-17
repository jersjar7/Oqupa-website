// @vitest-environment jsdom
// Batch 4 (L78 m-w-negocio) — on a phone the website has no side menu: Tú →
// the inmobiliaria's row → this list, with every business page of the side
// menu in the same order; a lock where the plan ended.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, within, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Folder, Home } from 'lucide-react'

import NegocioMenuList from '../../components/NegocioMenuList'

afterEach(cleanup)

const items = [
  { id: 'resumen', label: 'Resumen', to: '/app', icon: Home },
  { id: 'grupos', label: 'Grupos', to: '/app/grupos', icon: Folder, locked: true },
]

describe('NegocioMenuList (L78)', () => {
  it('back to Tú, who she is, and each page as a row, in order', () => {
    render(<MemoryRouter><NegocioMenuList name="Sol del Norte" line="Administrador · Oqupa Negocio" items={items} /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Tú' }).getAttribute('href')).toBe('/app/profile')
    expect(screen.getByRole('heading', { name: 'Sol del Norte' })).toBeTruthy()
    expect(screen.getByText('Administrador · Oqupa Negocio')).toBeTruthy()
    const list = screen.getByRole('list', { name: 'Sol del Norte' })
    const links = within(list).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/app', '/app/grupos'])
    expect(links[0]!.textContent).toBe('Resumen')
    expect(links[1]!.getAttribute('aria-label')).toBe('Grupos (en pausa)')
  })
})
