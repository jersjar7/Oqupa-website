// @vitest-environment jsdom
//
// UI-03b photo drop zone (board b-w-dropzone): adding photos in Publicar on
// the web — drag them in or choose them, up to 20. Which photos are usable
// and the words for the rest are live Publicar's (photoIntake.ts).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'
import PhotoDropZone, { photoDropNotice, PHOTO_MAX } from '../PhotoDropZone'
import PhotoTile, { PhotoSlot, PhotoDuplicateNotice } from '../PhotoTile'
import PhotoGrid, { MOUSE_DRAG, TOUCH_DRAG, type GridPhoto } from '../PhotoGrid'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const file = (name: string, type: string) => new File(['x'], name, { type })
const jpg = file('casa.jpg', 'image/jpeg')
const png = file('sala.png', 'image/png')
const heic = file('IMG_0001.HEIC', 'image/heic')
const pdf = file('plano.pdf', 'application/pdf')

function drop(target: Element | Window, files: File[]) {
  const ev = new Event('drop', { bubbles: true, cancelable: true })
  Object.defineProperty(ev, 'dataTransfer', { value: { files, types: ['Files'] } })
  act(() => { target.dispatchEvent(ev) })
  return ev
}

describe('photoDropNotice', () => {
  it('the maximum is 50', () => {
    expect(PHOTO_MAX).toBe(50)
  })
  it('uses live Publicar\'s words for a photo that cannot be used', () => {
    expect(photoDropNotice({ chosen: 2, unusable: 1, room: 20, max: 50 })).toBe('1 foto no se puede usar y no la agregamos. Elige otra foto.')
  })
  it('over the limit: live Publicar\'s sentence only', () => {
    expect(photoDropNotice({ chosen: 3, unusable: 0, room: 2, max: 50 })).toBe('Solo cabían 2 fotos más; agregamos las primeras 2.')
    expect(photoDropNotice({ chosen: 5, unusable: 0, room: 1, max: 50 })).toBe('Solo cabía 1 foto más; agregamos la primera.')
  })
  it('nothing to say when every photo went in', () => {
    expect(photoDropNotice({ chosen: 2, unusable: 0, room: 20, max: 50 })).toBeNull()
  })
})

