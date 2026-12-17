import { CircleCheck, Circle } from 'lucide-react'
import { PASSWORD_RULE_LINES } from '@/lib/passwordRuleLines'

/**
 * ONB-02 / batch A: the password rule as four lines that tick green as she
 * types (w-newpass, w-x-password). Always shown, so she sees what is asked
 * before typing.
 */
export default function PasswordRuleList({ password }: { password: string }) {
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Tu contraseña necesita">
      {PASSWORD_RULE_LINES.map(({ label, met }) => {
        const ok = met(password)
        return (
          <li
            key={label}
            data-met={ok ? '' : undefined}
            className={`flex items-center gap-2 font-sans text-sm leading-5 ${ok ? 'text-green-d' : 'text-ink'}`}
          >
            {ok ? (
              <CircleCheck className="h-[17px] w-[17px] shrink-0 text-secondary" strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <Circle className="h-[17px] w-[17px] shrink-0 text-ink-secondary" strokeWidth={2} aria-hidden="true" />
            )}
            {label}
          </li>
        )
      })}
    </ul>
  )
}
