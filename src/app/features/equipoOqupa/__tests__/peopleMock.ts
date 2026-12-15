import { TEST_PEOPLE } from './fixtures'

/** people.ts with the invented teammates instead of the real list. */
export async function peopleMock(orig: () => Promise<typeof import('@/app/features/access/people')>) {
  const real = await orig()
  const find = (email: string | null | undefined) => TEST_PEOPLE.find((p) => p.email === email?.toLowerCase()) ?? null
  return {
    ...real,
    canAccess: (email: string | null | undefined, area: string) => !!find(email)?.access.includes(area),
    personFor: (email: string | null | undefined) => find(email),
  }
}
