import { useEffect } from 'react'
import { syncSubscription } from './push'

export function usePushSync() {
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') void syncSubscription()
    }

    void syncSubscription()
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [])
}
