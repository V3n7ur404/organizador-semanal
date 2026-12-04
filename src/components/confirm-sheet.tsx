import { useRef } from 'react'
import type { ReactNode } from 'react'
import { Sheet } from './sheet'

type Props = {
  title: string
  description: string
  confirmLabel: ReactNode
  keepLabel: string
  isDanger?: boolean
  isBusy?: boolean
  error?: string | null
  onConfirm: () => void
  onKeep: () => void
}

export function ConfirmSheet({ title, description, confirmLabel, keepLabel, isDanger = false, isBusy = false, error = null, onConfirm, onKeep }: Props) {
  const keepRef = useRef<HTMLButtonElement>(null)
  return (
    <Sheet role="alertdialog" title={title} description={description} onClose={onKeep} initialFocusRef={keepRef}>
      <div className="acoes">
        <button
          className={isDanger ? 'botao perigo' : 'botao primario'}
          type="button"
          onClick={onConfirm}
          aria-busy={isBusy || undefined}
          aria-disabled={isBusy || undefined}
        >
          {confirmLabel}
        </button>
        <button className="botao sec" type="button" onClick={onKeep} ref={keepRef}>
          {keepLabel}
        </button>
      </div>
      {error && (
        <p className="msg-erro" role="alert">
          <strong>{error}</strong>
        </p>
      )}
    </Sheet>
  )
}
