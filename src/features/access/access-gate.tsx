import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { clearAccessKey, getAccessKey } from '@/lib/access-key'
import { isInstalled } from '@/lib/is-installed'
import { checkKey } from '@/lib/supabase'
import { InstallScreen } from './install-screen'
import { KeyScreen } from './key-screen'
import { useAnnouncement } from './use-announcement'

type Phase = 'checking' | 'needs-key' | 'ready'

function initialPhase(): Phase {
  return getAccessKey() === null ? 'needs-key' : 'checking'
}

function useKeyPhase(isEnabled: boolean) {
  const [phase, setPhase] = useState<Phase>(initialPhase)

  useEffect(() => {
    const key = getAccessKey()
    if (!isEnabled || key === null || phase !== 'checking') return
    let isCurrent = true
    checkKey(key).then((result) => {
      if (!isCurrent) return
      if (result === 'invalid') clearAccessKey()
      setPhase(result === 'invalid' ? 'needs-key' : 'ready')
    })
    return () => {
      isCurrent = false
    }
  }, [isEnabled, phase])

  return [phase, setPhase] as const
}

function useFocusKeyTitle(phase: Phase) {
  const previous = useRef(phase)

  useEffect(() => {
    if (previous.current === 'checking' && phase === 'needs-key') {
      document.querySelector<HTMLElement>('h1[tabindex="-1"]')?.focus()
    }
    previous.current = phase
  }, [phase])
}

function renderPhase(phase: Phase, children: ReactNode, onSaved: () => void) {
  if (phase === 'checking') return <div className="aparelho" />
  if (phase === 'needs-key') return <KeyScreen mode="first" onSaved={onSaved} />
  return children
}

export function AccessGate({ children }: { children: ReactNode }) {
  const [installed] = useState(isInstalled)
  const [phase, setPhase] = useKeyPhase(installed)
  useFocusKeyTitle(phase)
  const announcement = useAnnouncement(installed && phase === 'checking' ? 'Conferindo a chave…' : '')

  return (
    <>
      {installed ? renderPhase(phase, children, () => setPhase('ready')) : <InstallScreen />}
      <p className="so-leitor" role="status">
        {announcement}
      </p>
    </>
  )
}
