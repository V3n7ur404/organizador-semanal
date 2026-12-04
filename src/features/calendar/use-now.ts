import { useEffect, useState } from 'react'

const MINUTE_MS = 60_000

export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    function refresh() {
      setNow(new Date())
    }
    function handleVisibilityChange() {
      if (document.visibilityState !== 'hidden') refresh()
    }
    const timer = setInterval(refresh, MINUTE_MS)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  return now
}
