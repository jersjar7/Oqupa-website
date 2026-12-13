// ACC-03 — the RUC checks the website makes before asking the server, and the
// public name it suggests from SUNAT's legal name.
//
// checkRuc is the server's (oqupa/functions, ACC-04 checkRuc): 11 digits;
// prefix 10, 15, 16, 17 or 20; weights 5 4 3 2 7 6 5 4 3 2 on the first ten
// digits; d = 11 - (sum % 11), 10 -> 0, 11 -> 1; d must equal the 11th digit.
// The screen asks SUNAT (lookupRuc) only for a RUC that passes it.

export type RucCheck = 'ok' | 'format' | 'prefix' | 'check_digit'

const PREFIXES = new Set(['10', '15', '16', '17', '20'])
const WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]

export function checkRuc(ruc: string): RucCheck {
  if (!/^\d{11}$/.test(ruc)) return 'format'
  if (!PREFIXES.has(ruc.slice(0, 2))) return 'prefix'
  let sum = 0
  for (let i = 0; i < 10; i++) sum += Number(ruc[i]) * (WEIGHTS[i] ?? 0)
  let d = 11 - (sum % 11)
  if (d === 10) d = 0
  else if (d === 11) d = 1
  return d === Number(ruc[10]) ? 'ok' : 'check_digit'
}

export const isValidRuc = (ruc: string): boolean => checkRuc(ruc) === 'ok'

/** What the RUC box keeps of what was typed or pasted: digits, at most 11. */
export const onlyDigits = (text: string): string => text.replace(/\D/g, '').slice(0, 11)

// A trailing company form, with or without dots and spaces between letters:
// S.A.C., SAC, S.A., S.A.A., S.R.L., SRL, E.I.R.L., EIRL, S.C.R.L.
// Longest first, so S.A.C. is not read as S.A. followed by "C.".
const FORMS = ['EIRL', 'SCRL', 'SAC', 'SAA', 'SRL', 'SA']
const formPattern = (letters: string) => letters.split('').map((l) => `${l}\\.?`).join('\\s*')
const TRAILING_FORM = new RegExp(`(?:^|[\\s,\\-]+)(?:${FORMS.map(formPattern).join('|')})\\s*$`, 'iu')

const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e'])

// A Roman numeral from II to XXXIX ("INVERSIONES NORTE II"): kept in capitals.
// A lone I, V or X is left alone (too often a plain letter).
const ROMAN_NUMERAL = /^(?=[IVX]{2,}$)X{0,3}(IX|IV|V?I{0,3})$/

function titleWord(word: string, first: boolean): string {
  const lower = word.toLocaleLowerCase('es-PE')
  if (!first && PARTICLES.has(lower)) return lower
  const upper = word.toLocaleUpperCase('es-PE')
  if (ROMAN_NUMERAL.test(upper)) return upper
  return lower.charAt(0).toLocaleUpperCase('es-PE') + lower.slice(1)
}

/**
 * The name the public could see, from SUNAT's legal name: the company form
 * dropped, spaces collapsed, Title Case with Spanish particles lower case.
 * Never for a RUC 10: that legal name is a person's own name.
 */
export function suggestPublicName(legalName: string, ruc: string): string | null {
  if (ruc.startsWith('10')) return null
  const words = legalName.replace(TRAILING_FORM, '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return null
  return words.map((w, i) => titleWord(w, i === 0)).join(' ')
}

/** SUNAT's estado ("BAJA DE OFICIO") as a sentence: "Baja de oficio". */
export function estadoSentence(estado: string): string {
  const t = estado.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-PE')
  return t ? t.charAt(0).toLocaleUpperCase('es-PE') + t.slice(1) : ''
}

/** The line under the legal name for an active RUC. */
export const standingLine = (habido: boolean): string => (habido ? 'Activo · Habido' : 'Activo · No habido')
