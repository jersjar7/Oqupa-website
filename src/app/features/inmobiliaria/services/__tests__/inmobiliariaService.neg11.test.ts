// NEG-11 — inmobiliaria.create also carries the page address and the
// districts when the form has them; without them the envelope is ACC-03's.
// Every RUC and company here is made up.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const callable = vi.fn()
vi.mock('firebase/functions', () => ({
  getFunctions: (_app: unknown, region: string) => ({ region }),
  httpsCallable: () => callable,
}))

import { createInmobiliaria } from '../inmobiliariaService'

const RUC = '20999999957'
const KEY = 'k-1234567890abcdef'

beforeEach(() => {
  callable.mockReset().mockResolvedValue({ data: { status: 'applied', inmId: 'inm1', name: 'Brisa' } })
})

describe('createInmobiliaria with the page address and districts', () => {
  it('sends slug and districts as args beside the RUC and the name', async () => {
    await createInmobiliaria({
      uid: 'me', ruc: RUC, name: ' Brisa ', idempotencyKey: KEY, slug: 'brisa', districts: ['PE200101', 'PE200104'],
    })
    expect((callable.mock.calls[0]![0] as { args: unknown }).args).toEqual({
      ruc: RUC, name: 'Brisa', slug: 'brisa', districts: ['PE200101', 'PE200104'],
    })
  })

  it('a slug_taken refusal comes back with its reason and sentence, no claim', async () => {
    callable.mockResolvedValue({
      data: {
        status: 'refused',
        refusal: { code: 'invalid', reason: 'slug_taken', message: 'Esa dirección ya está en uso. Prueba otra.' },
        claim: { name: 'x', logoKey: null, verified: false },
      },
    })
    const out = await createInmobiliaria({ uid: 'me', ruc: RUC, name: 'Brisa', idempotencyKey: KEY, slug: 'brisa', districts: ['PE200101'] })
    expect(out).toEqual({
      ok: false, thrown: false, code: 'invalid', reason: 'slug_taken',
      message: 'Esa dirección ya está en uso. Prueba otra.', claim: null,
    })
  })
})
