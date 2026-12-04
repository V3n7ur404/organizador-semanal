import { useMemo, useState } from 'react'
import { format, getDaysInMonth, parseISO } from 'date-fns'
import { Check, Plus } from 'lucide-react'
import { habitDayState } from '@/domain/habit-stats'
import type { ISODate } from '@/lib/dates'
import { formatDayMonth } from '@/lib/dates'
import { useHabits } from '@/features/habits/use-habits'
import type { Habit } from '@/features/habits/habits-api'
import { LevelSheet } from '@/features/habits/level-sheet'

type Props = { day: ISODate }
type Level = { name: string; color: string }

function habitLevels(habit: Habit): Level[] {
  if (!Array.isArray(habit.levels)) return []
  return habit.levels.filter((level): level is Level =>
    typeof level === 'object' && level !== null && 'name' in level && typeof level.name === 'string' && 'color' in level && typeof level.color === 'string',
  )
}

export function HabitStrip({ day }: Props) {
  const month = format(parseISO(day), 'yyyy-MM')
  const range = useMemo(() => ({ from: `${month}-01`, to: `${month}-${String(getDaysInMonth(parseISO(day))).padStart(2, '0')}` }), [day, month])
  const { habits, entries, toggle, setLevel, statusById, retry, today } = useHabits(range)
  const [selected, setSelected] = useState<Habit | null>(null)
  const dateLabel = formatDayMonth(day)

  if (statusById._load?.status === 'loading') return <div className="faixa-habitos" role="status">Carregando hábitos…</div>
  if (statusById._load?.status === 'error') return <div className="faixa-habitos" role="alert">{statusById._load.message} <button type="button" onClick={retry}>Recarregar hábitos</button></div>
  if (habits.length === 0) return null

  const marked = habits.filter((habit) => entries.has(`${habit.id}|${day}`)).length
  return (
    <section className="faixa-habitos" aria-labelledby="habitos-do-dia">
      <div className="faixa-habitos-cab"><h2 id="habitos-do-dia">Hábitos</h2><span role="status">{marked} de {habits.length} hoje</span></div>
      <ul className="faixa-habitos-lista">
        {habits.map((habit) => {
          const key = `${habit.id}|${day}`
          const entry = entries.get(key)
          const state = habitDayState(day, habit.start_date, today, new Set(entry ? [day] : []))
          const disabled = state === 'before-start' || state === 'future'
          const levels = habitLevels(habit)
          const levelName = entry && levels[entry.level - 1]?.name
          const label = `${habit.name}, ${dateLabel}${levelName ? `, ${levelName}` : ''}`
          return (
            <li key={habit.id}>
              <button
                className={`marca-habito c-${habit.color}${entry ? ' marcado' : ''}${habit.kind === 'levels' ? ' habit-nivel' : ''}`}
                type="button"
                disabled={disabled}
                aria-label={label}
                aria-pressed={Boolean(entry)}
                onClick={() => habit.kind === 'levels' ? setSelected(habit) : toggle(habit.id, day)}
              >
                {entry ? <Check aria-hidden="true" /> : habit.kind === 'levels' ? <Plus aria-hidden="true" /> : null}
                <span className="sr-only">{habit.name}</span>
              </button>
              <span className="marca-habito-nome">{habit.name}</span>
              <span className="marca-habito-estado">{levelName ?? (entry ? 'Feito' : habit.kind === 'levels' ? 'Registrar' : 'Marcar')}</span>
              {statusById[habit.id]?.status === 'saving' && <span className="marca-habito-estado" role="status">Salvando…</span>}
              {statusById[habit.id]?.status === 'error' && <span className="marca-habito-estado" role="alert">{statusById[habit.id]?.message}</span>}
            </li>
          )
        })}
      </ul>
      {selected && <LevelSheet habit={selected} date={day} hasEntry={entries.has(`${selected.id}|${day}`)} onLevel={setLevel} onClose={() => setSelected(null)} />}
    </section>
  )
}
