// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import PhotoGridView from '../PhotoGridView'

/**
 * GAP-01 (concept A24, w-x-photogrid): «Ver las 12 fotos» opens a grid of
 * every photo first; a click on one opens it large (A11). Cerrar, the title
 * with the number of photos, and the page's Compartir / Guardar on top.
 */

const IMAGES = Array.from({ length: 12 }, (_, i) => `https://img/${i + 1}.webp`)

afterEach(() => {
  cleanup()
  document.body.style.overflow = ''
})

function renderGrid(over: Partial<Parameters<typeof PhotoGridView>[0]> = {}) {
  const props = {
    images: IMAGES,
    title: 'Casa en Los Ejidos',
    onOpen: vi.fn(),
    onClose: vi.fn(),
    actions: <><button>Compartir</button><button>Guardar</button></>,
    ...over,
  }
  render(<PhotoGridView {...props} />)
  return props
}

describe('the photo grid (w-x-photogrid)', () => {
  it('is a window named Fotos, with the title and how many photos', () => {
    renderGrid()
    const dialog = screen.getByRole('dialog', { name: 'Fotos' })
    expect(dialog.textContent).toContain('Casa en Los Ejidos · 12 fotos')
  })

  it('shows every photo, not only the first five', () => {
    renderGrid()
    expect(screen.getAllByRole('img')).toHaveLength(12)
    for (let i = 1; i <= 12; i++) expect(screen.getByRole('button', { name: `Ver la foto ${i} en grande` })).toBeTruthy()
  })

  it('the first photo is the large one, across both columns', () => {
    renderGrid()
    const first = screen.getByRole('button', { name: 'Ver la foto 1 en grande' })
    expect(first.parentElement!.className).toContain('col-span-2')
    expect(first.parentElement!.className).toContain('row-span-2')
    expect(screen.getByRole('button', { name: 'Ver la foto 2 en grande' }).parentElement!.className).not.toContain('col-span-2')
  })

  it('a click on a photo opens that photo large', () => {
    const p = renderGrid()
    fireEvent.click(screen.getByRole('button', { name: 'Ver la foto 3 en grande' }))
    expect(p.onOpen).toHaveBeenCalledWith(2)
  })

  it('each photo says «Ver grande» when pointed at', () => {
    renderGrid()
    expect(screen.getAllByText('Ver grande')).toHaveLength(12)
  })

  it('keeps the page\'s Compartir and Guardar on top', () => {
    renderGrid()
    expect(screen.getByRole('button', { name: 'Compartir' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeTruthy()
  })

  it('Cerrar and Escape close it', () => {
    const p = renderGrid()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(p.onClose).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(p.onClose).toHaveBeenCalledTimes(2)
  })

  it('Escape inside another window over the grid (Compartir) closes only that window', () => {
    const p = renderGrid()
    const other = document.createElement('dialog')
    other.setAttribute('open', '')
    const inside = document.createElement('button')
    other.appendChild(inside)
    document.body.appendChild(other)
    fireEvent.keyDown(inside, { key: 'Escape' })
    expect(p.onClose).not.toHaveBeenCalled()
    other.remove()
  })

  it('says whose photos they are on the first one, as the drawing does', () => {
    renderGrid({ credit: 'Dueño directo' })
    expect(screen.getByText('Fotos: Dueño directo')).toBeTruthy()
  })

  it('while one photo is open over it, Escape is that photo\'s, not the grid\'s', () => {
    const p = renderGrid({ paused: true })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(p.onClose).not.toHaveBeenCalled()
  })

  it('the page behind does not scroll, and scrolls again once it closes', () => {
    renderGrid()
    expect(document.body.style.overflow).toBe('hidden')
    cleanup()
    expect(document.body.style.overflow).toBe('')
  })

  it('locks the page again after the one-photo view (which unlocks on closing) goes away', () => {
    const props = { images: IMAGES, title: 'Casa', onOpen: vi.fn(), onClose: vi.fn() }
    const { rerender } = render(<PhotoGridView {...props} paused />)
    document.body.style.overflow = ''
    rerender(<PhotoGridView {...props} paused={false} />)
    expect(document.body.style.overflow).toBe('hidden')
  })

  it('one photo says «1 foto»', () => {
    renderGrid({ images: IMAGES.slice(0, 1) })
    expect(screen.getByRole('dialog', { name: 'Fotos' }).textContent).toContain('Casa en Los Ejidos · 1 foto')
  })
})
