import { addDays } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'

const DAYS_PER_WEEK = 7

function weekdayOf(day: ISODate): number {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date)).getUTCDay()
}

export function monthOf(day: ISODate): string {
  return day.slice(0, 7)
}

export function firstDayOf(month: string): ISODate {
  return `${month}-01`
}

export function lastDayOf(month: string): ISODate {
  return addDays(shiftMonth(month, 1) + '-01', -1)
}

export function shiftMonth(month: string, amount: number): string {
  const [year, monthNumber] = month.split('-').map(Number)
  const index = year * 12 + (monthNumber - 1) + amount
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`
}

export function monthGrid(month: string): ISODate[][] {
  const first = firstDayOf(month)
  const last = lastDayOf(month)
  const start = addDays(first, -weekdayOf(first))
  const end = addDays(last, DAYS_PER_WEEK - 1 - weekdayOf(last))
  const weeks: ISODate[][] = []
  for (let day = start; day <= end; day = addDays(day, DAYS_PER_WEEK)) {
    weeks.push(Array.from({ length: DAYS_PER_WEEK }, (_, offset) => addDays(day, offset)))
  }
  return weeks
}
