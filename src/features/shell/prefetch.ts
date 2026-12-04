import { getDaysInMonth, parseISO } from 'date-fns'
import { fetchTasksInRange } from '@/features/calendar/week-api'
import { weekCache } from '@/features/calendar/use-week-tasks'
import { windowDays } from '@/features/calendar/week-days'
import { fetchEntries, fetchHabits } from '@/features/habits/habits-api'
import { habitsCache } from '@/features/habits/use-habits'
import { fetchDayNote } from '@/features/note/note-api'
import { PUSH_STATE_KEY, pushStateCache } from '@/features/settings/use-push-status'
import { getPushState } from '@/lib/push'
import { noteCache } from '@/features/note/use-day-note'
import type { ISODate } from '@/lib/dates'

async function prefetchHabits(today: ISODate) {
  const month = today.slice(0, 7)
  const from = `${month}-01`
  const to = `${month}-${String(getDaysInMonth(parseISO(today))).padStart(2, '0')}`
  const habits = await fetchHabits()
  const earliest = habits.reduce((date, habit) => (habit.start_date < date ? habit.start_date : date), from)
  const entries = await fetchEntries(earliest, to)
  habitsCache.set(`${from}|${to}`, { habits, entries: new Map(entries.map((entry) => [`${entry.habit_id}|${entry.date}`, entry])) })
}

export function prefetchScreens(today: ISODate): void {
  const days = windowDays(today)
  const first = days[0]
  const last = days[days.length - 1]
  const ignore = () => undefined
  fetchDayNote(today, today).then((note) => noteCache.set(`${today}|${today}`, { ...note, typed: note.body })).catch(ignore)
  fetchTasksInRange(first, last).then((tasks) => weekCache.set(`${first}|${last}`, tasks)).catch(ignore)
  prefetchHabits(today).catch(ignore)
  getPushState().then((state) => pushStateCache.set(PUSH_STATE_KEY, state)).catch(ignore)
}
