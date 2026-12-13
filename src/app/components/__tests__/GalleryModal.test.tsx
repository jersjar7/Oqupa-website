// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import GalleryModal from '../GalleryModal'

const IMAGES = ['a.webp', 'b.webp', 'c.webp']

describe('Fotos a pantalla completa (DISC-04, w-x-gallery)', () => {
  it('says which photo of how many, in words', () => {
    render(<GalleryModal images={IMAGES} startIndex={1} onClose={() => {}} />)
    expect(screen.getByText('2 de 3')).toBeTruthy()
  })

  it('arrows, keys and the thumbnails move between photos', () => {
    render(<GalleryModal images={IMAGES} startIndex={0} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente imagen' }))
    expect(screen.getByText('2 de 3')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'ArrowRight' })
    expect(screen.getByText('3 de 3')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'ArrowLeft' })
    expect(screen.getByText('2 de 3')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver foto 1' }))
    expect(screen.getByText('1 de 3')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ver foto 1' }).getAttribute('aria-current')).toBe('true')
  })

  it('Cerrar and Escape close it', () => {
    const onClose = vi.fn()
    render(<GalleryModal images={IMAGES} startIndex={0} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('shows the page’s own actions (Compartir, Guardar) in its top bar', () => {
    render(<GalleryModal images={IMAGES} startIndex={0} onClose={() => {}} actions={<button>Compartir</button>} />)
    expect(screen.getByRole('button', { name: 'Compartir' })).toBeTruthy()
  })

  it('one photo: no arrows, no thumbnails', () => {
    render(<GalleryModal images={['a.webp']} startIndex={0} onClose={() => {}} />)
    expect(screen.queryByRole('button', { name: 'Siguiente imagen' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ver foto 1' })).toBeNull()
    expect(screen.getByText('1 de 1')).toBeTruthy()
  })
})
