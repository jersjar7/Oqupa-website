// @vitest-environment jsdom
// ACT-CO — the names beside each edit come from every active member: admins and
// the titular as well as asesores (QA 2026-12-23: an admin's edit read «Un asesor»).
import { describe, it, expect, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const m = (uid: string, name: string, role: 'admin' | 'asesor', titular = false) => ({
  uid, name, photoKey: null, role, attends: true, titular, defaultAssignee: false,
})
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({
  readTeam: async () => ({ ok: true, team: { members: [m('carla', 'Carla Quispe', 'admin', true), m('rosa', 'Rosa Vega', 'admin'), m('jorge', 'Jorge Morales', 'asesor')] } }),
  readTeamList: async () => ({ ok: true, members: [] }),
}))
vi.mock('../companyActivityService', () => ({ fetchMyCompanyActivity: vi.fn(), fetchTeamCompanyActivity: vi.fn() }))

import { useTeamPeople } from '../useCompanyActivity'

describe('useTeamPeople', () => {
  it('names the titular, every admin and every asesor', async () => {
    const qc = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useTeamPeople('inmA', true), { wrapper })
    await waitFor(() => expect(result.current.data).toBeTruthy())
    expect(Object.keys(result.current.data!).sort()).toEqual(['carla', 'jorge', 'rosa'])
    expect(result.current.data!.rosa!.name).toBe('Rosa Vega')
  })
})
