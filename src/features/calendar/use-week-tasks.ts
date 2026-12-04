import { useCallback, useEffect, useState } from 'react'
import type { Task } from '@/domain/note'
import type { ISODate } from '@/lib/dates'
import { isOfflineError } from '@/lib/offline'
import { createScreenCache } from '@/lib/screen-cache'
import { fetchTasksInRange } from './week-api'

export const weekCache = createScreenCache<Task[]>('calendar')

export type WeekLoad = { status: 'loading' } | { status: 'ready'; tasks: Task[] } | { status: 'error'; message: string }
type Result = { key: string; load: WeekLoad }

function failureMessage(error: unknown): string {
  return isOfflineError(error) ? 'Sem conexão. Tente de novo.' : 'Não carregou. Tente de novo.'
}

export function useWeekTasks(from: ISODate, to: ISODate) {
  const [result, setResult] = useState<Result | null>(null)
  const [attempt, setAttempt] = useState(0)
  const key = `${from}|${to}|${attempt}`
  const cached = attempt === 0 ? weekCache.get(`${from}|${to}`) : undefined
  const waiting: WeekLoad = cached ? { status: 'ready', tasks: cached } : { status: 'loading' }
  const load: WeekLoad = result?.key === key ? result.load : waiting

  useEffect(() => {
    let isCancelled = false
    fetchTasksInRange(from, to)
      .then((tasks) => {
        weekCache.set(`${from}|${to}`, tasks)
        if (!isCancelled) setResult({ key, load: { status: 'ready', tasks } })
      })
      .catch((error: unknown) => {
        if (!isCancelled) setResult({ key, load: { status: 'error', message: failureMessage(error) } })
      })
    return () => {
      isCancelled = true
    }
  }, [from, to, key])

  const reload = useCallback(() => setAttempt((count) => count + 1), [])
  return { load, reload }
}
