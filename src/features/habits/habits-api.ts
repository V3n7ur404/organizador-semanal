import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/database.types'
import type { ISODate } from '@/lib/dates'
import { todayISO } from '@/lib/dates'
import { getSupabase } from '@/lib/supabase'

export type Habit = Database['public']['Tables']['habits']['Row']
export type HabitEntry = Database['public']['Tables']['habit_entries']['Row']
export type HabitInput = Pick<Habit, 'name' | 'color' | 'kind' | 'levels'>
export type HabitPatch = Partial<HabitInput>
function unwrap<T>(result: PostgrestSingleResponse<T>): T {
  if (result.error) throw result.error
  return result.data
}

export async function fetchHabits(): Promise<Habit[]> {
  return unwrap(await getSupabase().from('habits').select('*').is('archived_at', null).order('position'))
}

export async function createHabit(input: HabitInput): Promise<Habit> {
  const client = getSupabase()
  const result = unwrap(await client.from('habits').select('position').order('position', { ascending: false }).limit(1))
  const position = (result[0]?.position ?? -1) + 1
  return unwrap(await client.from('habits').insert({ ...input, levels: input.levels as Json, start_date: todayISO(), position }).select().single())
}

export async function updateHabit(id: string, patch: HabitPatch): Promise<void> {
  unwrap(await getSupabase().from('habits').update(patch).eq('id', id))
}

export async function archiveHabit(id: string): Promise<void> {
  unwrap(await getSupabase().from('habits').update({ archived_at: new Date().toISOString() }).eq('id', id))
}

export async function deleteHabit(id: string): Promise<void> {
  unwrap(await getSupabase().from('habits').delete().eq('id', id))
}

export async function fetchEntries(from: ISODate, to: ISODate): Promise<HabitEntry[]> {
  return unwrap(await getSupabase().from('habit_entries').select('*').gte('date', from).lte('date', to))
}

export async function setEntry(habitId: string, date: ISODate, level: number | null): Promise<void> {
  const entries = getSupabase().from('habit_entries')
  unwrap(await (level === null ? entries.delete().eq('habit_id', habitId).eq('date', date) : entries.upsert({ habit_id: habitId, date, level })))
}
