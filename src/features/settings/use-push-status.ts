import { useEffect, useRef, useState } from 'react'
import { enablePush, getPushState, sendTestPush, syncSubscription } from '@/lib/push'
import type { PushState, TestPushResult } from '@/lib/push'
import { createScreenCache } from '@/lib/screen-cache'

type Busy = 'checking' | 'enabling' | 'testing' | null
export type TestFeedback = { tone: 'ok' | 'problema'; text: string }

export const pushStateCache = createScreenCache<PushState>()
export const PUSH_STATE_KEY = 'state'

const UNAUTHORIZED_TEXT = 'O app não reconheceu a chave de acesso. Troque a chave aqui embaixo.'

function describeTestResult(result: TestPushResult): TestFeedback {
  if (!result.ok) {
    if (result.reason === 'offline') return { tone: 'problema', text: 'Sem conexão. Tente de novo quando estiver on-line.' }
    if (result.reason === 'unauthorized') return { tone: 'problema', text: UNAUTHORIZED_TEXT }
    return { tone: 'problema', text: 'Não deu para enviar agora. Tente de novo em instantes.' }
  }
  if (result.sent > 0) return { tone: 'ok', text: 'Enviado. Se não chegar em 1 minuto, toque em Verificar de novo.' }
  if (result.failed > 0) return { tone: 'problema', text: 'O envio falhou. Tente de novo em instantes.' }
  return {
    tone: 'problema',
    text: 'Nenhum aparelho está cadastrado para receber avisos. Feche e abra o app e tente de novo.',
  }
}

export function usePushStatus() {
  const [state, setState] = useState<PushState | null>(() => pushStateCache.get(PUSH_STATE_KEY) ?? null)
  const [busy, setBusy] = useState<Busy>(null)
  const [feedback, setFeedback] = useState<TestFeedback | null>(null)
  const latestRequest = useRef(0)

  function startRequest() {
    latestRequest.current += 1
    return latestRequest.current
  }

  function showIfLatest(request: number, next: PushState) {
    if (request === latestRequest.current) remember(next)
  }

  function remember(next: PushState) {
    pushStateCache.set(PUSH_STATE_KEY, next)
    setState(next)
  }

  useEffect(() => {
    const requests = latestRequest

    function load() {
      setFeedback(null)
      requests.current += 1
      const request = requests.current
      void syncSubscription()
        .then(getPushState)
        .then((next) => {
          if (request !== requests.current) return
          pushStateCache.set(PUSH_STATE_KEY, next)
          setState(next)
        })
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') load()
    }

    load()
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      requests.current += 1
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  async function recheck() {
    if (busy) return
    setBusy('checking')
    setFeedback(null)
    const request = startRequest()
    await syncSubscription()
    showIfLatest(request, await getPushState())
    setBusy(null)
  }

  async function enable() {
    if (busy) return
    setBusy('enabling')
    const request = startRequest()
    showIfLatest(request, await enablePush())
    setBusy(null)
  }

  async function sendTest() {
    if (busy) return
    setBusy('testing')
    setFeedback(null)
    setFeedback(describeTestResult(await sendTestPush()))
    const request = startRequest()
    showIfLatest(request, await getPushState())
    setBusy(null)
  }

  return { state, busy, feedback, recheck, enable, sendTest }
}
