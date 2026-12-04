import { useEffect } from 'react'
import { MonthScreen } from '@/features/calendar/month-screen'
import { WeekScreen } from '@/features/calendar/week-screen'
import { monthOf } from '@/domain/month-grid'
import { KeyScreen } from '@/features/access/key-screen'
import { NoteScreen } from '@/features/note/note-screen'
import { HabitsScreen } from '@/features/habits/habits-screen'
import { useToday } from '@/features/note/use-today'
import { SettingsScreen } from '@/features/settings/settings-screen'
import { areaOf, BottomNav } from '@/features/shell/bottom-nav'
import { prefetchScreens } from '@/features/shell/prefetch'
import { navigate, useRoute, useRouteChange } from '@/lib/router'
import { usePushSync } from '@/lib/use-push-sync'

export function App() {
  const route = useRoute()
  const today = useToday()
  useRouteChange(route)
  usePushSync()

  useEffect(() => prefetchScreens(today), [today])

  if (route.name === 'change-key') return <KeyScreen mode="change" onSaved={() => navigate({ name: 'settings' })} />

  return (
    <div className="aparelho">
      {route.name === 'settings' && <SettingsScreen />}
      {route.name === 'habits' && <HabitsScreen today={today} />}
      {route.name === 'day' && <NoteScreen key={route.date ?? today} day={route.date ?? today} today={today} />}
      {route.name === 'week' && <WeekScreen key={route.date ?? today} center={route.date ?? today} today={today} />}
      {route.name === 'month' && <MonthScreen key={route.month ?? today} month={route.month ?? monthOf(today)} today={today} />}
      {route.name !== 'settings' && route.name !== 'day' && route.name !== 'week' && route.name !== 'month' && route.name !== 'habits' && <main />}
      <BottomNav current={areaOf(route)} />
    </div>
  )
}
