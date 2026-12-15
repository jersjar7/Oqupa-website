import Avatar from '@/app/components/ui/Avatar'
import { profilePhoto } from '@/lib/imageUrl'
import type { TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
import { heirRole } from './heirWords'

/** "SN" for Sol del Norte: the inmobiliaria's mark beside the question. */
const initials = (name: string) => {
  const words = name.split(/\s+/).filter(Boolean)
  // "del", "de", "la" are not part of the mark ("Sol del Norte" → "SN").
  const named = words.filter((w) => /^\p{Lu}/u.test(w))
  return (named.length ? named : words).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('')
}

/**
 * ACC-12 (concept web I9) — "Eres la titular de Sol del Norte · Elige quién la
 * recibe": one card per member, administradores first; the one chosen has a
 * green ring. Radio semantics so a keyboard and a screen reader move through it.
 */
export default function HeirStep({
  inmName, choices, heirUid, onPick, disabled,
}: {
  inmName: string
  choices: TeamMember[]
  heirUid: string | null
  onPick: (uid: string) => void
  disabled?: boolean
}) {
  return (
    <div className="mt-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-secondary font-sans text-xs font-medium text-white">
          {initials(inmName)}
        </span>
        <div className="min-w-0">
          <p id="heir-question" className="font-sans text-[15px] font-medium leading-[21px] text-ink">Eres titular de {inmName}</p>
          <p className="font-sans text-sm leading-5 text-ink-secondary">Elige quién la recibe.</p>
        </div>
      </div>
      <div role="radiogroup" aria-labelledby="heir-question" className="mt-3 grid gap-2 sm:grid-cols-2">
        {choices.map((m) => {
          const on = m.uid === heirUid
          return (
            <button
              key={m.uid}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              onClick={() => onPick(m.uid)}
              className={`flex min-h-[56px] items-center gap-3 rounded-xl border bg-white px-3 py-2 text-left transition-colors disabled:opacity-60 ${
                on ? 'border-secondary ring-1 ring-secondary' : 'border-border hover:border-ink-secondary'
              }`}
            >
              <span aria-hidden="true" className={`flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full border-[1.5px] ${on ? 'border-secondary' : 'border-ink-secondary'}`}>
                {on && <span className="h-2.5 w-2.5 rounded-full bg-secondary" />}
              </span>
              <Avatar name={m.name} photoUrl={m.photoKey ? profilePhoto(m.photoKey) : undefined} size={32} />
              <span className="min-w-0">
                <span className="block truncate font-sans text-[15px] font-medium leading-5 text-ink">{m.name}</span>
                <span className="block truncate font-sans text-sm leading-5 text-ink-secondary">{heirRole(m)}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
