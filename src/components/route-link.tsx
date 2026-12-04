import type { MouseEvent, ReactNode } from 'react'
import { navigate, routePath } from '@/lib/router'
import type { Route } from '@/lib/router'

type Props = { route: Route; className?: string; label?: string; current?: 'page' | 'date'; children: ReactNode }

export function RouteLink({ route, className, label, current, children }: Props) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault()
    navigate(route)
  }
  return (
    <a className={className} href={routePath(route)} aria-label={label} aria-current={current} onClick={handleClick}>
      {children}
    </a>
  )
}
