import { useCallback, useEffect, useState } from 'react'
import { isOfflineError } from '@/lib/offline'
import { createScreenCache } from '@/lib/screen-cache'

export type Load<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; message: string }
type Settled<T> = { fetcher: () => Promise<T>; attempt: number; load: Load<T> }

function failureMessage(error: unknown): string {
  return isOfflineError(error) ? 'Sem conexão. Tente de novo.' : 'Não carregou. Tente de novo.'
}

const loadCache = createScreenCache<unknown>('calendar')

export function useLoad<T>(fetcher: () => Promise<T>, cacheKey?: string) {
  const [settled, setSettled] = useState<Settled<T> | null>(null)
  const [attempt, setAttempt] = useState(0)
  const cached = cacheKey !== undefined && attempt === 0 ? (loadCache.get(cacheKey) as T | undefined) : undefined
  const waiting: Load<T> = cached !== undefined ? { status: 'ready', data: cached } : { status: 'loading' }
  const load: Load<T> = settled?.fetcher === fetcher && settled.attempt === attempt ? settled.load : waiting

  useEffect(() => {
    let isCancelled = false
    fetcher()
      .then((data) => {
        if (cacheKey !== undefined) loadCache.set(cacheKey, data)
        if (!isCancelled) setSettled({ fetcher, attempt, load: { status: 'ready', data } })
      })
      .catch((error: unknown) => {
        if (!isCancelled) setSettled({ fetcher, attempt, load: { status: 'error', message: failureMessage(error) } })
      })
    return () => {
      isCancelled = true
    }
  }, [fetcher, attempt, cacheKey])

  const reload = useCallback(() => setAttempt((count) => count + 1), [])
  return { load, reload }
}
