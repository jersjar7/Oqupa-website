// @vitest-environment jsdom
//
// UI-03, board b-w-progress: the Publicar step header, the orange PUBLICAR
// fill (ADR-043), the draft saving itself, and the footer buttons.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import FillingButton from '../FillingButton'
import StepHeader from '../StepHeader'
import DraftSaveStatus from '../DraftSaveStatus'

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: false, media: q,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    onchange: null, dispatchEvent: () => false,
  }))
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

describe('PUBLICAR fill (tone="publish")', () => {
  it('at rest is the orange button with a white label', () => {
    render(<FillingButton tone="publish" status="idle">Publicar</FillingButton>)
    const b = screen.getByRole('button', { name: 'Publicar' })
    expect(b.className).toMatch(/\bbg-primary\b/)
    expect(b.className).toMatch(/\btext-white\b/)
  })

  it('while filling, a deeper orange grows over the orange, the label stays white and clicks are ignored', () => {
    const onClick = vi.fn()
    render(<FillingButton tone="publish" status="filling" onClick={onClick}>Publicar</FillingButton>)
    const b = document.querySelector('[data-status]') as HTMLButtonElement
    expect(b.className).toMatch(/\bbg-primary\b/)
    expect(b.className).toMatch(/\btext-white\b/)
    expect(screen.getByTestId('filling-bar').className).toMatch(/color-mix\(in_srgb,var\(--color-primary\)_82%/)
    fireEvent.click(b)
    expect(onClick).not.toHaveBeenCalled()
    expect(b.textContent).not.toMatch(/%/)
  })

  it('the default (green) FillingButton is unchanged', () => {
    render(<FillingButton status="idle">Publicar</FillingButton>)
    expect(screen.getByRole('button').className).toMatch(/border-secondary/)
  })
})

describe('StepHeader', () => {
  it('says "Paso 2 de 4" and marks the steps done', () => {
    render(<StepHeader current={2} total={4} />)
    expect(screen.getByText('Paso 2 de 4')).toBeTruthy()
    const bars = document.querySelectorAll('[data-step]')
    expect(bars).toHaveLength(4)
    expect([...bars].map((b) => b.getAttribute('data-on'))).toEqual(['true', 'true', 'false', 'false'])
  })

  it('steps already done stay clickable; the current and later ones are not', () => {
    const onStep = vi.fn()
    render(<StepHeader current={3} total={4} onStep={onStep} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir al paso 1' }))
    expect(onStep).toHaveBeenCalledWith(1)
    expect(screen.queryByRole('button', { name: 'Ir al paso 3' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ir al paso 4' })).toBeNull()
  })

  it('exposes the progress to screen readers', () => {
    render(<StepHeader current={2} total={4} />)
    const pb = screen.getByRole('progressbar')
    expect(pb.getAttribute('aria-valuenow')).toBe('2')
    expect(pb.getAttribute('aria-valuemax')).toBe('4')
  })
})

describe('DraftSaveStatus', () => {
  it('says Guardando… while saving', () => {
    render(<DraftSaveStatus status="saving" />)
    expect(screen.getByText('Guardando…')).toBeTruthy()
  })

  it('Borrador guardado fades after 2 s', () => {
    render(<DraftSaveStatus status="saved" />)
    const el = screen.getByText('Borrador guardado').closest('[data-draft]')!
    expect(el.getAttribute('data-faded')).toBe('false')
    act(() => { vi.advanceTimersByTime(2000) })
    expect(el.getAttribute('data-faded')).toBe('true')
  })

  it('offline says it will save when back', () => {
    render(<DraftSaveStatus status="offline" />)
    expect(screen.getByText('Lo guardamos al volver')).toBeTruthy()
  })

  it('a failed save is alert red with Reintentar', () => {
    const onRetry = vi.fn()
    render(<DraftSaveStatus status="error" onRetry={onRetry} />)
    const line = screen.getByText(/No se pudo guardar/).closest('[data-draft]')!
    expect(line.className).toMatch(/text-error-strong/)
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('announces politely', () => {
    render(<DraftSaveStatus status="saving" />)
    expect(screen.getByRole('status')).toBeTruthy()
  })
})
