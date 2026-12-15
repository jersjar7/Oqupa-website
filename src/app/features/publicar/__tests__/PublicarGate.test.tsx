// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const state = vi.hoisted(() => ({ value: false as boolean | 'loading' }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => state.value }))
import { OldWizardGate, PublicarGate } from '../PublicarGate'

function at(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/publicar" element={<PublicarGate><div>nuevo</div></PublicarGate>} />
        <Route path="/app/listings/new" element={<OldWizardGate><div>antiguo</div></OldWizardGate>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('the publishWizard switch', () => {
  it('off (production): /publicar sends to the older wizard', () => {
    state.value = false
    at('/publicar')
    expect(screen.getByText('antiguo')).toBeTruthy()
  })
  it('on: the older address sends to /publicar', () => {
    state.value = true
    at('/app/listings/new')
    expect(screen.getByText('nuevo')).toBeTruthy()
  })
  it('nothing moves while the switch is being read', () => {
    state.value = 'loading'
    const { container } = at('/publicar')
    expect(container.textContent).toBe('')
  })
})
