import type { SaveState } from './use-day-note'

type Props = {
  body: string
  isLocked: boolean
  save: SaveState
  onChange: (text: string) => void
  onBlur: () => void
}

const FIELD_ID = 'anot'

function saveLabel(save: SaveState): string {
  if (save.status === 'saving') return 'Salvando…'
  if (save.status === 'saved') return 'Salvo'
  if (save.status === 'error') return save.message
  return ''
}

export function DayText({ body, isLocked, save, onChange, onBlur }: Props) {
  const label = saveLabel(save)
  return (
    <section aria-labelledby="h-anot">
      <div className="secao-cab">
        <h2 id="h-anot">
          <label htmlFor={FIELD_ID}>Anotações do dia</label>
        </h2>
        <p className={save.status === 'error' ? 'estado-anotacao problema' : 'estado-anotacao'} role="status">
          {label}
        </p>
      </div>
      <textarea
        className="campo"
        id={FIELD_ID}
        rows={4}
        placeholder="Como foi o dia? Escreva o que quiser."
        value={body}
        disabled={isLocked}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
    </section>
  )
}
