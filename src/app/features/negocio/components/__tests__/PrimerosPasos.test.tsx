// @vitest-environment jsdom
// NEG-28 — «Negocio activo: primeros pasos» (concept F74, Web PDF p. 388): the first thing in Resumen after paying,
// while the account's numbers do not exist yet (they are built each night).
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import PrimerosPasos from '../PrimerosPasos'

afterEach(cleanup)
const show = (over: Partial<Parameters<typeof PrimerosPasos>[0]> = {}) => render(
  <MemoryRouter>
    <PrimerosPasos inmId="inmAaaaa11" seats={7} used={5} free={2} invited={false} propertyCount={42} flags={{ cover: false, groups: false, slug: 'sol-del-norte' }} {...over} />
  </MemoryRouter>,
)

describe('Primeros pasos', () => {
  it('lists the five steps as drawn, one done: Negocio itself', () => {
    const { container } = show({ invited: true })
    const t = container.textContent!
    expect(screen.getByText('Primeros pasos')).toBeTruthy()
    expect(t).toContain('2 de 5 listos')
    for (const s of ['Activa Oqupa Negocio', 'Invita a tu equipo', 'Sube la portada de tu página', 'Arma tus grupos', 'Pon tu página en la tele de la oficina']) expect(t).toContain(s)
    expect(t).toContain('Hoy, con 7 lugares')
    expect(t).toContain('2 lugares libres · 5 personas ya están')
    expect(t).toContain('La ven en oqupa.com/sol-del-norte')
    expect(t).toContain('Por zona, por tipo o como trabajen')
    expect(t).toContain('Modo vitrina')
  })

  it('a new Negocio: 1 de 5 listos and a button on each of the four others, going where it is done', () => {
    show()
    expect(screen.getByText('1 de 5 listos')).toBeTruthy()
    const link = (name: string) => screen.getByRole('link', { name }).getAttribute('href')
    expect(link('Invitar')).toBe('/app/inmobiliaria/equipo')
    expect(link('Subir')).toBe('/app/pagina')
    expect(link('Crear grupo')).toBe('/app/grupos')
    expect(link('Abrir')).toBe('/inmobiliaria/inmAaaaa11/vitrina')
  })

  it('a done step says Listo instead of its button; the tele step is never ticked', () => {
    show({ invited: true, flags: { cover: true, groups: true, slug: 'sol-del-norte' } })
    expect(screen.getByText('4 de 5 listos')).toBeTruthy()
    expect(screen.getAllByText('Listo')).toHaveLength(4)
    expect(screen.queryByRole('link', { name: 'Invitar' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Abrir' })).toBeTruthy()
  })

  it('singular and plural: 1 lugar libre, 1 persona ya está; an unknown page address does not invent one', () => {
    const { container } = show({ seats: 2, used: 1, free: 1, flags: { cover: false, groups: false, slug: null } })
    expect(container.textContent).toContain('1 lugar libre · 1 persona ya está')
    expect(container.textContent).not.toContain('oqupa.com/null')
    expect(container.textContent).toContain('La ven en tu página de Oqupa')
  })

  it('the numbers card says they come tomorrow, with the count of properties', () => {
    const { container } = show()
    const card = screen.getByTestId('numeros-manana')
    expect(within(card).getByText('Aquí verás los números de toda tu cuenta')).toBeTruthy()
    expect(container.textContent).toContain('Desde mañana: cuántas veces se mostraron y abrieron tus 42 propiedades, por asesor y por grupo.')
    cleanup()
    const again = show({ propertyCount: null })
    expect(again.container.textContent).toContain('abrieron tus propiedades, por asesor y por grupo.')
  })
})
