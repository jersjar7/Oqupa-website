// @vitest-environment jsdom
//
// UI-03, board b-w-buttons: the concept's five buttons (main green, PUBLICAR
// orange, outline, text, destructive) in their six states. The original three
// variants (primary / text / danger) keep their look and behaviour — their
// callers are not migrated in this item.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import Button from '../Button'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('concept variants — look', () => {
  it('main is green with white text, bold uppercase and tracked', () => {
    render(<Button variant="main">Enviar</Button>)
    const b = screen.getByRole('button', { name: 'Enviar' })
    expect(b.className).toMatch(/\bbg-secondary\b/)
    expect(b.className).toMatch(/\btext-white\b/)
    expect(b.className).toMatch(/\bfont-bold\b/)
    expect(b.className).toMatch(/\buppercase\b/)
    expect(b.className).toMatch(/tracking-\[1px\]/)
  })

  it('publish is orange with white text (ADR-038)', () => {
    render(<Button variant="publish">Publicar</Button>)
    const b = screen.getByRole('button', { name: 'Publicar' })
    expect(b.className).toMatch(/\bbg-primary\b/)
    expect(b.className).toMatch(/\btext-white\b/)
  })

  it('hover darkens the fill one step, pressed one more and sinks 2%', () => {
    render(<Button variant="main">Enviar</Button>)
    const b = screen.getByRole('button')
    expect(b.className).toMatch(/hover:bg-green-d\b/)
    expect(b.className).toMatch(/active:bg-\[color-mix/)
    expect(b.className).toMatch(/active:scale-\[0\.98\]/)
  })

  it('keyboard focus is a green ring with a white gap, only on focus-visible', () => {
    render(<Button variant="outline">Cancelar</Button>)
    const b = screen.getByRole('button')
    expect(b.className).toMatch(/focus-visible:ring-2\b/)
    expect(b.className).toMatch(/focus-visible:ring-secondary\b/)
    expect(b.className).toMatch(/focus-visible:ring-offset-white\b/)
    expect(b.className).not.toMatch(/(^|\s)focus:ring/)
  })

  it('uses no stock Tailwind colours and no hex', () => {
    for (const v of ['main', 'publish', 'outline', 'ghost', 'destructive'] as const) {
      const { unmount } = render(<Button variant={v}>X</Button>)
      const cls = screen.getByRole('button').className
      expect(cls).not.toMatch(/(gray|red|green|orange|slate|zinc)-\d/)
      expect(cls).not.toMatch(/#[0-9a-f]{3,6}/i)
      unmount()
    }
  })

  it('the old variants are unchanged: primary is still the green outline', () => {
    render(<Button>Guardar</Button>)
    const b = screen.getByRole('button')
    expect(b.className).toMatch(/border-secondary/)
    expect(b.className).not.toMatch(/\bbg-secondary\b/)
  })
})

describe('loading', () => {
  it('ignores clicks and is marked busy at once; the spinner appears after 300 ms', () => {
    const onClick = vi.fn()
    render(<Button variant="main" isLoading onClick={onClick}>Enviar</Button>)
    const b = screen.getByRole('button', { name: /Enviar/ })
    expect(b.getAttribute('aria-busy')).toBe('true')
    expect(b.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(b)
    expect(onClick).not.toHaveBeenCalled()
    expect(b.querySelector('[data-spinner]')).toBeNull()
    act(() => { vi.advanceTimersByTime(300) })
    expect(b.querySelector('[data-spinner]')).not.toBeNull()
  })

  it('keeps its label while loading, so the width stays', () => {
    render(<Button variant="publish" isLoading>Publicar</Button>)
    act(() => { vi.advanceTimersByTime(400) })
    expect(screen.getByRole('button').textContent).toContain('Publicar')
  })

  it('a short load never shows the spinner', () => {
    const { rerender } = render(<Button variant="main" isLoading>Enviar</Button>)
    act(() => { vi.advanceTimersByTime(200) })
    rerender(<Button variant="main">Enviar</Button>)
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.getByRole('button').querySelector('[data-spinner]')).toBeNull()
  })
})

describe('disabled', () => {
  it('is a muted fill and says what is missing in one linked line', () => {
    render(<Button variant="main" disabled reason="Escribe un mensaje">Enviar</Button>)
    const b = screen.getByRole('button', { name: 'Enviar' }) as HTMLButtonElement
    // aria-disabled, not native: it stays focusable so the reason is read.
    expect(b.getAttribute('aria-disabled')).toBe('true')
    expect(b.className).toMatch(/\bbg-surface-strong\b/)
    expect(b.className).not.toMatch(/opacity-/)
    const why = screen.getByText('Escribe un mensaje')
    expect(b.getAttribute('aria-describedby')).toBe(why.id)
  })

  it('shows no reason line while enabled', () => {
    render(<Button variant="main" reason="Escribe un mensaje">Enviar</Button>)
    expect(screen.queryByText('Escribe un mensaje')).toBeNull()
  })
})
