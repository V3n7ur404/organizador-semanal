import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { isISODate } from './dates'
import type { ISODate } from './dates'

export type Route =
  | { name: 'day'; date: ISODate | null }
  | { name: 'habits' }
  | { name: 'week'; date: ISODate | null }
  | { name: 'month'; month: string | null }
  | { name: 'settings' }
  | { name: 'change-key' }

const NAVIGATE_EVENT = 'planner:navigate'
const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/

const ROUTE_TITLES: Record<Route['name'], string> = {
  day: 'Notas do dia',
  habits: 'Hábitos',
  week: 'Calendário',
  month: 'Calendário',
  settings: 'Ajustes',
  'change-key': 'Trocar a chave de acesso',
}

function validDate(value: string | undefined): ISODate | null {
  return value !== undefined && isISODate(value) ? value : null
}

function validMonth(value: string | undefined): string | null {
  return value !== undefined && MONTH_PATTERN.test(value) ? value : null
}

export function parseRoute(pathname: string): Route {
  const [first, second, third] = pathname.split('/').filter(Boolean)
  if (first === undefined) return { name: 'day', date: null }
  if (first === 'dia' && third === undefined) return { name: 'day', date: validDate(second) }
  if (first === 'habitos' && second === undefined) return { name: 'habits' }
  if (first === 'semana' && third === undefined) return { name: 'week', date: validDate(second) }
  if (first === 'mes' && third === undefined) return { name: 'month', month: validMonth(second) }
  if (first === 'ajustes' && second === undefined) return { name: 'settings' }
  if (first === 'ajustes' && second === 'chave' && third === undefined) return { name: 'change-key' }
  return { name: 'day', date: null }
}

export function routePath(route: Route): string {
  switch (route.name) {
    case 'day':
      return route.date ? `/dia/${route.date}` : '/'
    case 'habits':
      return '/habitos'
    case 'week':
      return route.date ? `/semana/${route.date}` : '/semana'
    case 'month':
      return route.month ? `/mes/${route.month}` : '/mes'
    case 'settings':
      return '/ajustes'
    case 'change-key':
      return '/ajustes/chave'
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener('popstate', onChange)
  window.addEventListener(NAVIGATE_EVENT, onChange)
  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener(NAVIGATE_EVENT, onChange)
  }
}

function getPathname() {
  return window.location.pathname
}

export function useRoute(): Route {
  const pathname = useSyncExternalStore(subscribe, getPathname)
  return useMemo(() => parseRoute(pathname), [pathname])
}

export function navigate(route: Route) {
  const path = routePath(route)
  if (path !== window.location.pathname) window.history.pushState(null, '', path)
  window.dispatchEvent(new Event(NAVIGATE_EVENT))
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title
  }, [title])
}

export function useRouteChange(route: Route) {
  const path = routePath(route)
  const title = ROUTE_TITLES[route.name]
  const lastPath = useRef<string | null>(null)

  useEffect(() => {
    document.title = title
    const isFirstPath = lastPath.current === null
    const isSamePath = lastPath.current === path
    lastPath.current = path
    if (isFirstPath || isSamePath) return
    const main = document.querySelector('main')
    if (main) main.scrollTop = 0
    document.querySelector<HTMLElement>('h1[tabindex="-1"]')?.focus()
  }, [path, title])
}
