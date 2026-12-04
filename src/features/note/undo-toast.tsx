type Props = { title: string; onUndo: () => void }

export function UndoToast({ title, onUndo }: Props) {
  return (
    <div className="aviso-desfazer" role="status">
      <span>Tarefa apagada</span>
      <button type="button" onClick={onUndo}>
        Desfazer
        <span className="so-leitor"> exclusão de {title}</span>
      </button>
    </div>
  )
}
