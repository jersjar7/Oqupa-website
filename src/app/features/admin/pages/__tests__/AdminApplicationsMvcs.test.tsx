// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/**
 * PUB-31 — the applications page, extended (concept M9): for the Verificar
 * area, with `opsQueues` and `soyAsesor` on, an application's MVCS number
 * opens the check (the number he typed beside what the registry says). An
 * admin without Verificar sees only the number as before, and the check is
 * never asked for. The server checks the area again either way.
 */

const st = vi.hoisted(() => ({ email: 'vero@test.oqupa', ops: true as boolean | 'loading', soy: true as boolean | 'loading' }))
const getAll = vi.hoisted(() => vi.fn())
const check = vi.hoisted(() => vi.fn())

vi.mock('@/stores/authStore', () => {
  const useAuthStore = (sel?: (s: unknown) => unknown) => {
    const s = { user: { id: 'me', email: st.email } }
    return sel ? sel(s) : s
  }
  return { useAuthStore }
})
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => (n === 'opsQueues' ? st.ops : n === 'soyAsesor' ? st.soy : false),
  useCapabilitySwitch: () => false,
}))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getAllRealtorApplications: getAll } }))
vi.mock('@/app/features/access/people', async (orig) => (await import('@/app/features/equipoOqupa/__tests__/peopleMock')).peopleMock(orig as never))
vi.mock('@/app/features/equipoOqupa/mvcs/MvcsCheck', () => ({
  default: ({ caseId, variant }: { caseId: string; variant: string }) => {
    check(caseId, variant)
    return <div data-testid="check">{caseId}</div>
  },
}))

import AdminApplicationsPage from '../AdminApplicationsPage'

const APP = {
  id: 'uAna', userId: 'uAna', fullName: 'Ana Lucía Ruiz', phone: '+51999000111', email: 'ana@example.com',
  businessName: '', yearsExperience: 3, serviceZones: ['Piura'], motivation: '', experienceRange: '1to5' as const,
  mvcsNumber: '00042', worksWith: 'independent' as const, status: 'pending' as const, submittedAt: new Date(),
}

async function openAna() {
  render(<MemoryRouter><AdminApplicationsPage /></MemoryRouter>)
  fireEvent.click(await screen.findByText('Ana Lucía Ruiz'))
}

beforeEach(() => {
  getAll.mockReset().mockResolvedValue([APP])
  check.mockReset()
  st.email = 'vero@test.oqupa'
  st.ops = true
  st.soy = true
})

describe('applications page — the MVCS check', () => {
  it('Verificar: the check of his case opens inside the application, on REVISAR EL NÚMERO only', async () => {
    await openAna()
    expect(check).not.toHaveBeenCalled() // expanding asks the server nothing (no logged look)
    fireEvent.click(screen.getByRole('button', { name: 'Revisar el número' }))
    expect(screen.getByTestId('check').textContent).toBe('mvcs.check_uAna')
    expect(check).toHaveBeenCalledWith('mvcs.check_uAna', 'inline')
    expect(screen.queryByTestId('mvcs-number')).toBeNull()
  })

  it('an admin without Verificar: only the number, «por confirmar», and nothing asked of the server', async () => {
    st.email = 'ventas@test.oqupa'
    await openAna()
    expect(screen.getByTestId('mvcs-number').textContent).toMatch(/00042 · por confirmar en Verificar/)
    expect(screen.queryByTestId('check')).toBeNull()
    expect(check).not.toHaveBeenCalled()
  })

  it('a rejected application: no check (its case is closed), the number as before', async () => {
    getAll.mockResolvedValue([{ ...APP, status: 'rejected' }])
    await openAna()
    expect(screen.queryByRole('button', { name: 'Revisar el número' })).toBeNull()
    expect(screen.getByTestId('mvcs-number')).toBeDefined()
  })

  it('either switch off: as before', async () => {
    st.ops = false
    await openAna()
    expect(screen.queryByTestId('check')).toBeNull()
    expect(screen.getByTestId('mvcs-number')).toBeDefined()
  })
})
