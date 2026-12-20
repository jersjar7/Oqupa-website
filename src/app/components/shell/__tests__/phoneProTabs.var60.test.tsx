// @vitest-environment jsdom
// VAR-60 — the app's five tabs under the dashboard's pages, Tú lit (Notificaciones: none).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => false }))
vi.mock('@/app/features/publicar/publishDoor', () => ({ usePublishDoor: () => () => true }))

import { PublicBottomTabs } from '../BottomTabs'

afterEach(cleanup)
const at = (tuActive: boolean) => render(<MemoryRouter initialEntries={['/app/listings']}><PublicBottomTabs signedIn tuActive={tuActive} /></MemoryRouter>)

describe('PublicBottomTabs with tuActive', () => {
  it('lights Tú', () => {
    at(true)
    expect(screen.getByRole('link', { name: 'Tú' }).getAttribute('aria-current')).toBe('page')
  })
  it('lights nothing by default', () => {
    at(false)
    expect(screen.getByRole('link', { name: 'Tú' }).getAttribute('aria-current')).toBeNull()
  })
})
