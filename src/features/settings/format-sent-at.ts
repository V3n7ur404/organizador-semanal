const WEEKDAY = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' })
const DAY_MONTH = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' })
const TIME = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export function formatSentAt(iso: string): string | null {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const weekday = WEEKDAY.format(date).replace('-feira', '')
  const capitalized = weekday.charAt(0).toUpperCase() + weekday.slice(1)
  return `${capitalized}, ${DAY_MONTH.format(date)}, às ${TIME.format(date)}`
}
