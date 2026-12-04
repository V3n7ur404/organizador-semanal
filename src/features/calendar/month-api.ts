import type { NoteRow } from '@/domain/note'
import { firstDayOf, lastDayOf } from '@/domain/month-grid'
import { fetchDayNote } from '@/features/note/note-api'
import type { Json } from '@/lib/database.types'
import type { ISODate } from '@/lib/dates'
import { getSupabase } from '@/lib/supabase'

export type MonthMarks = {
  tasks: Map<ISODate, number>
  notes: Set<ISODate>
  habits: Map<ISODate, number>
}

export type SummaryHabit = { id: string; name: string; color: string; levelName: string | null }
export type DaySummary = { rows: NoteRow[]; body: string; habits: SummaryHabit[] }

function countByDate(rows: { date: string }[]): Map<ISODate, number> {
  const counts = new Map<ISODate, number>()
  for (const { date } of rows) counts.set(date, (counts.get(date) ?? 0) + 1)
  return counts
}

function unwrap<T>(result: { data: T | null; error: Error | null }): T {
  if (result.error || result.data === null) throw result.error ?? new Error('Resposta vazia')
  return result.data
}

export async function fetchMonthMarks(month: string): Promise<MonthMarks> {
  const client = getSupabase()
  const from = firstDayOf(month)
  const to = lastDayOf(month)
  const [tasks, notes, habits] = await Promise.all([
    client.from('tasks').select('date').gte('date', from).lte('date', to),
    client.from('day_notes').select('date').gte('date', from).lte('date', to),
    client.from('habit_entries').select('date').gte('date', from).lte('date', to),
  ])
  return {
    tasks: countByDate(unwrap(tasks)),
    notes: new Set(unwrap(notes).map((note) => note.date)),
    habits: countByDate(unwrap(habits)),
  }
}

function levelName(levels: Json, level: number): string | null {
  if (!Array.isArray(levels)) return null
  const item = levels[level - 1]
  if (typeof item !== 'object' || item === null || Array.isArray(item)) return null
  return typeof item.name === 'string' ? item.name : null
}

async function fetchHabitsOfDay(day: ISODate): Promise<SummaryHabit[]> {
  const result = await getSupabase()
    .from('habit_entries')
    .select('habit_id, level, habit:habits(name, color, kind, levels)')
    .eq('date', day)
  return unwrap(result).flatMap(({ habit_id, level, habit }) =>
    habit
      ? [{ id: habit_id, name: habit.name, color: habit.color, levelName: habit.kind === 'levels' ? levelName(habit.levels, level) : null }]
      : [],
  )
}

export async function fetchDaySummary(day: ISODate, today: ISODate): Promise<DaySummary> {
  const [note, habits] = await Promise.all([fetchDayNote(day, today), fetchHabitsOfDay(day)])
  return { ...note, habits }
}
