import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useState } from 'react'
import { RouteLink } from '@/components/route-link'
import { monthGrid, monthOf, shiftMonth } from '@/domain/month-grid'
import { formatDayLong, formatDayMonth, formatMonthYear } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'
import { navigate } from '@/lib/router'
import type { Route } from '@/lib/router'
import { plural } from '@/lib/text'
import { DaySummarySheet } from './day-summary-sheet'
import { fetchMonthMarks } from './month-api'
import type { MonthMarks } from './month-api'
import { useLoad } from './use-load'
import { useSwipe } from './use-swipe'

type Props = { month: string; today: ISODate }

const WEEKDAY_HEADERS = [
  { short: 'dom', full: 'domingo' },
  { short: 'seg', full: 'segunda' },
  { short: 'ter', full: 'terça' },
  { short: 'qua', full: 'quarta' },
  { short: 'qui', full: 'quinta' },
  { short: 'sex', full: 'sexta' },
  { short: 'sáb', full: 'sábado' },
]

function monthRoute(month: string, today: ISODate): Route {
  return { name: 'month', month: month === monthOf(today) ? null : month }
}

function dayLabel(day: ISODate, marks: MonthMarks | null): string {
  const base = `${formatDayMonth(day)}, ${formatDayLong(day).toLowerCase()}`
  const tasks = marks?.tasks.get(day) ?? 0
  const habits = marks?.habits.get(day) ?? 0
  const parts = [
    tasks > 0 && plural(tasks, 'tarefa', 'tarefas'),
    marks?.notes.has(day) && 'com anotação',
    habits > 0 && `${habits} ${habits === 1 ? 'hábito marcado' : 'hábitos marcados'}`,
  ].filter(Boolean)
  return `${base}, ${parts.length > 0 ? parts.join(', ') : 'nada marcado'}`
}

function Marks({ day, marks }: { day: ISODate; marks: MonthMarks | null }) {
  return (
    <span className="marcas" aria-hidden="true">
      {marks?.tasks.has(day) && <i className="m-tarefa" />}
      {marks?.notes.has(day) && <i className="m-nota" />}
      {marks?.habits.has(day) && <i className="m-habito" />}
    </span>
  )
}

export function MonthScreen({ month, today }: Props) {
  const weeks = monthGrid(month)
  const previous = shiftMonth(month, -1)
  const next = shiftMonth(month, 1)
  const [openDay, setOpenDay] = useState<ISODate | null>(null)
  const fetcher = useCallback(() => fetchMonthMarks(month), [month])
  const { load, reload } = useLoad(fetcher, `month|${month}`)
  const marks = load.status === 'ready' ? load.data : null
  const swipe = useSwipe({
    onLeft: () => navigate(monthRoute(next, today)),
    onRight: () => navigate(monthRoute(previous, today)),
  })

  return (
    <main className="mes-tela" {...swipe}>
      <header className="mes-topo">
        <nav className="segmentos" aria-label="Visão do calendário">
          <RouteLink route={{ name: 'week', date: null }}>Semana</RouteLink>
          <RouteLink route={monthRoute(month, today)} current="page">
            Mês
          </RouteLink>
        </nav>
        <div className="mes-cab">
          <h1>{capitalize(formatMonthYear(month))}</h1>
          <div className="setas">
            <RouteLink route={monthRoute(previous, today)} className="seta" label={`Mês anterior, ${formatMonthYear(previous)}`}>
              <ChevronLeft aria-hidden="true" />
            </RouteLink>
            <RouteLink route={monthRoute(next, today)} className="seta" label={`Próximo mês, ${formatMonthYear(next)}`}>
              <ChevronRight aria-hidden="true" />
            </RouteLink>
          </div>
        </div>
        {month !== monthOf(today) && (
          <RouteLink route={{ name: 'month', month: null }} className="voltar">
            Voltar para hoje
          </RouteLink>
        )}
      </header>
      {load.status === 'error' && (
        <div className="card vazio" role="alert">
          <p>{load.message}</p>
          <button className="botao sec" type="button" onClick={reload}>
            Tentar de novo
          </button>
        </div>
      )}
      <section aria-labelledby="mes-dias">
        <h2 className="so-leitor" id="mes-dias">
          Dias de {formatMonthYear(month)}
        </h2>
        <table className="mes" aria-busy={load.status === 'loading'}>
          <thead>
            <tr>
              {WEEKDAY_HEADERS.map(({ short, full }) => (
                <th key={short} scope="col" abbr={full}>
                  {short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0]}>
                {week.map((day) => (
                  <td key={day}>
                    {monthOf(day) === month ? (
                      <button
                        type="button"
                        className={`dia${day === openDay ? ' aberto' : ''}`}
                        aria-haspopup="dialog"
                        aria-current={day === today ? 'date' : undefined}
                        aria-label={dayLabel(day, marks)}
                        onClick={() => setOpenDay(day)}
                      >
                        <span className="num">{Number(day.slice(8))}</span>
                        <Marks day={day} marks={marks} />
                      </button>
                    ) : (
                      <button type="button" className="dia" disabled aria-label={`${formatDayMonth(day)}, ${formatDayLong(day).toLowerCase()}, fora deste mês`}>
                        <span className="num">{Number(day.slice(8))}</span>
                        <span className="marcas" aria-hidden="true" />
                      </button>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section aria-labelledby="mes-chaves">
        <h2 className="so-leitor" id="mes-chaves">
          O que as marcas indicam
        </h2>
        <ul className="card chaves">
          <li>
            <span className="amostra" aria-hidden="true">
              <i className="m-tarefa" />
            </span>
            Tarefa
          </li>
          <li>
            <span className="amostra" aria-hidden="true">
              <i className="m-nota" />
            </span>
            Anotação
          </li>
          <li>
            <span className="amostra" aria-hidden="true">
              <i className="m-habito" />
            </span>
            Hábito marcado
          </li>
          <li>
            <span className="amostra" aria-hidden="true">
              <i className="amostra-hoje" />
            </span>
            Hoje
          </li>
        </ul>
      </section>
      {openDay && <DaySummarySheet day={openDay} today={today} onClose={() => setOpenDay(null)} />}
    </main>
  )
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
