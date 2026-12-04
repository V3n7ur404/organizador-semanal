import { addDays, format, getDaysInMonth, parseISO } from 'date-fns'
import { useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import { habitDayState } from '@/domain/habit-stats'
import { formatDayMonth } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'
import type { Habit, HabitEntry } from './habits-api'

const MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro']

export function YearView({ habit, entries, today, onBack }: { habit: Habit; entries: Map<string, HabitEntry>; today: ISODate; onBack: () => void }) {
  const [year, setYear] = useState(Number(today.slice(0, 4)))
  const startYear = Number(habit.start_date.slice(0, 4))
  const currentYear = Number(today.slice(0, 4))
  const firstMonth = year === startYear ? habit.start_date.slice(0, 7) : `${year}-01`
  const lastMonth = year === currentYear ? today.slice(0, 7) : `${year}-12`
  const marked = new Set([...entries.values()].filter((entry) => entry.habit_id === habit.id).map((entry) => entry.date))
  const months: string[] = []
  for (let month = firstMonth; month <= lastMonth; ) {
    months.push(month)
    const date = parseISO(`${month}-01`)
    month = format(addDays(date, getDaysInMonth(date)), 'yyyy-MM')
  }

  return <section className={`card cartao-ano c-${habit.color}`} aria-labelledby="titulo-ano">
    <button className="volta-hab" type="button" onClick={onBack}><ArrowLeft aria-hidden="true" />Voltar ao mês</button>
    <div className="ano-cab"><h2 id="titulo-ano">{habit.name}</h2><span className="legenda">Desde {formatDayMonth(habit.start_date)}</span></div>
    <div className="ano-seletor"><button className="seta" type="button" aria-label="Ano anterior" disabled={year <= startYear} onClick={() => setYear((value) => value - 1)}><ChevronLeft aria-hidden="true" /></button><p className="mes-apoio">Registros de {year}</p><button className="seta" type="button" aria-label="Próximo ano" disabled={year >= currentYear} onClick={() => setYear((value) => value + 1)}><ChevronRight aria-hidden="true" /></button></div>
    <div className="ano-a">{months.map((month) => {
      const date = parseISO(`${month}-01`)
      const total = Math.min(getDaysInMonth(date), month === lastMonth && year === currentYear ? Number(today.slice(8, 10)) : getDaysInMonth(date))
      const days = Array.from({ length: total }, (_, i) => format(addDays(date, i), 'yyyy-MM-dd'))
      const done = days.filter((day) => habitDayState(day, habit.start_date, today, marked) === 'marked').length
      return <div className="mini" key={month}><div className="mini-cab"><span className="mini-mes">{MONTHS[Number(month.slice(5)) - 1]}</span><span className="mini-n">{done}/{days.filter((day) => day >= habit.start_date).length}</span></div><div className="mini-grade" aria-hidden="true">{days.map((day) => <i className={`${marked.has(day) ? 'f' : 'n'}${day === today ? ' h' : ''}`} key={day} />)}</div><details className="texto-ano"><summary>Registros em texto</summary><p>{done} de {days.filter((day) => day >= habit.start_date).length} dias ativos marcados.</p></details></div>
    })}</div>
  </section>
}
