import { useEffect, useState } from 'react'

export function useAnnouncement(message: string) {
  const [announced, setAnnounced] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setAnnounced(message), 0)
    return () => clearTimeout(timer)
  }, [message])

  return announced
}
