import { createLucideIcon } from 'lucide-react'

export const CalendarCheckMockup = createLucideIcon('calendar-check-mockup', [
  ['rect', { width: '18', height: '18', x: '3', y: '4', rx: '2', key: 'rect' }],
  ['path', { d: 'M16 2v4', key: 'right-pin' }],
  ['path', { d: 'M8 2v4', key: 'left-pin' }],
  ['path', { d: 'M3 10h18', key: 'divider' }],
  ['path', { d: 'm9 16 2 2 4-4', key: 'check' }],
])

export const CircleCheckMockup = createLucideIcon('circle-check-mockup', [
  ['circle', { cx: '12', cy: '12', r: '10', key: 'circle' }],
  ['path', { d: 'm9 12 2 2 4-4', key: 'check' }],
])

export const TriangleAlertMockup = createLucideIcon('triangle-alert-mockup', [
  ['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3', key: 'triangle' }],
  ['path', { d: 'M12 9v4', key: 'stem' }],
  ['path', { d: 'M12 17h.01', key: 'dot' }],
])
