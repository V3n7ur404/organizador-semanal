import { useState } from 'react'
import { Sheet } from '@/components/sheet'
import { colorName } from '@/domain/color-names'
import type { Habit, HabitInput } from './habits-api'

const COLORS = ['rosa', 'pessego', 'mel', 'salvia', 'agua', 'ceu', 'lavanda', 'malva'] as const
type Level = { name: string; color: string }
type Props = { habit?: Habit; onClose: () => void; onSave: (input: HabitInput) => Promise<void> }

const DEFAULT_LEVELS: Level[] = [
  { name: 'Ótimo', color: 'salvia' }, { name: 'Bem', color: 'agua' }, { name: 'Normal', color: 'ceu' },
  { name: 'Mal', color: 'lavanda' }, { name: 'Péssimo', color: 'malva' },
]

export function HabitSheet({ habit, onClose, onSave }: Props) {
  const levels = Array.isArray(habit?.levels) && habit.levels.length === 5 ? habit.levels as Level[] : DEFAULT_LEVELS
  const [name, setName] = useState(habit?.name ?? '')
  const [color, setColor] = useState(habit?.color ?? 'agua')
  const [kind, setKind] = useState(habit?.kind ?? 'yes_no')
  const [items, setItems] = useState(levels)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (name.trim() === '') {
      setError('Dê um nome para o hábito.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSave({ name: name.trim(), color, kind, levels: kind === 'levels' ? items : [] } as HabitInput)
      onClose()
    } catch {
      setError('Não salvou. Tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  return <Sheet title={habit ? 'Editar hábito' : 'Novo hábito'} onClose={onClose} className="janela-habitos" footer={<div className="janela-rodape"><button className="botao primario" type="submit" form="habit-form" aria-busy={busy || undefined}>{habit ? 'Salvar alterações' : 'Salvar hábito'}</button></div>}>
    <form id="habit-form" className="janela-form" onSubmit={submit}>
      <div className="janela-corpo">
        <div className="grupo"><label className="rotulo" htmlFor="habit-name">Nome</label><input className="campo-texto" id="habit-name" name="name" placeholder="Ex.: beber água" autoComplete="off" maxLength={32} required value={name} onChange={(event) => setName(event.target.value)} /></div>
        {!habit && <fieldset className="grupo"><legend className="rotulo">Tipo</legend><div className="segmentos"><label><input type="radio" name="kind" value="yes_no" checked={kind === 'yes_no'} onChange={() => setKind('yes_no')} />Sim ou não</label><label><input type="radio" name="kind" value="levels" checked={kind === 'levels'} onChange={() => setKind('levels')} />Níveis</label></div></fieldset>}
        <fieldset className="grupo"><legend className="rotulo">Cor do hábito</legend><div className="cores">{COLORS.map((item) => <label className={`cor c-${item}`} key={item}><input type="radio" name="color" value={item} checked={color === item} onChange={() => setColor(item)} /><span className="amostra" /><span>{colorName(item)}</span></label>)}</div></fieldset>
        {kind === 'levels' && items.map((item, index) => <div className="grupo nv" key={index}><label className="rotulo" htmlFor={`level-${index}`}>Nível {index + 1}</label><input className="campo-texto" id={`level-${index}`} name={`levels.${index}.name`} maxLength={32} required value={item.name} enterKeyHint={index < 4 ? 'next' : undefined} onChange={(event) => setItems((current) => current.map((level, i) => i === index ? { ...level, name: event.target.value } : level))} /><select name={`levels.${index}.color`} aria-label={`Cor do nível ${index + 1}`} value={item.color} onChange={(event) => setItems((current) => current.map((level, i) => i === index ? { ...level, color: event.target.value } : level))}>{COLORS.map((itemColor) => <option key={itemColor} value={itemColor}>{colorName(itemColor)}</option>)}</select></div>)}
        {habit && <p className="dica">O tipo não pode ser alterado depois da criação.</p>}
        {error && <p className="msg-erro" role="alert">{error}</p>}
      </div>
    </form>
  </Sheet>
}
