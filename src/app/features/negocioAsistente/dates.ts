// «8 ene» — a day and a short month in Lima time, as the Asistente screens draw dates.
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** «8 ene», in Lima time, as drawn. */
export function shortDate(ms: number): string {
  const p = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'numeric', timeZone: 'America/Lima' }).formatToParts(new Date(ms))
  const day = p.find((x) => x.type === 'day')?.value ?? ''
  const month = Number(p.find((x) => x.type === 'month')?.value ?? 0)
  return `${day} ${MONTHS[month - 1] ?? ''}`.trim()
}

