// ONB-02 / batch A: the password rule as the concept draws it — four lines
// that tick green as she types (w-newpass, w-x-password, w-signup). The same
// rule as ADR-046 #7 (passwordRules.ts), said in four lines instead of five:
// the capital and the small letter share one.
import { PASSWORD_LOWERCASE, PASSWORD_SYMBOL, PASSWORD_UPPERCASE, missingPasswordRules } from './passwordRules'

export interface PasswordRuleLine {
  label: string
  met: (password: string) => boolean
}

export const PASSWORD_RULE_LINES: readonly PasswordRuleLine[] = [
  { label: 'Al menos 8 caracteres', met: (pw) => pw.length >= 8 },
  { label: 'Una mayúscula y una minúscula', met: (pw) => PASSWORD_UPPERCASE.test(pw) && PASSWORD_LOWERCASE.test(pw) },
  { label: 'Un número', met: (pw) => /\d/.test(pw) },
  { label: 'Un símbolo, como ! ? # o @', met: (pw) => PASSWORD_SYMBOL.test(pw) },
]

/** Whether every line is ticked — exactly when the password meets the rule. */
export function passwordRuleLinesMet(password: string): boolean {
  return missingPasswordRules(password).length === 0
}
