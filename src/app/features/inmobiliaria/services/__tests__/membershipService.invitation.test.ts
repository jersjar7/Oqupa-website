// COV-03 — membership.invitation as the website reads it, with NEG-15's
// fields: `moves` (everything that moves with the yes, ADR-086 #5; present
// only while the server's membershipApp is on) and the logo key. Absent, the
// invitation reads exactly as before. Names are made up.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const callable = vi.fn()
vi.mock('firebase/functions', () => ({
  getFunctions: (_app: unknown, region: string) => ({ region }),
  httpsCallable: () => callable,
}))

import { readInvitation } from '../membershipService'

const TOKEN = 'A'.repeat(43)
const base = { inmName: 'Sol del Norte', invitedBy: 'Carla Zapata', role: 'asesor', attends: true, maskedPhone: '+51 900 *** 103', expiresAt: 1, state: 'open', viewer: 'ok', memberOf: null }

beforeEach(() => callable.mockReset())

describe('readInvitation (NEG-15 fields)', () => {
  it('sends the link\'s token, never an invitation id', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', invitation: base } })
    await readInvitation('uLucia', TOKEN)
    expect(callable.mock.calls[0]![0].command).toBe('membership.invitation')
    expect(callable.mock.calls[0]![0].args).toEqual({ token: TOKEN })
  })

  it('without moves or logo: null, as before', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', invitation: base } })
    const out = await readInvitation('uLucia', TOKEN)
    expect(out.ok && out.invitation.moves).toBeNull()
    expect(out.ok && out.invitation.logoKey).toBeNull()
  })

  it('moves and the logo key are read', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', invitation: { ...base, logoKey: 'user-photos/x/1.webp', moves: { listings: 2, boosts: 1, boostUntil: 5, ownersChose: 1, requestTo: 'Casa Piura' } } } })
    const out = await readInvitation('uLucia', TOKEN)
    expect(out.ok && out.invitation.logoKey).toBe('user-photos/x/1.webp')
    expect(out.ok && out.invitation.moves).toEqual({ listings: 2, boosts: 1, ownersChose: 1, requestTo: 'Casa Piura' })
  })

  it('malformed counts read as 0, a missing request as null', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', invitation: { ...base, moves: { listings: 2, boosts: -1 } } } })
    const out = await readInvitation('uLucia', TOKEN)
    expect(out.ok && out.invitation.moves).toEqual({ listings: 2, boosts: 0, ownersChose: 0, requestTo: null })
  })

  it('a moves without a numeric listings count is no count at all — the page falls back to the general line (hostile review r2)', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', invitation: { ...base, moves: { listings: '2', boosts: 1 } } } })
    const out = await readInvitation('uLucia', TOKEN)
    expect(out.ok && out.invitation.moves).toBeNull()
  })
})
