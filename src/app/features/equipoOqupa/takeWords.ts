import { personFor } from '@/app/features/access/people'
import type { TakeOutcome } from './opsApi'

const nameOf = (email: string | null | undefined) => (email ? personFor(email)?.name ?? email : 'otra persona')

/**
 * What the screen says after TOMAR. `first` is set when someone else got
 * there first (two people at once): the row then shows them as the holder.
 */
export function takeResult(out: TakeOutcome): { kind: 'done' | 'error'; message: string; first?: string } {
  switch (out.status) {
    case 'taken':
      return { kind: 'done', message: out.from ? `Tomaste el caso de ${nameOf(out.from)}. Se le avisa.` : 'Tomaste el caso.' }
    case 'already-yours':
      return { kind: 'done', message: 'Ya tienes este caso.' }
    case 'held':
      return { kind: 'error', message: `${nameOf(out.holder)} lo tomó un momento antes.`, first: out.holder }
    case 'stale':
      return { kind: 'error', message: `${nameOf(out.holder)} lo tomó mientras mirabas.`, first: out.holder }
    case 'closed':
      return { kind: 'error', message: 'Este caso ya se cerró.' }
    case 'own-case':
      return { kind: 'error', message: 'Este caso es sobre ti: lo decide otra persona del área.' }
  }
}
