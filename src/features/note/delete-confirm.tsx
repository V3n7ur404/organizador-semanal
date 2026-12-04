import { Trash2 } from 'lucide-react'
import { ConfirmSheet } from '@/components/confirm-sheet'

type Props = {
  title: string
  isBusy: boolean
  error: string | null
  onConfirm: () => void
  onKeep: () => void
}

export function DeleteConfirm({ title, isBusy, error, onConfirm, onKeep }: Props) {
  return (
    <ConfirmSheet
      title={`Apagar “${title}”?`}
      description="A tarefa some de todos os dias, inclusive dos que já passaram. Não dá para desfazer."
      confirmLabel={
        <>
          <Trash2 aria-hidden="true" />
          Apagar tarefa
        </>
      }
      keepLabel="Manter tarefa"
      isDanger
      isBusy={isBusy}
      error={error}
      onConfirm={onConfirm}
      onKeep={onKeep}
    />
  )
}
