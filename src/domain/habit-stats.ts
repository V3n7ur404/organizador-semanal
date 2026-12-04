import { addDays, type ISODate } from '@/lib/dates'

export type HabitDay = 'before-start' | 'future' | 'marked' | 'empty'

export function habitDayState(date: ISODate, startDate: ISODate, today: ISODate, entries: Set<ISODate>): HabitDay {
  if (date < startDate) return 'before-start'
  if (date > today) return 'future'
  return entries.has(date) ? 'marked' : 'empty'
}

export function monthStats(
  entries: Set<ISODate>,
  startDate: ISODate,
  month: string,
  today: ISODate,
): { marked: number; active: number } {
  let marked = 0
  let active = 0
  for (let date = `${month}-01`; date.startsWith(month); date = addDays(date, 1)) {
    const state = habitDayState(date, startDate, today, entries)
    if (state === 'before-start' || state === 'future') continue
    active += 1
    if (state === 'marked') marked += 1
  }
  return { marked, active }
}

export function streaks(entries: Set<ISODate>, startDate: ISODate, today: ISODate): { current: number; best: number } {
  const isMarked = (date: ISODate) => habitDayState(date, startDate, today, entries) === 'marked'

  let current = 0
  for (let date = isMarked(today) ? today : addDays(today, -1); isMarked(date); date = addDays(date, -1)) {
    current += 1
  }

  let best = 0
  let run = 0
  let previous: ISODate | null = null
  for (const date of [...entries].filter(isMarked).sort()) {
    run = previous !== null && date === addDays(previous, 1) ? run + 1 : 1
    best = Math.max(best, run)
    previous = date
  }

  return { current, best }
}
