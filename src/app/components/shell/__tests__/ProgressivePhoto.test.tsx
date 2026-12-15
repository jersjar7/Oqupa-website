// @vitest-environment jsdom
// VAR-01 — a slow network: photos come blurred, the first says so in one line,
// and the page asks for phone-sized copies.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import ProgressivePhoto, { SLOW_LINE, SLOW_PHOTO_MS } from '../ProgressivePhoto'
import { ListSkeleton, ListingSkeleton } from '../ShellSkeletons'

afterEach(() => vi.useRealTimers())

describe('ProgressivePhoto', () => {
  it('blurred until it arrives, then sharp', () => {
    render(<ProgressivePhoto photoRef="property-photos/a/1.webp" alt="Foto 1" />)
    const box = screen.getByRole('img', { name: 'Foto 1' }).parentElement!
    expect(box.getAttribute('data-photo-state')).toBe('blurred')
    expect(screen.getByRole('img', { name: 'Foto 1' }).className).toContain('blur-[18px]')
    fireEvent.load(screen.getByRole('img', { name: 'Foto 1' }))
    expect(box.getAttribute('data-photo-state')).toBe('loaded')
    expect(screen.getByRole('img', { name: 'Foto 1' }).className).toContain('blur-0')
  })

  it('the first photo says the connection is slow once it takes longer than 1.5 s', () => {
    vi.useFakeTimers()
    render(<ProgressivePhoto photoRef="property-photos/a/1.webp" alt="Foto 1" announceSlow />)
    expect(screen.queryByText(SLOW_LINE)).toBeNull()
    act(() => { vi.advanceTimersByTime(SLOW_PHOTO_MS) })
    expect(screen.getByText(SLOW_LINE)).toBeTruthy()
    fireEvent.load(screen.getByRole('img', { name: 'Foto 1' }))
    expect(screen.queryByText(SLOW_LINE)).toBeNull()
  })

  it('a quick photo never shows the line', () => {
    vi.useFakeTimers()
    render(<ProgressivePhoto photoRef="property-photos/a/1.webp" alt="Foto 1" announceSlow />)
    fireEvent.load(screen.getByRole('img', { name: 'Foto 1' }))
    act(() => { vi.advanceTimersByTime(SLOW_PHOTO_MS * 2) })
    expect(screen.queryByText(SLOW_LINE)).toBeNull()
  })

  it('a photo that fails says so in Spanish', () => {
    render(<ProgressivePhoto photoRef="property-photos/a/1.webp" alt="Foto 1" />)
    fireEvent.error(screen.getByRole('img', { name: 'Foto 1' }))
    expect(screen.getByText('No se pudo cargar la imagen')).toBeTruthy()
  })
})

describe('skeletons in place of content', () => {
  it('grey shapes only after 300 ms, never a spinner', () => {
    vi.useFakeTimers()
    const { container } = render(<><ListSkeleton /><ListingSkeleton /></>)
    expect(container.querySelector('[data-skeleton]')).toBeNull()
    act(() => { vi.advanceTimersByTime(300) })
    expect(container.querySelectorAll('[data-skeleton]').length).toBe(2)
    expect(container.querySelector('.animate-spin')).toBeNull()
    expect(screen.getAllByRole('status').length).toBe(2)
  })
})