describe('PhotoDropZone', () => {
  it('idle: one button that says what to do and opens the file chooser (any image, like live Publicar)', () => {
    render(<PhotoDropZone count={0} onFiles={vi.fn()} />)
    const zone = screen.getByRole('button', { name: /Arrastra fotos o elígelas/ })
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    expect(input.multiple).toBe(true)
    expect(input.accept).toBe('image/*')
    const click = vi.spyOn(input, 'click')
    fireEvent.click(zone)
    expect(click).toHaveBeenCalled()
  })

  it('choosing files hands over the photos', async () => {
    const onFiles = vi.fn()
    render(<PhotoDropZone count={0} onFiles={onFiles} />)
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [jpg, png] } })
    await waitFor(() => expect(onFiles).toHaveBeenCalledWith([jpg, png]))
  })

  it('dragging files over the page highlights the zone: "Suelta para agregar"', () => {
    render(<PhotoDropZone count={0} onFiles={vi.fn()} />)
    act(() => { fireEvent.dragEnter(window, { dataTransfer: { types: ['Files'] } }) })
    expect(screen.getByTestId('photo-drop-zone').getAttribute('data-state')).toBe('dragging')
    expect(screen.getByText('Suelta para agregar')).toBeTruthy()
    act(() => { fireEvent.dragLeave(window, { dataTransfer: { types: ['Files'] } }) })
    expect(screen.getByTestId('photo-drop-zone').getAttribute('data-state')).toBe('idle')
  })

  it('a file that cannot be used is refused in live Publicar\'s words; the photo with it is added', async () => {
    const onFiles = vi.fn()
    render(<PhotoDropZone count={0} onFiles={onFiles} />)
    drop(screen.getByTestId('photo-drop-zone'), [pdf, jpg])
    await waitFor(() => expect(onFiles).toHaveBeenCalledWith([jpg]))
    expect(screen.getByTestId('photo-drop-zone').getAttribute('data-state')).toBe('wrong')
    expect(screen.getByRole('status').textContent).toBe('1 foto no se puede usar y no la agregamos. Elige otra foto.')
  })

  it('HEIC: added where this browser can open it, refused where it cannot', async () => {
    const onFiles = vi.fn()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close() {} })))
    render(<PhotoDropZone count={0} onFiles={onFiles} />)
    drop(screen.getByTestId('photo-drop-zone'), [heic])
    await waitFor(() => expect(onFiles).toHaveBeenCalledWith([heic]))
    cleanup()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('no') }))
    const onFiles2 = vi.fn()
    render(<PhotoDropZone count={0} onFiles={onFiles2} />)
    drop(screen.getByTestId('photo-drop-zone'), [heic])
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Esta foto no se puede usar. Elige otra foto.'))
    expect(onFiles2).not.toHaveBeenCalled()
  })

  it('full at 50: a quiet box, no button, says how to add another', () => {
    render(<PhotoDropZone count={50} onFiles={vi.fn()} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Máximo 50 fotos')).toBeTruthy()
    expect(screen.getByText('Quita una para agregar otra.')).toBeTruthy()
  })

  it('full: a file dropped on the page is still caught, so the browser never opens it', () => {
    const onFiles = vi.fn()
    render(<PhotoDropZone count={50} onFiles={onFiles} />)
    const over = new Event('dragover', { bubbles: true, cancelable: true })
    Object.defineProperty(over, 'dataTransfer', { value: { types: ['Files'] } })
    act(() => { window.dispatchEvent(over) })
    expect(over.defaultPrevented).toBe(true)
    expect(drop(window, [jpg]).defaultPrevented).toBe(true)
    expect(onFiles).not.toHaveBeenCalled()
  })

  it('takes only the room left (18 + 3 → 2) and says so in live Publicar\'s words', async () => {
    const onFiles = vi.fn()
    render(<PhotoDropZone count={48} onFiles={onFiles} />)
    drop(screen.getByTestId('photo-drop-zone'), [jpg, png, file('c.jpg', 'image/jpeg')])
    await waitFor(() => expect(onFiles).toHaveBeenCalledWith([jpg, png]))
    expect(screen.getByRole('status').textContent).toBe('Solo cabían 2 fotos más; agregamos las primeras 2.')
  })

  it('the message clears when the photo count changes after it (a photo removed or added)', async () => {
    const onFiles = vi.fn()
    const { rerender } = render(<PhotoDropZone count={5} onFiles={onFiles} />)
    drop(screen.getByTestId('photo-drop-zone'), [pdf, jpg])
    await waitFor(() => expect(onFiles).toHaveBeenCalledWith([jpg]))
    rerender(<PhotoDropZone count={6} onFiles={onFiles} />) // the photo just added
    expect(screen.getByRole('status').textContent).toBe('1 foto no se puede usar y no la agregamos. Elige otra foto.')
    rerender(<PhotoDropZone count={5} onFiles={onFiles} />) // then one removed
    expect(screen.getByRole('status').textContent).toBe('')
    expect(screen.getByTestId('photo-drop-zone').getAttribute('data-state')).toBe('idle')
  })

  it('demo states draw hover, dragging and wrong', () => {
    const { rerender } = render(<PhotoDropZone count={0} onFiles={vi.fn()} demo="hover" />)
    expect(screen.getByTestId('photo-drop-zone').getAttribute('data-state')).toBe('hover')
    rerender(<PhotoDropZone count={0} onFiles={vi.fn()} demo="wrong" />)
    expect(screen.getByTestId('photo-drop-zone').getAttribute('data-state')).toBe('wrong')
    expect(screen.getByRole('status').textContent).toBe('1 foto no se puede usar y no la agregamos. Elige otra foto.')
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

  it('failed: red, stays in place, Reintentar retries, × still removes it', () => {
    const onRetry = vi.fn()
    const onRemove = vi.fn()
    render(<PhotoTile src="a.jpg" index={1} total={3} status="failed" onRetry={onRetry} onRemove={onRemove} />)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar foto 2' }))
    expect(onRemove).toHaveBeenCalled()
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

  it('× only when the caller can remove: ready and failed tiles without onRemove have none', () => {
    render(<><PhotoTile src="a.jpg" index={1} total={3} status="ready" /><PhotoTile src="b.jpg" index={2} total={3} status="failed" onRetry={vi.fn()} /></>)
    expect(screen.queryByRole('button', { name: /Quitar foto/ })).toBeNull()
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

  it('a finger picks a photo up by press-and-hold, so a swipe still scrolls (Jerson 2026-12-23)', () => {
    expect(TOUCH_DRAG).toEqual({ delay: 200, tolerance: 5 })
    expect(MOUSE_DRAG).toEqual({ distance: 6 })
  })

  it('photos show a grab cursor, so dragging is discoverable', () => {
    render(<PhotoGrid photos={photos} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Foto 1 de 3/ }).className).toContain('cursor-grab')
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
