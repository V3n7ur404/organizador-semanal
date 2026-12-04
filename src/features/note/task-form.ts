import type { Task } from '@/domain/note'
import { daysBetween, formatDayLong, formatDayShort } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'
import type { TaskColor, TaskInput } from './note-api'

export const NOTICE_PRESETS = ['5', '10', '15', '30', '60', '1440'] as const
export type NoticePreset = (typeof NOTICE_PRESETS)[number] | 'outro'
export type CustomUnit = 'min' | 'h' | 'd'

export type TaskFormValues = {
  title: string
  date: ISODate
  hasTime: boolean
  start: string
  end: string
  hasNotice: boolean
  noticePreset: NoticePreset
  customAmount: string
  customUnit: CustomUnit
  color: TaskColor
}

export type TaskFormField = 'title' | 'end' | 'notify'
export type TaskFormError = { field: TaskFormField; message: string }

export const NOTICE_LABELS: Record<Exclude<NoticePreset, 'outro'>, string> = {
  '5': '5 min',
  '10': '10 min',
  '15': '15 min',
  '30': '30 min',
  '60': '1 hora',
  '1440': '1 dia',
}

export const UNIT_LABELS: Record<CustomUnit, string> = { min: 'minutos', h: 'horas', d: 'dias' }

const UNIT_MINUTES: Record<CustomUnit, number> = { min: 1, h: 60, d: 1440 }
const CUSTOM_MIN = 1
const CUSTOM_MAX = 999
const LAST_MINUTE = '23:59'
const DEFAULT_START = '09:00'
export const TITLE_MAX_LENGTH = 120

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function toClock(totalMinutes: number): string {
  return `${pad(Math.floor(totalMinutes / 60))}:${pad(totalMinutes % 60)}`
}

function clock(time: string | null): string {
  return time === null ? '' : time.slice(0, 5)
}

export function defaultEndTime(start: string): string {
  const end = toMinutes(start) + 60
  return end > toMinutes(LAST_MINUTE) ? LAST_MINUTE : toClock(end)
}

function noticeMinutes(values: TaskFormValues): number | null {
  if (!values.hasTime || !values.hasNotice) return null
  if (values.noticePreset !== 'outro') return Number(values.noticePreset)
  const amount = Number(values.customAmount)
  if (!Number.isInteger(amount)) return Number.NaN
  return amount * UNIT_MINUTES[values.customUnit]
}

function customAmountIsValid(values: TaskFormValues): boolean {
  const amount = Number(values.customAmount)
  return values.customAmount.trim() !== '' && Number.isInteger(amount) && amount >= CUSTOM_MIN && amount <= CUSTOM_MAX
}

function localMoment(date: ISODate, time: string): Date {
  const [year, month, day] = date.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(year, month - 1, day, hours, minutes)
}

export function noticeMoment(date: ISODate, start: string, minutes: number): { date: ISODate; time: string } {
  const moment = localMoment(date, start)
  moment.setMinutes(moment.getMinutes() - minutes)
  return {
    date: `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`,
    time: `${pad(moment.getHours())}:${pad(moment.getMinutes())}`,
  }
}

export function describeNotice(values: TaskFormValues, today: ISODate): string | null {
  const minutes = noticeMinutes(values)
  if (minutes === null || Number.isNaN(minutes) || minutes <= 0 || !values.start) return null
  const when = noticeMoment(values.date, values.start, minutes)
  const distance = daysBetween(today, when.date)
  const dayLabel =
    distance === 0 ? 'hoje' : distance === 1 ? 'amanhã' : distance === -1 ? 'ontem' : `${formatDayLong(when.date).toLowerCase()}, ${formatDayShort(when.date)}`
  return `Você recebe o aviso ${dayLabel}, às ${when.time}.`
}

export function validateTask(values: TaskFormValues, now: Date = new Date()): TaskFormError[] {
  const errors: TaskFormError[] = []
  if (values.title.trim() === '') errors.push({ field: 'title', message: 'Dê um nome para a tarefa.' })
  if (values.hasTime && values.start && values.end && toMinutes(values.end) <= toMinutes(values.start)) {
    errors.push({ field: 'end', message: 'O fim precisa ser depois do início.' })
  }
  if (values.hasTime && values.hasNotice) {
    if (values.noticePreset === 'outro' && !customAmountIsValid(values)) {
      errors.push({ field: 'notify', message: `Escolha um número de ${CUSTOM_MIN} a ${CUSTOM_MAX}.` })
    } else if (values.start) {
      const minutes = noticeMinutes(values) ?? 0
      if (localMoment(values.date, values.start).getTime() - minutes * 60000 <= now.getTime()) {
        errors.push({ field: 'notify', message: 'Esse aviso já passou. Escolha um horário ou antecedência menor.' })
      }
    }
  }
  return errors
}

export function emptyTaskForm(date: ISODate, startTime: string | null = null): TaskFormValues {
  const start = startTime === null ? DEFAULT_START : clock(startTime)
  return {
    title: '',
    date,
    hasTime: startTime !== null,
    start,
    end: defaultEndTime(start),
    hasNotice: false,
    noticePreset: '15',
    customAmount: '2',
    customUnit: 'h',
    color: 'rosa',
  }
}

function presetFor(minutes: number): Pick<TaskFormValues, 'noticePreset' | 'customAmount' | 'customUnit'> {
  const preset = NOTICE_PRESETS.find((value) => Number(value) === minutes)
  if (preset) return { noticePreset: preset, customAmount: '2', customUnit: 'h' }
  if (minutes % 1440 === 0) return { noticePreset: 'outro', customAmount: String(minutes / 1440), customUnit: 'd' }
  if (minutes % 60 === 0) return { noticePreset: 'outro', customAmount: String(minutes / 60), customUnit: 'h' }
  return { noticePreset: 'outro', customAmount: String(minutes), customUnit: 'min' }
}

function isTaskColor(value: string): value is TaskColor {
  return ['rosa', 'pessego', 'mel', 'salvia', 'agua', 'ceu', 'lavanda', 'malva'].includes(value)
}

export function taskFormFromTask(task: Task): TaskFormValues {
  const base = emptyTaskForm(task.date, task.start_time)
  const start = task.start_time === null ? base.start : clock(task.start_time)
  return {
    ...base,
    title: task.title,
    start,
    end: task.end_time === null ? defaultEndTime(start) : clock(task.end_time),
    hasNotice: task.notify_minutes !== null,
    ...(task.notify_minutes === null ? {} : presetFor(task.notify_minutes)),
    color: isTaskColor(task.color) ? task.color : 'rosa',
  }
}

export function taskInputFrom(values: TaskFormValues): TaskInput {
  const minutes = noticeMinutes(values)
  return {
    title: values.title.trim(),
    date: values.date,
    startTime: values.hasTime ? values.start : null,
    endTime: values.hasTime ? values.end : null,
    notifyMinutes: minutes === null || Number.isNaN(minutes) ? null : minutes,
    color: values.color,
  }
}

export function isSameTaskForm(a: TaskFormValues, b: TaskFormValues): boolean {
  return JSON.stringify(taskInputFrom(a)) === JSON.stringify(taskInputFrom(b)) && a.title === b.title
}
