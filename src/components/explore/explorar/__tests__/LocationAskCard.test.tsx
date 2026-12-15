// @vitest-environment jsdom
// DISC-02 — our location card (w-locask): the reason, then two answers.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import LocationAskCard from '../LocationAskCard'

describe('LocationAskCard', () => {
  it('says why and that the exact point is never kept, in the concept\'s words', () => {
    render(<LocationAskCard variant="card" onYes={() => {}} onNo={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Tu ubicación exacta te pertenece' })).toBeTruthy()
    expect(screen.getByText('Para mostrarte propiedades cerca de ti.')).toBeTruthy()
    expect(screen.getByText('No guardamos ni compartimos tu ubicación exacta.')).toBeTruthy()
  })
  it('a yes, a no, and Esc as a no', () => {
    const onYes = vi.fn()
    const onNo = vi.fn()
    render(<LocationAskCard variant="sheet" onYes={onYes} onNo={onNo} />)
    fireEvent.click(screen.getByRole('button', { name: 'Sí, usar mi ubicación' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no, ver Piura' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onYes).toHaveBeenCalledTimes(1)
    expect(onNo).toHaveBeenCalledTimes(2)
  })
})
