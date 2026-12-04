import { Sheet } from '@/components/sheet'
import type { ISODate } from '@/lib/dates'
import type { Habit } from './habits-api'

type Props = { habit: Habit; date: ISODate; hasEntry: boolean; onLevel: (habitId: string, date: ISODate, level: number | null) => void; onClose: () => void }

export function LevelSheet({ habit, date, hasEntry, onLevel, onClose }: Props) {
  const levels = Array.isArray(habit.levels) ? habit.levels : []
  return <Sheet title={`Como foi ${habit.name}?`} onClose={onClose}>
    <div className="janela-corpo">
      {levels.map((item, index) => {
        const name = typeof item === 'object' && item && 'name' in item ? String(item.name) : `Nível ${index + 1}`
        return <button className="botao sec" type="button" key={index} onClick={() => { onLevel(habit.id, date, index + 1); onClose() }}>{name}</button>
      })}
      {hasEntry && <button className="botao sec" type="button" onClick={() => { onLevel(habit.id, date, null); onClose() }}>Remover registro do dia</button>}
    </div>
  </Sheet>
}
