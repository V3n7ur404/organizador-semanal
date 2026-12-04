import { useCallback, useEffect, useRef, useState } from 'react'
import type { Habit, HabitEntry } from './habits-api'
import { fetchEntries, fetchHabits, setEntry } from './habits-api'
import { todayISO } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'
import { createScreenCache } from '@/lib/screen-cache'

export type HabitStatus = { status: 'loading' | 'ready' | 'error' | 'saving'; message?: string }
type Range = { from: ISODate; to: ISODate }
type EntryMap = Map<string, HabitEntry>
type HabitsSnapshot = { habits: Habit[]; entries: EntryMap }
export const habitsCache = createScreenCache<HabitsSnapshot>()
const entryKey = (habitId: string, date: ISODate) => `${habitId}|${date}`

export function useHabits(range: Range, today: ISODate = todayISO()) {
  const cacheKey = `${range.from}|${range.to}`
  const cacheKeyRef = useRef(cacheKey)
  useEffect(() => {
    cacheKeyRef.current = cacheKey
  }, [cacheKey])
  const [cached] = useState(() => habitsCache.get(cacheKey))
  const [currentToday, setCurrentToday] = useState(today)
  const [habits, setHabits] = useState<Habit[]>(cached?.habits ?? [])
  const [entries, setEntries] = useState<EntryMap>(() => cached?.entries ?? new Map())
  const [confirmedEntries, setConfirmedEntries] = useState<EntryMap>(() => cached?.entries ?? new Map())
  const [statusById, setStatusById] = useState<Record<string, HabitStatus>>(() =>
    cached ? Object.fromEntries(cached.habits.map(({ id }) => [id, { status: 'ready' }])) : { _load: { status: 'loading' } },
  )
  const confirmed = useRef<EntryMap>(cached?.entries ?? new Map())
  const wanted = useRef(new Map<string, number | null>())
  const running = useRef(new Set<string>())
  const [attempt, setAttempt] = useState(0)
  const rangeKey = `${range.from}|${range.to}|${attempt}`

  useEffect(() => {
    let timer = 0
    const scheduleMidnight = () => {
      window.clearTimeout(timer)
      const now = new Date()
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = window.setTimeout(() => {
        setCurrentToday(todayISO())
        scheduleMidnight()
      }, midnight.getTime() - now.getTime())
    }
    const updateWhenVisible = () => {
      if (document.visibilityState !== 'visible') return
      setCurrentToday(todayISO())
      scheduleMidnight()
    }
    scheduleMidnight()
    document.addEventListener('visibilitychange', updateWhenVisible)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', updateWhenVisible)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchHabits().then(async (nextHabits) => {
      const from = nextHabits.reduce((date, habit) => habit.start_date < date ? habit.start_date : date, range.from)
      const nextEntries = await fetchEntries(from, range.to)
      if (cancelled) return
      const nextMap = new Map(nextEntries.map((entry) => [entryKey(entry.habit_id, entry.date), entry]))
      habitsCache.set(cacheKeyRef.current, { habits: nextHabits, entries: nextMap })
      confirmed.current = nextMap
      setConfirmedEntries(nextMap)
      setHabits(nextHabits)
      setEntries(nextMap)
      setStatusById(Object.fromEntries(nextHabits.map(({ id }) => [id, { status: 'ready' }])))
    }).catch(() => {
      if (!cancelled) setStatusById((current) => ({ ...current, _load: { status: 'error', message: 'Não carregou. Tente de novo.' } }))
    })
    return () => { cancelled = true }
  }, [rangeKey, range.from, range.to])

  const setLevel = useCallback((habitId: string, date: ISODate, level: number | null) => {
    const key = entryKey(habitId, date)
    wanted.current.set(key, level)
    setEntries((current) => {
      const next = new Map(current)
      if (level === null) next.delete(key)
      else next.set(key, { habit_id: habitId, date, level })
      return next
    })
    setStatusById((current) => ({ ...current, [habitId]: { status: 'saving' } }))
    if (running.current.has(key)) return
    running.current.add(key)

    void (async () => {
      while (wanted.current.has(key)) {
        const desired = wanted.current.get(key) ?? null
        try {
          await setEntry(habitId, date, desired)
          const next = new Map(confirmed.current)
          if (desired === null) next.delete(key)
          else next.set(key, { habit_id: habitId, date, level: desired })
          confirmed.current = next
          const stored = habitsCache.get(cacheKeyRef.current)
          if (stored) habitsCache.set(cacheKeyRef.current, { ...stored, entries: next })
          setConfirmedEntries(next)
          if (wanted.current.get(key) === desired) wanted.current.delete(key)
        } catch {
          wanted.current.delete(key)
          setEntries((current) => {
            const next = new Map(current)
            const saved = confirmed.current.get(key)
            if (saved) next.set(key, saved)
            else next.delete(key)
            return next
          })
          setStatusById((current) => ({ ...current, [habitId]: { status: 'error', message: 'Não salvou. Tente de novo.' } }))
          break
        }
      }
      running.current.delete(key)
      if (!wanted.current.has(key)) setStatusById((current) => current[habitId]?.status === 'error' ? current : ({ ...current, [habitId]: { status: 'ready' } }))
    })()
  }, [])

  const toggle = useCallback((habitId: string, date: ISODate) => {
    const key = entryKey(habitId, date)
    const current = wanted.current.has(key) ? wanted.current.get(key) !== null : entries.has(key)
    setLevel(habitId, date, current ? null : 1)
  }, [entries, setLevel])

  const retry = useCallback(() => setAttempt((value) => value + 1), [])
  return { habits, entries, confirmedEntries, toggle, setLevel, statusById, retry, today: currentToday }
}
