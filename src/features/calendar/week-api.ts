import type { Task } from '@/domain/note'
import type { ISODate } from '@/lib/dates'
import { getSupabase } from '@/lib/supabase'

export async function fetchTasksInRange(from: ISODate, to: ISODate): Promise<Task[]> {
  const result = await getSupabase().from('tasks').select('*').gte('date', from).lte('date', to).not('start_time', 'is', null).order('start_time')
  if (result.error) throw result.error
  return result.data
}
