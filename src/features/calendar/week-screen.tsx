import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { RouteLink } from '@/components/route-link'
import type { Task } from '@/domain/note'
import { TaskSheet } from '@/features/note/task-sheet'
import { addDays } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'
import { navigate } from '@/lib/router'
import type { Route } from '@/lib/router'
import { TimeGrid } from './time-grid'
import { useSwipe } from './use-swipe'
import { useWeekTasks } from './use-week-tasks'
import { dayNumber, formatWindowTitle, fullDayLabel, shortWeekday, stripDays, WINDOW_DAYS, windowDays } from './week-days'

type Props = { center: ISODate; today: ISODate }
type SheetState = { mode: 'new'; date: ISODate; startTime: string } | { mode: 'edit'; task: Task } | null

const MONTH_ROUTE: Route = { name: 'month', month: null }
const TODAY_ROUTE: Route = { name: 'week', date: null }

function weekRoute(day: ISODate, today: ISODate): Route {
  return { name: 'week', date: day === today ? null : day }
}

export function WeekScreen({ center, today }: Props) {
  const days = windowDays(center)
  const strip = stripDays(center)
  const mainRef = useRef<HTMLElement>(null)
  const hasScrolled = useRef(false)
  const { load, reload } = useWeekTasks(days[0], days[days.length - 1])
  const [sheet, setSheet] = useState<SheetState>(null)
  const previous = addDays(center, -WINDOW_DAYS)
  const next = addDays(center, WINDOW_DAYS)
  const isReady = load.status === 'ready'
  const swipe = useSwipe({
    onLeft: () => navigate(weekRoute(next, today)),
    onRight: () => navigate(weekRoute(previous, today)),
  })

  useEffect(() => {
    if (!isReady || hasScrolled.current) return
    const frame = requestAnimationFrame(() => {
      hasScrolled.current = true
      const target = mainRef.current?.querySelector<HTMLElement>('.agora') ?? mainRef.current?.querySelector<HTMLElement>('.hora')
      target?.scrollIntoView?.({ block: 'center' })
    })
    return () => cancelAnimationFrame(frame)
  }, [isReady])

  return (
    <main className="semana semana-alt" ref={mainRef} {...swipe}>
      <div className="cobre-status" aria-hidden="true" />
      <header className="sem-topo">
        <nav className="segmentos" aria-label="Visão do calendário">
          <RouteLink route={weekRoute(center, today)} current="page">
            Semana
          </RouteLink>
          <RouteLink route={MONTH_ROUTE}>Mês</RouteLink>
        </nav>
        <div className="sem-cab">
          <h1>{formatWindowTitle(days)}</h1>
          <div className="setas">
            <RouteLink route={weekRoute(previous, today)} className="seta" label={`Dias anteriores, ${formatWindowTitle(windowDays(previous))}`}>
              <ChevronLeft aria-hidden="true" />
            </RouteLink>
            <RouteLink route={weekRoute(next, today)} className="seta" label={`Dias seguintes, ${formatWindowTitle(windowDays(next))}`}>
              <ChevronRight aria-hidden="true" />
            </RouteLink>
          </div>
        </div>
        {!days.includes(today) && (
          <RouteLink route={TODAY_ROUTE} className="voltar">
            Voltar para hoje
          </RouteLink>
        )}
        <p className="legenda dica">Toque num horário vazio para criar uma tarefa.</p>
      </header>
      <nav className="sem-dias" aria-label={`Dias da semana de ${dayNumber(strip[0])} a ${dayNumber(strip[6])}`}>
        {strip.map((day) => {
          const label = `${shortWeekday(day)} ${dayNumber(day)}, ${fullDayLabel(day)}${days.includes(day) ? ', em exibição' : ''}`
          const classes = ['cab-dia', day === today && 'hoje', days.includes(day) && 'em-vista'].filter(Boolean).join(' ')
          return (
            <RouteLink key={day} route={weekRoute(day, today)} className={classes} label={label}>
              <span className="sem">{shortWeekday(day)}</span> <span className="num">{dayNumber(day)}</span>
            </RouteLink>
          )
        })}
      </nav>
      {load.status === 'loading' && (
        <div className="card vazio carregando" role="status" aria-busy="true">
          <p>Carregando…</p>
        </div>
      )}
      {load.status === 'error' && (
        <div className="card vazio" role="alert">
          <p>{load.message}</p>
          <button className="botao sec" type="button" onClick={reload}>
            Tentar de novo
          </button>
        </div>
      )}
      {load.status === 'ready' && (
        <TimeGrid
          days={days}
          today={today}
          tasks={load.tasks}
          onEmptySlot={(date, startTime) => setSheet({ mode: 'new', date, startTime })}
          onTaskTap={(task) => setSheet({ mode: 'edit', task })}
        />
      )}
      {sheet && (
        <TaskSheet
          mode={sheet.mode}
          task={sheet.mode === 'edit' ? sheet.task : undefined}
          initial={sheet.mode === 'new' ? { date: sheet.date, startTime: sheet.startTime } : undefined}
          today={today}
          onClose={() => setSheet(null)}
          onChanged={reload}
        />
      )}
    </main>
  )
}
