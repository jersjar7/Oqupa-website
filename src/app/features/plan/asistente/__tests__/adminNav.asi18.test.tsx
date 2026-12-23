// @vitest-environment jsdom
// ASI-18 — the menu's Asistente for an admin who is not an asesor: locked until her team holds la asistente.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import type { Team } from '@/app/features/asistenteTeam/teamService'

const state = vi.hoisted(() => ({ sell: true, active: [] as string[], ending: [] as unknown[] }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => state.sell }))
vi.mock('@/app/features/negocioAsistente/holders', () => ({ readAsistenteHolders: vi.fn(async () => state.active) }))
vi.mock('@/app/features/negocioAsistente/allocations', () => ({ readEndingHolders: vi.fn(async () => state.ending) }))

import { useAsistenteAdminNav } from '../useAsistenteAdminNav'
import { cardKind } from '../TeamAsistenteCard'

beforeEach(() => { state.sell = true; state.active = []; state.ending = [] })

describe('useAsistenteAdminNav', () => {
  it('locked when nobody holds her', async () => {
    const { result } = renderHook(() => useAsistenteAdminNav('inmAaaaa11', true))
    await waitFor(() => expect(result.current).toBe('locked'))
  })
  it('open once someone holds her (also while her end waits), only while she is running', async () => {
    state.ending = [{ uid: 'u1', endsAt: 1 }]
    const on = renderHook(() => useAsistenteAdminNav('inmAaaaa11', true))
    await waitFor(() => expect(on.result.current).toBe('open'))
    const off = renderHook(() => useAsistenteAdminNav('inmAaaaa11', false))
    await waitFor(() => expect(off.result.current).toBeNull())
  })
  it('nothing without an inmobiliaria or while she is not on sale', async () => {
    expect(renderHook(() => useAsistenteAdminNav(null, true)).result.current).toBeNull()
    state.sell = false
    expect(renderHook(() => useAsistenteAdminNav('inmAaaaa11', true)).result.current).toBeNull()
  })
})

describe('cardKind', () => {
  const t = (states: string[]) => ({ members: states.map((s) => ({ whatsapp: { state: s } })) }) as unknown as Team
  it('connect until a WhatsApp is connected, numbers after, link when the team cannot be read', () => {
    expect(cardKind(t(['not_connected', 'not_connected']))).toBe('connect')
    expect(cardKind(t(['not_connected', 'connected']))).toBe('numbers')
    expect(cardKind(null)).toBe('link')
  })
})
