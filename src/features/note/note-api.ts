import type { PostgrestSingleResponse, SupabaseClient } from '@supabase/supabase-js'
import { noteRowsForDay } from '@/domain/note'
import type { NoteRow, Task } from '@/domain/note'
import type { Database } from '@/lib/database.types'
import type { ISODate } from '@/lib/dates'
import { clearScreenCaches } from '@/lib/screen-cache'
import { getSupabase } from '@/lib/supabase'

export const TASK_COLORS = ['rosa', 'pessego', 'mel', 'salvia', 'agua', 'ceu', 'lavanda', 'malva'] as const
export type TaskColor = (typeof TASK_COLORS)[number]

export type TaskInput = {
  title: string
  date: ISODate
  startTime: string | null
  endTime: string | null
  notifyMinutes: number | null
  color: TaskColor
}

export type DayNote = { rows: NoteRow[]; body: string }

type Client = SupabaseClient<Database>

function unwrap<T>(result: PostgrestSingleResponse<T>): T {
  if (result.error) throw result.error
  return result.data
}

function taskColumns({ title, color, startTime, endTime, notifyMinutes }: Omit<TaskInput, 'date'>) {
  return { title, color, start_time: startTime, end_time: endTime, notify_minutes: notifyMinutes }
}

function reachedTasks(client: Client, day: ISODate, today: ISODate) {
  const tasks = client.from('tasks').select('*')
  if (day > today) return tasks.eq('date', day)
  return tasks.lte('date', day).or(`done_on.is.null,done_on.gte.${day}`)
}

function coveringMoves(client: Client, day: ISODate) {
  return client
    .from('task_moves')
    .select('*, task:tasks(*)')
    .lte('from_date', day)
    .gte('moved_on', day)
    .gt('to_date', day)
    .order('moved_on')
    .order('created_at')
}

function uniqueById(tasks: Task[]): Task[] {
  return [...new Map(tasks.map((task) => [task.id, task])).values()]
}

export async function fetchDayNote(day: ISODate, today: ISODate): Promise<DayNote> {
  const client = getSupabase()
  const [reached, moves, note] = await Promise.all([
    reachedTasks(client, day, today).then(unwrap),
    coveringMoves(client, day).then(unwrap),
    client.from('day_notes').select('body').eq('date', day).maybeSingle().then(unwrap),
  ])
  const tasks = uniqueById([...reached, ...moves.map((move) => move.task)])
  return { rows: noteRowsForDay(tasks, moves, day, today), body: note?.body ?? '' }
}

export async function createTask(input: TaskInput): Promise<Task> {
  const row = { ...taskColumns(input), date: input.date }
  const created = unwrap(await getSupabase().from('tasks').insert(row).select().single())
  clearScreenCaches('note', 'calendar')
  return created
}

export async function updateTask(id: string, input: Omit<TaskInput, 'date'>): Promise<void> {
  unwrap(await getSupabase().from('tasks').update(taskColumns(input)).eq('id', id))
  clearScreenCaches('note', 'calendar')
}

export async function deleteTask(id: string): Promise<void> {
  unwrap(await getSupabase().from('tasks').delete().eq('id', id))
  clearScreenCaches('note', 'calendar')
}

export async function setTaskDone(id: string, doneOn: ISODate | null): Promise<void> {
  unwrap(await getSupabase().from('tasks').update({ done_on: doneOn }).eq('id', id))
  clearScreenCaches('calendar')
}

export async function rescheduleTask(id: string, toDate: ISODate, today: ISODate): Promise<void> {
  unwrap(await getSupabase().rpc('reschedule_task', { p_task: id, p_to: toDate, p_today: today }))
  clearScreenCaches('note', 'calendar')
}

export async function saveDayNote(day: ISODate, body: string): Promise<void> {
  const notes = getSupabase().from('day_notes')
  const query = body.trim() === '' ? notes.delete().eq('date', day) : notes.upsert({ date: day, body })
  unwrap(await query)
}
