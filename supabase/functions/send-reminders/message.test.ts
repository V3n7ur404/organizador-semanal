import { describe, expect, it } from 'vitest'
import {
  buildReminderMessage,
  classifyStatus,
  PUSH_WINDOW_SECONDS,
  pushTtlSeconds,
  shouldRelease,
  type ReminderTask,
} from './message.ts'

const task = (notify_minutes: number, start_time = '10:30:00'): ReminderTask => ({
  id: 'abc-123',
  title: 'Dentista',
  date: '2026-11-10',
  start_time,
  notify_minutes,
  notify_at: '2026-11-10T13:15:00Z',
})

describe('buildReminderMessage', () => {
  it('monta o aviso de 15 min com título, rota do dia e tag da tarefa', () => {
    expect(buildReminderMessage(task(15))).toEqual({
      title: 'Dentista',
      body: 'Às 10:30, em 15 min',
      url: '/dia/2026-11-10',
      tag: 'task-abc-123',
    })
  })

  it.each([
    [5, 'Às 10:30, em 5 min'],
    [10, 'Às 10:30, em 10 min'],
    [30, 'Às 10:30, em 30 min'],
    [45, 'Às 10:30, em 45 min'],
    [60, 'Às 10:30, em 1 hora'],
    [90, 'Às 10:30, em 1 h 30 min'],
    [120, 'Às 10:30, em 2 horas'],
    [1440, 'Às 10:30, em 1 dia'],
    [2880, 'Às 10:30, em 2 dias'],
    [1500, 'Às 10:30, em 1 dia e 1 h'],
    [10080, 'Às 10:30, em 7 dias'],
    [1470, 'Às 10:30, em 1 dia e 30 min'],
    [1530, 'Às 10:30, em 1 dia e 1 h 30 min'],
  ])('aviso de %i min vira "%s"', (minutes, body) => {
    expect(buildReminderMessage(task(minutes)).body).toBe(body)
  })

  it('aceita horário com ou sem segundos', () => {
    expect(buildReminderMessage(task(15, '09:05')).body).toBe('Às 09:05, em 15 min')
    expect(buildReminderMessage(task(15, '09:05:00')).body).toBe('Às 09:05, em 15 min')
  })
})

describe('pushTtlSeconds', () => {
  const notifyAt = '2026-11-10T13:15:00Z'
  const at = (secondsAfter: number) => new Date(Date.parse(notifyAt) + secondsAfter * 1000)

  it('usa a janela inteira quando o claim é imediato', () => {
    expect(pushTtlSeconds(notifyAt, at(0))).toBe(PUSH_WINDOW_SECONDS)
  })

  it('desconta o atraso desde notify_at', () => {
    expect(pushTtlSeconds(notifyAt, at(300))).toBe(600)
  })

  it('nunca passa de uma janela nem fica abaixo de 60 s', () => {
    expect(pushTtlSeconds(notifyAt, at(-30))).toBe(PUSH_WINDOW_SECONDS)
    expect(pushTtlSeconds(notifyAt, at(890))).toBe(60)
    expect(pushTtlSeconds(notifyAt, at(5000))).toBe(60)
  })
})

describe('classifyStatus', () => {
  it.each([
    [404, 'gone'],
    [410, 'gone'],
    [429, 'transient'],
    [500, 'transient'],
    [503, 'transient'],
    [400, 'permanent'],
    [401, 'permanent'],
    [403, 'permanent'],
    [413, 'permanent'],
  ])('HTTP %i é %s', (status, kind) => {
    expect(classifyStatus(status)).toBe(kind)
  })
})

describe('shouldRelease', () => {
  it('devolve à fila quando nada foi entregue e houve erro passageiro', () => {
    expect(shouldRelease(['transient'])).toBe(true)
    expect(shouldRelease(['gone', 'transient', 'permanent'])).toBe(true)
  })

  it('não devolve quando ao menos um envio chegou', () => {
    expect(shouldRelease(['sent', 'transient'])).toBe(false)
  })

  it('não devolve quando as falhas são permanentes ou as assinaturas morreram', () => {
    expect(shouldRelease(['permanent'])).toBe(false)
    expect(shouldRelease(['gone', 'permanent'])).toBe(false)
    expect(shouldRelease(['gone'])).toBe(false)
    expect(shouldRelease([])).toBe(false)
  })
})
