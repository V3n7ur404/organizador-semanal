import { useState } from 'react'
import { RouteLink } from '@/components/route-link'
import { enableReminders } from '@/lib/push'
import type { EnableRemindersResult } from '@/lib/push'

type Props = { id: string; checked: boolean; onChange: (checked: boolean) => void }
type Failure = Extract<EnableRemindersResult, { ok: false }>['reason']

const FAILURE_TEXT: Record<Failure, string> = {
  denied: 'Os avisos estão bloqueados nos Ajustes do iPhone.',
  unsupported: 'Os avisos só funcionam com o app instalado na tela de início.',
  failed: 'Não deu para ligar os avisos agora. Confira a conexão e tente de novo.',
}

export function NotifyToggle({ id, checked, onChange }: Props) {
  const [isAsking, setIsAsking] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)

  async function handleChange(isOn: boolean) {
    setFailure(null)
    if (!isOn) {
      onChange(false)
      return
    }
    setIsAsking(true)
    const result = await enableReminders()
    setIsAsking(false)
    if (result.ok) onChange(true)
    else setFailure(result.reason)
  }

  return (
    <>
      <div className="linha-interruptor">
        <div className="txt">
          <label htmlFor={id}>Notificação</label>
          <span className="apoio" id={`${id}-apoio`}>
            Um aviso no iPhone antes do início.
          </span>
        </div>
        <input
          className="interruptor"
          type="checkbox"
          role="switch"
          id={id}
          checked={checked}
          disabled={isAsking}
          aria-busy={isAsking || undefined}
          aria-describedby={`${id}-apoio`}
          onChange={(event) => void handleChange(event.target.checked)}
        />
      </div>
      {failure && (
        <p className="msg-erro" role="alert">
          <span>{FAILURE_TEXT[failure]}</span>{' '}
          {failure === 'denied' && (
            <RouteLink route={{ name: 'settings' }}>
              Abrir os ajustes do app
            </RouteLink>
          )}
        </p>
      )}
    </>
  )
}
