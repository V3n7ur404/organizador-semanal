import { useCallback, useEffect, useRef, useState } from 'react'
import type { NoteRow } from '@/domain/note'
import type { ISODate } from '@/lib/dates'
import { deleteTask, fetchDayNote, setTaskDone } from './note-api'
import type { DayNote } from './note-api'
import { isOfflineError } from '@/lib/offline'
import { createNoteSaver, saveFailureMessage } from './note-saver'
import { createScreenCache } from '@/lib/screen-cache'
import type { SaveState } from './note-saver'

export type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready' }
export type { SaveState } from './note-saver'

type LoadResult = { key: string; state: LoadState }

type NoteSnapshot = DayNote & { typed: string }
export const noteCache = createScreenCache<NoteSnapshot>('note')

function loadFailureMessage(error: unknown): string {
  return isOfflineError(error) ? 'Sem conexão. Tente de novo.' : 'Não carregou. Tente de novo.'
}

const UNDO_WINDOW_MS = 6000

function insertAt(list: NoteRow[], index: number, row: NoteRow): NoteRow[] {
  const position = index < 0 ? list.length : Math.min(index, list.length)
  return [...list.slice(0, position), row, ...list.slice(position)]
}

function deleteFailureMessage(error: unknown): string {
  return isOfflineError(error) ? 'Não apagou. Sem conexão.' : 'Não apagou. Tente de novo.'
}

export function useDayNote(day: ISODate, today: ISODate) {
  const cacheKey = `${day}|${today}`
  const [cached] = useState(() => noteCache.get(cacheKey))
  const [result, setResult] = useState<LoadResult | null>(null)
  const [rows, setRows] = useState<NoteRow[]>(cached?.rows ?? [])
  const [attempt, setAttempt] = useState(0)
  const [taskError, setTaskError] = useState<string | null>(null)
  const [save, setSave] = useState<SaveState>({ status: 'idle' })
  const [removed, setRemoved] = useState<NoteRow | null>(null)
  const pendingDelete = useRef<{ row: NoteRow; index: number } | null>(null)
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [saver] = useState(() => createNoteSaver(setSave))
  const [body, setBody] = useState(() => (cached ? saver.seed(day, cached.body, cached.typed) : ''))

  const requestKey = `${cacheKey}|${attempt}`
  const waiting: LoadState = cached && attempt === 0 ? { status: 'ready' } : { status: 'loading' }
  const load: LoadState = result?.key === requestKey ? result.state : waiting

  useEffect(() => {
    saver.attach()
    saver.resume()
    function flushWhenLeaving() {
      if (document.visibilityState === 'hidden') saver.flush()
    }
    document.addEventListener('visibilitychange', flushWhenLeaving)
    window.addEventListener('pagehide', saver.flush)
    return () => {
      document.removeEventListener('visibilitychange', flushWhenLeaving)
      window.removeEventListener('pagehide', saver.flush)
      saver.detach()
    }
  }, [saver])

  useEffect(() => {
    let isCancelled = false
    fetchDayNote(day, today)
      .then((note) => {
        if (isCancelled) return
        const text = saver.loaded(day, note.body)
        noteCache.set(cacheKey, { ...note, typed: text })
        setRows(note.rows)
        setBody(text)
        setResult({ key: requestKey, state: { status: 'ready' } })
      })
      .catch((error: unknown) => {
        if (isCancelled) return
        setResult({ key: requestKey, state: { status: 'error', message: loadFailureMessage(error) } })
      })
    return () => {
      isCancelled = true
    }
  }, [day, today, requestKey, cacheKey, saver])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])

  const changeBody = useCallback(
    (text: string) => {
      setBody(text)
      saver.change(text)
      const current = noteCache.get(cacheKey)
      if (current) noteCache.set(cacheKey, { ...current, typed: text })
    },
    [saver, cacheKey],
  )

  const toggleDone = useCallback(
    (row: NoteRow, isDone: boolean) => {
      const doneOn = isDone ? day : null
      const updated: NoteRow = { ...row, state: isDone ? 'done' : 'open', task: { ...row.task, done_on: doneOn } }
      setTaskError(null)
      setRows((current) => current.map((item) => (item.task.id === row.task.id ? updated : item)))
      const stored = noteCache.get(cacheKey)
      if (stored) noteCache.set(cacheKey, { ...stored, rows: stored.rows.map((item) => (item.task.id === row.task.id ? updated : item)) })
      setTaskDone(row.task.id, doneOn).catch((error: unknown) => {
        setRows((current) => current.map((item) => (item.task.id === row.task.id ? row : item)))
        const stored = noteCache.get(cacheKey)
        if (stored) noteCache.set(cacheKey, { ...stored, rows: stored.rows.map((item) => (item.task.id === row.task.id ? row : item)) })
        setTaskError(saveFailureMessage(error))
      })
    },
    [day, cacheKey],
  )

  const flushPending = useCallback(() => {
    if (pendingTimer.current !== null) clearTimeout(pendingTimer.current)
    pendingTimer.current = null
    const target = pendingDelete.current
    pendingDelete.current = null
    if (!target) return
    setRemoved(null)
    deleteTask(target.row.task.id).catch((error: unknown) => {
      setRows((current) => insertAt(current, target.index, target.row))
      setTaskError(deleteFailureMessage(error))
    })
  }, [])

  const undoRemove = useCallback(() => {
    if (pendingTimer.current !== null) clearTimeout(pendingTimer.current)
    pendingTimer.current = null
    const target = pendingDelete.current
    pendingDelete.current = null
    if (!target) return
    setRows((current) => insertAt(current, target.index, target.row))
    setRemoved(null)
  }, [])

  const removeTask = useCallback(
    (row: NoteRow) => {
      flushPending()
      pendingDelete.current = { row, index: rows.findIndex((item) => item.task.id === row.task.id) }
      pendingTimer.current = setTimeout(flushPending, UNDO_WINDOW_MS)
      setTaskError(null)
      setRows((current) => current.filter((item) => item.task.id !== row.task.id))
      setRemoved(row)
    },
    [rows, flushPending],
  )

  useEffect(() => {
    function flushWhenHidden() {
      if (document.visibilityState === 'hidden') flushPending()
    }
    document.addEventListener('visibilitychange', flushWhenHidden)
    window.addEventListener('pagehide', flushPending)
    return () => {
      document.removeEventListener('visibilitychange', flushWhenHidden)
      window.removeEventListener('pagehide', flushPending)
      flushPending()
    }
  }, [flushPending])

  return { load, rows, body, taskError, save, retry, changeBody, flush: saver.flush, toggleDone, removeTask, removed, undoRemove }
}
