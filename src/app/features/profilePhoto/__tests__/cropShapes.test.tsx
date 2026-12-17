// @vitest-environment jsdom
// PRO-14 (F56–F58) — the crop window for the logo and the cover: their own
// title, hint and button; the kept rectangle in the photo's pixels; a cover
// too small says so and only offers ELEGIR OTRA or Cancelar.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

const state = vi.hoisted(() => ({ phone: false }))
vi.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => state.phone }))

import PhotoCropDialog from '../PhotoCropDialog'

afterEach(cleanup)

const photo = (w: number, h: number) => ({ url: 'blob:x', img: new Image(), size: { w, h } })
const coverWords = { title: 'Tu portada', hint: 'Arrastra para moverla. En tu página se ve así de ancha.', use: 'Usar esta portada' }

describe('PhotoCropDialog shapes', () => {
  it('the cover: its words, and Usar esta portada gives a 3:1 part of the photo', async () => {
    const onUse = vi.fn()
    render(<PhotoCropDialog photo={photo(2400, 1600)} shape="cover" words={coverWords} onUse={onUse} onOther={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Tu portada' })).toBeTruthy()
    expect(screen.getByText(coverWords.hint)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta portada' }))
    expect(onUse).toHaveBeenCalledTimes(1)
    const r = onUse.mock.calls[0]![0] as { sw: number; sh: number }
    expect(r.sw / r.sh).toBeCloseTo(3)
  })

  it('the logo: a square, with the logo words', () => {
    const onUse = vi.fn()
    render(<PhotoCropDialog photo={photo(800, 600)} shape="logo" words={{ title: 'Tu logo', hint: 'Se ve cuadrado, con las esquinas redondeadas.', use: 'Usar este logo' }} onUse={onUse} onOther={() => {}} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Usar este logo' }))
    const r = onUse.mock.calls[0]![0] as { sw: number; sh: number }
    expect(r.sw).toBeCloseTo(r.sh)
  })

  it('a refused photo: the warning, ELEGIR OTRA as the main button, Cancelar, and no way to use it', () => {
    const onOther = vi.fn()
    const onClose = vi.fn()
    render(
      <PhotoCropDialog
        photo={photo(900, 600)} shape="cover" words={coverWords} refuse warning={<p>Esta foto es pequeña</p>}
        onUse={() => {}} onOther={onOther} onClose={onClose}
      />,
    )
    expect(screen.getByText('Esta foto es pequeña')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Usar esta portada' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Elegir otra' }))
    expect(onOther).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('the profile photo is unchanged: its own words and Usar esta foto', () => {
    render(<PhotoCropDialog photo={photo(800, 600)} onUse={() => {}} onOther={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Tu foto' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Usar esta foto' })).toBeTruthy()
  })
})
