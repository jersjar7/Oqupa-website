// @vitest-environment jsdom
//
// UI-03b photo drop zone (board b-w-dropzone): adding photos in Publicar on
// the web — drag them in or choose them, up to 20.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import PhotoDropZone, { splitPhotoFiles, PHOTO_MAX } from '../PhotoDropZone'
import PhotoTile, { PhotoSlot, PhotoDuplicateNotice } from '../PhotoTile'
import PhotoGrid, { type GridPhoto } from '../PhotoGrid'

afterEach(cleanup)

const file = (name: string, type: string) => new File(['x'], name, { type })
const jpg = file('casa.jpg', 'image/jpeg')
const png = file('sala.png', 'image/png')
const heic = file('IMG_0001.HEIC', '') // Safari often gives HEIC no type
const pdf = file('plano.pdf', 'application/pdf')

function drop(target: Element, files: File[]) {
  fireEvent.drop(target, { dataTransfer: { files, types: ['Files'] } })
}

describe('splitPhotoFiles', () => {
  it('keeps JPG, PNG and HEIC (by type or by name) and refuses the rest', () => {
    const r = splitPhotoFiles([jpg, pdf, heic, png], 20)
    expect(r.accepted).toEqual([jpg, heic, png])
    expect(r.rejected).toEqual([pdf])
    expect(r.overLimit).toBe(0)
  })
  it('never goes past the room left', () => {
    const r = splitPhotoFiles([jpg, png, heic], 2)
    expect(r.accepted).toEqual([jpg, png])
    expect(r.overLimit).toBe(1)
  })
  it('the maximum is 20', () => {
    expect(PHOTO_MAX).toBe(20)
  })
})

describe('PhotoDropZone', () => {
  it('idle: one button that says what to do and opens the file chooser', () => {
    render(<PhotoDropZone count={0} onFiles={vi.fn()} />)
    const zone = screen.getByRole('button', { name: /Arrastra fotos o elígelas/ })
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    expect(input.multiple).toBe(true)
    expect(input.accept).toMatch(/image\/jpeg/)
    expect(input.accept).toMatch(/heic/)
    const click = vi.spyOn(input, 'click')
    fireEvent.click(zone)
    expect(click).toHaveBeenCalled()
  })

  it('choosing files hands over the photos', () => {
    const onFiles = vi.fn()
    render(<PhotoDropZone count={0} onFiles={onFiles} />)
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [jpg, png] } })
    expect(onFiles).toHaveBeenCalledWith([jpg, png])
  })

  it('dragging files over the page highlights the zone: "Suelta para agregar"', () => {
    render(<PhotoDropZone count={0} onFiles={vi.fn()} />)
    act(() => { fireEvent.dragEnter(window, { dataTransfer: { types: ['Files'] } }) })
    expect(screen.getByTestId('photo-drop-zone').getAttribute('data-state')).toBe('dragging')
    expect(screen.getByText('Suelta para agregar')).toBeTruthy()
    act(() => { fireEvent.dragLeave(window, { dataTransfer: { types: ['Files'] } }) })
    expect(screen.getByTestId('photo-drop-zone').getAttribute('data-state')).toBe('idle')
  })

  it('a wrong file is refused with the reason; the photos with it are still added', () => {
    const onFiles = vi.fn()
    render(<PhotoDropZone count={0} onFiles={onFiles} />)
    drop(screen.getByTestId('photo-drop-zone'), [pdf, jpg])
    expect(onFiles).toHaveBeenCalledWith([jpg])
    expect(screen.getByTestId('photo-drop-zone').getAttribute('data-state')).toBe('wrong')
    expect(screen.getByTestId('photo-drop-zone').textContent).toBe('Solo fotos JPG, PNG o HEIC')
    // read out to screen readers
    expect(screen.getByRole('status').textContent).toMatch(/Solo fotos JPG, PNG o HEIC/)
  })

  it('only wrong files: nothing is handed over', () => {
    const onFiles = vi.fn()
    render(<PhotoDropZone count={0} onFiles={onFiles} />)
    drop(screen.getByTestId('photo-drop-zone'), [pdf])
    expect(onFiles).not.toHaveBeenCalled()
  })

  it('full at 20: a quiet box, no button, says how to add another', () => {
    render(<PhotoDropZone count={20} onFiles={vi.fn()} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Máximo 20 fotos')).toBeTruthy()
    expect(screen.getByText('Quita una para agregar otra.')).toBeTruthy()
  })

  it('takes only the room left (18 + 3 → 2)', () => {
    const onFiles = vi.fn()
    render(<PhotoDropZone count={18} onFiles={onFiles} />)
    drop(screen.getByTestId('photo-drop-zone'), [jpg, png, heic])
    expect(onFiles).toHaveBeenCalledWith([jpg, png])
  })

  it('demo states draw hover, dragging and wrong', () => {
    const { rerender } = render(<PhotoDropZone count={0} onFiles={vi.fn()} demo="hover" />)
    expect(screen.getByTestId('photo-drop-zone').getAttribute('data-state')).toBe('hover')
    rerender(<PhotoDropZone count={0} onFiles={vi.fn()} demo="wrong" />)
    expect(screen.getByTestId('photo-drop-zone').textContent).toBe('Solo fotos JPG, PNG o HEIC')
  })
})

