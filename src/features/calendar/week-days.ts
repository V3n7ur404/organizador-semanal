import { addDays, formatDayLong, formatDayMonth } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'

export const GRID_START_MIN = 8 * 60
export const SLOT_MIN = 30
export const SLOT_COUNT = 30
export const WINDOW_DAYS = 3

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const DEFAULT_DURATION_MIN = 60

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function windowDays(center: ISODate): ISODate[] {
  return [addDays(center, -1), center, addDays(center, 1)]
}

export function stripDays(center: ISODate): ISODate[] {
  const sunday = addDays(center, -WEEKDAYS.indexOf(formatDayLong(center)))
  return Array.from({ length: 7 }, (_, index) => addDays(sunday, index))
}

export function shortWeekday(day: ISODate): string {
  return formatDayLong(day).slice(0, 3).toLowerCase()
}

export function dayNumber(day: ISODate): number {
  return Number(day.slice(8, 10))
}

export function fullDayLabel(day: ISODate): string {
  return `${formatDayLong(day).toLowerCase()}, ${formatDayMonth(day)}`
}

export function formatWindowTitle(days: ISODate[]): string {
  const first = days[0]
  const last = days[days.length - 1]
  if (first.slice(0, 7) === last.slice(0, 7)) return `${dayNumber(first)} a ${formatDayMonth(last)}`
  return `${formatDayMonth(first)} a ${formatDayMonth(last)}`
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function clock(time: string): string {
  return time.slice(0, 5)
}

export function slotTime(slot: number): string {
  const total = GRID_START_MIN + slot * SLOT_MIN
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

export function taskEndTime(start: string, end: string | null): string {
  if (end !== null) return clock(end)
  const total = Math.min(toMinutes(start) + DEFAULT_DURATION_MIN, 23 * 60 + 59)
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

export function slotRange(start: string, end: string): { startSlot: number; endSlot: number } {
  const startSlot = Math.min(Math.max(Math.floor((toMinutes(start) - GRID_START_MIN) / SLOT_MIN), 0), SLOT_COUNT - 1)
  const rawEnd = Math.ceil((toMinutes(end) - GRID_START_MIN) / SLOT_MIN)
  const endSlot = Math.min(Math.max(rawEnd, startSlot + 1), SLOT_COUNT)
  return { startSlot, endSlot }
}

export function nowSlots(now: Date): number {
  return (now.getHours() * 60 + now.getMinutes() - GRID_START_MIN) / SLOT_MIN
}
