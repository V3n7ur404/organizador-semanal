import { ChevronLeft, ChevronRight } from 'lucide-react'
import { CalendarCheckMockup } from '@/features/access/mockup-icons'
import { RouteLink } from '@/components/route-link'
import { addDays } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'
import type { Route } from '@/lib/router'
import { formatDayTitle, relativeDayLabel } from './day-labels'

type Props = { day: ISODate; today: ISODate }

const TODAY_ROUTE: Route = { name: 'day', date: null }


function dayRoute(day: ISODate, today: ISODate): Route {
  return { name: 'day', date: day === today ? null : day }
}

export function DayHeader({ day, today }: Props) {
  const previous = addDays(day, -1)
  const next = addDays(day, 1)
  return (
    <header className="topo">
      <div className="linha-dia">
        <div className="linha-rotulo">
          <p className="legenda">{relativeDayLabel(day, today)}</p>
          {day !== today && (
            <RouteLink route={TODAY_ROUTE} className="voltar">
              <CalendarCheckMockup className="pequeno" aria-hidden="true" />
              Voltar para hoje
            </RouteLink>
          )}
        </div>
        <div className="setas">
          <RouteLink route={dayRoute(previous, today)} className="seta" label={`Dia anterior, ${formatDayTitle(previous).toLowerCase()}`}>
            <ChevronLeft aria-hidden="true" />
          </RouteLink>
          <RouteLink route={dayRoute(next, today)} className="seta" label={`Próximo dia, ${formatDayTitle(next).toLowerCase()}`}>
            <ChevronRight aria-hidden="true" />
          </RouteLink>
        </div>
      </div>
      <h1 tabIndex={-1}>{formatDayTitle(day)}</h1>
    </header>
  )
}
