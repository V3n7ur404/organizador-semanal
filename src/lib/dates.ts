export type ISODate = string

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const DAY_MS = 24 * 60 * 60 * 1000
const NO_BREAK_SPACE = ' '
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

function pad(value: number, size: number) {
  return String(value).padStart(size, '0')
}

function toISO(date: Date): ISODate {
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}`
}

function parseISO(value: ISODate): Date | null {
  const match = ISO_DATE_PATTERN.exec(value)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return toISO(date) === value ? date : null
}

function requireDate(value: ISODate): Date {
  const date = parseISO(value)
  if (!date) throw new RangeError(`Data inválida: ${value}`)
  return date
}

export function isISODate(value: string): boolean {
  return parseISO(value) !== null
}

export function todayISO(): ISODate {
  const now = new Date()
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`
}

export function addDays(value: ISODate, amount: number): ISODate {
  const date = requireDate(value)
  date.setUTCDate(date.getUTCDate() + amount)
  return toISO(date)
}

export function formatDayLong(value: ISODate): string {
  return WEEKDAYS[requireDate(value).getUTCDay()]
}

export function formatDayShort(value: ISODate): string {
  const date = requireDate(value)
  return `${date.getUTCDate()}${NO_BREAK_SPACE}${MONTHS[date.getUTCMonth()]}`
}

export function formatDayMonth(value: ISODate): string {
  const date = requireDate(value)
  return `${date.getUTCDate()} de ${MONTHS_LONG[date.getUTCMonth()]}`
}

export function formatMonthYear(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  return `${MONTHS_LONG[monthNumber - 1]} de ${year}`
}

export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round((requireDate(to).getTime() - requireDate(from).getTime()) / DAY_MS)
}
