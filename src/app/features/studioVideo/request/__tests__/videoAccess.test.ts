import { describe, expect, it, vi } from 'vitest'

vi.mock('@/stores/authStore', () => ({ useAuthStore: () => null }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => false }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ ctx: null, settled: true }) }))

import { accountFor } from '../videoAccess'
import { REQUEST_ID, packageFor } from '../videoReturn'

describe('accountFor', () => {
  it('her own account, or the inmobiliaria of an active member in any role', () => {
    expect(accountFor('u1', { kind: 'person' }, true)).toEqual({ accountKey: 'u1', company: null })
    expect(accountFor('u1', null, true)).toEqual({ accountKey: 'u1', company: null })
    expect(accountFor('u1', { kind: 'member', inmId: 'X9', inmName: 'Sol', role: 'asesor', logoKey: null }, true)).toEqual({ accountKey: 'inm_X9', company: { inmId: 'X9', inmName: 'Sol', logoKey: null, role: 'asesor' } })
  })
  it('waits while her account is read, and refuses nobody signed in', () => {
    expect(accountFor('u1', null, false)).toBe('wait')
    expect(accountFor(null, null, true)).toBeNull()
  })
})

describe('the way back from Comprar créditos', () => {
  const pk = [{ id: 'a', credits: 20 }, { id: 'b', credits: 60 }, { id: 'c', credits: 150 }]
  it('picks the smallest package that covers the shortfall, else the biggest, else leaves the default', () => {
    expect(packageFor(pk, 4)?.id).toBe('a')
    expect(packageFor(pk, 25)?.id).toBe('b')
    expect(packageFor(pk, 999)?.id).toBe('c')
    expect(packageFor(pk, null)).toBeNull()
  })
  it('only plain ids are accepted from the address', () => {
    expect(REQUEST_ID.test('vr_abc-1')).toBe(true)
    expect(REQUEST_ID.test('../x')).toBe(false)
  })
})
