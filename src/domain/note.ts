import type { Tables } from '@/lib/database.types'
import type { ISODate } from '@/lib/dates'

export type Task = Tables<'tasks'>
export type TaskMove = Tables<'task_moves'>
export type NoteRowState = 'open' | 'done' | 'moved'
export type NoteRow = {
  task: Task
  state: NoteRowState
  originDate: ISODate | null
  movedTo: ISODate | null
}

const STATE_ORDER: Record<NoteRowState, number> = { open: 0, moved: 1, done: 2 }

export function noteRowsForDay(tasks: Task[], moves: TaskMove[], day: ISODate, today: ISODate): NoteRow[] {
  return tasks
    .map((task) => rowForDay(task, moves, day, today))
    .filter((row) => row !== null)
    .sort(compareRows)
}

function rowForDay(task: Task, moves: TaskMove[], day: ISODate, today: ISODate): NoteRow | null {
  if (isReached(task, day, today)) {
    return {
      task,
      state: task.done_on === day ? 'done' : 'open',
      originDate: originOf(task.date, day),
      movedTo: null,
    }
  }
  const move = latestMoveCovering(moves, task.id, day)
  if (!move) return null
  return { task, state: 'moved', originDate: originOf(move.from_date, day), movedTo: move.to_date }
}

function isReached(task: Task, day: ISODate, today: ISODate): boolean {
  if (day > today) return task.date === day
  return task.date <= day && (task.done_on === null || task.done_on >= day)
}

function originOf(date: ISODate, day: ISODate): ISODate | null {
  return date === day ? null : date
}

function latestMoveCovering(moves: TaskMove[], taskId: string, day: ISODate): TaskMove | undefined {
  return moves
    .filter((move) => move.task_id === taskId && move.from_date <= day && day <= move.moved_on && move.to_date > day)
    .sort((a, b) => compare(a.moved_on, b.moved_on) || compare(a.created_at, b.created_at))
    .at(-1)
}

function compareRows(a: NoteRow, b: NoteRow): number {
  return (
    STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
    compareStartTimes(a.task.start_time, b.task.start_time) ||
    compare(a.task.created_at, b.task.created_at)
  )
}

function compareStartTimes(a: string | null, b: string | null): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return compare(a, b)
}

function compare(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}
