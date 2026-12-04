import { useEffect, useState } from 'react'
import { todayISO } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'

export function useToday(): ISODate {
  const [today, setToday] = useState(todayISO)

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden') return
      setToday(todayISO())
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [])

  return today
}