describe('PhotoTile', () => {
  it('a ready photo: Enter makes it the cover, ← → move it, × removes it', () => {
    const onMakeCover = vi.fn()
    const onMove = vi.fn()
    const onRemove = vi.fn()
    render(<PhotoTile src="a.jpg" index={2} total={5} status="ready" onMakeCover={onMakeCover} onMove={onMove} onRemove={onRemove} />)
    const photo = screen.getByRole('button', { name: /Foto 3 de 5/ })
    fireEvent.click(photo)
    expect(onMakeCover).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(photo, { key: 'ArrowRight' })
    expect(onMove).toHaveBeenLastCalledWith(1)
    fireEvent.keyDown(photo, { key: 'ArrowLeft' })
    expect(onMove).toHaveBeenLastCalledWith(-1)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar foto 3' }))
    expect(onRemove).toHaveBeenCalled()
  })

  it('hover shows "Hacer portada"; the cover says Portada instead', () => {
    const { rerender } = render(<PhotoTile src="a.jpg" index={2} total={5} status="ready" demo="hover" />)
    expect(screen.getByText('Hacer portada')).toBeTruthy()
    rerender(<PhotoTile src="a.jpg" index={0} total={5} status="ready" />)
    expect(screen.getByText('Portada')).toBeTruthy()
    expect(screen.queryByText('Hacer portada')).toBeNull()
  })

  it('uploading: a ring with the progress, read out as a progress bar', () => {
    render(<PhotoTile src="a.jpg" index={0} total={1} status="uploading" progress={0.45} />)
    const bar = screen.getByRole('progressbar', { name: 'Subiendo foto 1' })
    expect(bar.getAttribute('aria-valuenow')).toBe('45')
  })

  it('failed: red, stays in place, Reintentar retries', () => {
    const onRetry = vi.fn()
    render(<PhotoTile src="a.jpg" index={1} total={3} status="failed" onRetry={onRetry} />)
    const retry = screen.getByRole('button', { name: /Reintentar/ })
    expect(retry.className).toMatch(/bg-error\/70/)
    fireEvent.click(retry)
    expect(onRetry).toHaveBeenCalled()
  })

  it('moving is drawn tilted and lifted; the slot is the green outline', () => {
    const { container } = render(<><PhotoTile src="a.jpg" index={0} total={2} status="ready" demo="moving" /><PhotoSlot /></>)
    expect(container.querySelector('[data-moving]')).toBeTruthy()
    expect(screen.getByTestId('photo-slot').className).toMatch(/inset-ring-secondary/)
  })

  it('a photo used in another listing: amber outline and the sentence', () => {
    render(<PhotoDuplicateNotice src="a.jpg" />)
    expect(screen.getByText('Esta foto ya está en otra propiedad tuya.')).toBeTruthy()
    expect(screen.getByTestId('photo-duplicate').className).toMatch(/ring-boost/)
  })
})

describe('PhotoGrid', () => {
  const photos: GridPhoto[] = [
    { id: 'a', src: 'a.jpg', status: 'ready' },
    { id: 'b', src: 'b.jpg', status: 'ready' },
    { id: 'c', src: 'c.jpg', status: 'failed' },
  ]

  it('clicking a photo makes it the cover (moves it first)', () => {
    const onChange = vi.fn()
    render(<PhotoGrid photos={photos} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /Foto 2 de 3/ }))
    expect(onChange.mock.calls[0]![0].map((p: GridPhoto) => p.id)).toEqual(['b', 'a', 'c'])
  })

  it('→ moves a photo one place and ← back; the ends do nothing', () => {
    const onChange = vi.fn()
    render(<PhotoGrid photos={photos} onChange={onChange} />)
    fireEvent.keyDown(screen.getByRole('button', { name: /Foto 1 de 3/ }), { key: 'ArrowRight' })
    expect(onChange.mock.calls[0]![0].map((p: GridPhoto) => p.id)).toEqual(['b', 'a', 'c'])
    fireEvent.keyDown(screen.getByRole('button', { name: /Foto 1 de 3/ }), { key: 'ArrowLeft' })
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('× hands the removed photo and its place to the caller (for Deshacer)', () => {
    const onChange = vi.fn()
    const onRemoved = vi.fn()
    render(<PhotoGrid photos={photos} onChange={onChange} onRemoved={onRemoved} />)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar foto 2' }))
    expect(onChange.mock.calls[0]![0].map((p: GridPhoto) => p.id)).toEqual(['a', 'c'])
    expect(onRemoved).toHaveBeenCalledWith(photos[1], 1)
  })

  it('Reintentar on a failed photo goes to the caller', () => {
    const onRetry = vi.fn()
    render(<PhotoGrid photos={photos} onChange={vi.fn()} onRetry={onRetry} />)
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/ }))
    expect(onRetry).toHaveBeenCalledWith('c')
  })
})
