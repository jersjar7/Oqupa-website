// @vitest-environment jsdom
// DISC-12 — where Ayuda is reached: the footers, behind the helpCentre switch;
// the signed-in /app/ayuda sends to it once it is on.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => state.switches[n] === true,
  useCapabilitySwitchState: (n: string) => state.switches[n] === true,
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))

import Footer from '@/components/layout/Footer'
import PhoneFooter from '@/app/components/shell/PhoneFooter'
import HelpPage from '../HelpPage'

beforeEach(() => { state.switches = {} })

describe('Ayuda entry points', () => {
  it('the footers link to Ayuda only when the switch is on', () => {
    const { unmount } = render(<MemoryRouter><Footer /><PhoneFooter /></MemoryRouter>)
    expect(screen.queryAllByRole('link', { name: 'Ayuda' })).toHaveLength(0)
    unmount()
    state.switches.helpCentre = true
    render(<MemoryRouter><Footer /><PhoneFooter /></MemoryRouter>)
    const links = screen.getAllByRole('link', { name: 'Ayuda' })
    expect(links).toHaveLength(2)
    for (const l of links) expect(l.getAttribute('href')).toBe('/ayuda')
  })

  it('/app/ayuda keeps the channels while off, and sends to /ayuda once on', () => {
    const at = () => render(
      <MemoryRouter initialEntries={['/app/ayuda']}>
        <Routes>
          <Route path="/app/ayuda" element={<HelpPage />} />
          <Route path="/ayuda" element={<p>centro de ayuda</p>} />
        </Routes>
      </MemoryRouter>,
    )
    const { unmount } = at()
    expect(screen.getByRole('link', { name: /WhatsApp/ })).toBeTruthy()
    unmount()
    state.switches.helpCentre = true
    at()
    expect(screen.getByText('centro de ayuda')).toBeTruthy()
  })
})
