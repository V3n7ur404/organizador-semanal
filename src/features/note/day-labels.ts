import { daysBetween, formatDayLong, formatDayMonth } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'

export function relativeDayLabel(day: ISODate, today: ISODate): string {
  const distance = daysBetween(today, day)
  if (distance === 0) return 'Hoje'
  if (distance === -1) return 'Ontem'
  if (distance === 1) return 'Amanhã'
  return distance < 0 ? `Há ${-distance} dias` : `Em ${distance} dias`
}

export function formatDayTitle(day: ISODate): string {
  return `${formatDayLong(day)}, ${formatDayMonth(day)}`
}

export function describeDay(day: ISODate, today: ISODate): string {
  return `${relativeDayLabel(day, today)}, ${formatDayTitle(day).toLowerCase()}.`
}
