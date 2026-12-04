import type { ReactNode } from 'react'
import { navigate, routePath } from '@/lib/router'
import type { Route } from '@/lib/router'

type Area = 'day' | 'habits' | 'calendar' | 'settings'

type Props = { current: Area }

const AREAS: { area: Area; label: string; icon: ReactNode }[] = [
  {
    area: 'day',
    label: 'Hoje',
    icon: <><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/></>,
  },
  {
    area: 'habits',
    label: 'Hábitos',
    icon: <><path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"/></>,
  },
  {
    area: 'calendar',
    label: 'Calendário',
    icon: <><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/></>,
  },
  {
    area: 'settings',
    label: 'Ajustes',
    icon: <><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/></>,
  },
]

const ROUTES: Record<Area, Route> = {
  day: { name: 'day', date: null },
  habits: { name: 'habits' },
  calendar: { name: 'week', date: null },
  settings: { name: 'settings' },
}

export function areaOf(route: Route): Area {
  if (route.name === 'habits') return 'habits'
  if (route.name === 'week' || route.name === 'month') return 'calendar'
  if (route.name === 'settings' || route.name === 'change-key') return 'settings'
  return 'day'
}

export function BottomNav({ current }: Props) {
  return (
    <nav className="nav" aria-label="Áreas do app">
      <ul>
        {AREAS.map(({ area, label, icon }) => {
          const content = (
            <>
              <span className="icone"><svg viewBox="0 0 24 24" aria-hidden="true">{icon}</svg></span>
              <span className="rot">{label}</span>
            </>
          )
          const ariaCurrent = area === current ? 'page' : undefined
          return (
            <li key={area}>
              <a
                href={routePath(ROUTES[area])}
                aria-current={ariaCurrent}
                onClick={(event) => {
                  event.preventDefault()
                  navigate(ROUTES[area])
                }}
              >
                {content}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
