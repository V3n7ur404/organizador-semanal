import { addDays, format, getDay, getDaysInMonth, parseISO } from 'date-fns'
import { Ellipsis } from 'lucide-react'
import { habitDayState, monthStats, streaks } from '@/domain/habit-stats'
import { formatDayMonth } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'
import type { Habit, HabitEntry } from './habits-api'
import type { HabitStatus } from './use-habits'

type Props = {
  habit: Habit
  entries: Map<string, HabitEntry>
  confirmedEntries: Map<string, HabitEntry>
  today: ISODate
  month: string
  onToggle: (habitId: string, date: ISODate) => void
  onLevel: (habit: Habit, date: ISODate) => void
  onYear: (habit: Habit) => void
  onManage: (habit: Habit) => void
  status?: HabitStatus
  open?: boolean
}

export function HabitCard({ habit, entries, confirmedEntries, today, month, onToggle, onLevel, onYear, onManage, status, open = false }: Props) {
  const start = parseISO(`${month}-01`)
  const firstDay = getDay(start)
  const dayCount = getDaysInMonth(start)
  const days = Array.from({ length: dayCount }, (_, index) => format(addDays(start, index), 'yyyy-MM-dd'))
  const savedDates = new Set([...confirmedEntries.values()].filter((entry) => entry.habit_id === habit.id).map((entry) => entry.date))
  const marked = new Set([...entries.values()].filter((entry) => entry.habit_id === habit.id).map((entry) => entry.date))
  const count = monthStats(savedDates, habit.start_date, month, today)
  const streak = streaks(savedDates, habit.start_date, today)

  return (
    <section className={`card hab hab-a c-${habit.color}`} aria-labelledby={`hab-${habit.id}`}>
      <details open={open}>
        <summary className="hab-toggle">
          <h2 className="nome" id={`hab-${habit.id}`}>{habit.name}</h2>
          <span className="resumo">{count.marked} de {count.active} dias marcados</span>
        </summary>
        <div className="hab-corpo">
          {status?.status === 'saving' && <p role="status">Salvando…</p>}
          {status?.status === 'error' && <p role="alert">{status.message}</p>}
          <dl className="stats">
            <div><dt>dias marcados</dt><dd>{count.marked} de {count.active}</dd></div>
            <div><dt>sequência atual</dt><dd>{streak.current} {streak.current === 1 ? 'dia' : 'dias'}</dd></div>
            <div><dt>melhor sequência</dt><dd>{streak.best} {streak.best === 1 ? 'dia' : 'dias'}</dd></div>
          </dl>
          <div className="dias-sem" aria-hidden="true">{'dom seg ter qua qui sex sáb'.split(' ').map((day) => <span key={day}>{day}</span>)}</div>
          <div className="grade">
            {Array.from({ length: firstDay }, (_, i) => <span key={`blank-${i}`} aria-hidden="true" />)}
            {days.map((date) => {
              const state = habitDayState(date, habit.start_date, today, marked)
              const entry = entries.get(`${habit.id}|${date}`)
              const level = Array.isArray(habit.levels) && entry ? habit.levels[entry.level - 1] : null
              const levelName = level && typeof level === 'object' && 'name' in level ? String(level.name) : null
              const disabled = state === 'before-start' || state === 'future'
              return <button key={date} className={`dia ${state === 'marked' ? 'feito' : state === 'empty' ? 'aberto' : state === 'future' ? 'futuro' : 'antes'}${date === today ? ' hoje' : ''}${habit.kind === 'levels' ? ' nivel' : ''}`} type="button" disabled={disabled} aria-pressed={state === 'marked'} aria-label={`${habit.name}, ${formatDayMonth(date)}${levelName ? `, ${levelName}` : ''}`} onClick={() => habit.kind === 'levels' ? onLevel(habit, date) : onToggle(habit.id, date)}><span className="forma">{format(parseISO(date), 'd')}</span></button>
            })}
          </div>
          <button className="ver-ano" type="button" onClick={() => onYear(habit)}>Ver o ano</button>
        </div>
      </details>
      <div className="cab-opcoes"><button className="mais" type="button" aria-label={`Opções de ${habit.name}`} onClick={() => onManage(habit)}><Ellipsis aria-hidden="true" /></button></div>
    </section>
  )
}
