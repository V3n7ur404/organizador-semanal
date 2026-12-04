import { describe, expect, it } from 'vitest'
import { noteRowsForDay } from './note'
import type { NoteRow, Task, TaskMove } from './note'
import type { ISODate } from '@/lib/dates'

const TODAY: ISODate = '2026-11-06'

let sequence = 0

function buildTask(overrides: Partial<Task> = {}): Task {
  sequence += 1
  return {
    id: `task-${sequence}`,
    title: `Tarefa ${sequence}`,
    color: 'rosa',
    date: TODAY,
    start_time: null,
    end_time: null,
    notify_minutes: null,
    notify_at: null,
    notified_at: null,
    done_on: null,
    created_at: '2026-11-01T09:00:00+00:00',
    ...overrides,
  }
}

function buildMove(
  task: Task,
  from: ISODate,
  to: ISODate,
  movedOn: ISODate,
  createdAt = '2026-11-01T09:00:00+00:00',
): TaskMove {
  sequence += 1
  return { id: `move-${sequence}`, task_id: task.id, from_date: from, to_date: to, moved_on: movedOn, created_at: createdAt }
}

function openRow(task: Task, originDate: ISODate | null = null): NoteRow {
  return { task, state: 'open', originDate, movedTo: null }
}

function doneRow(task: Task, originDate: ISODate | null = null): NoteRow {
  return { task, state: 'done', originDate, movedTo: null }
}

function movedRow(task: Task, movedTo: ISODate, originDate: ISODate | null = null): NoteRow {
  return { task, state: 'moved', originDate, movedTo }
}

describe('noteRowsForDay', () => {
  it('tarefa aberta de um dia não aberto aparece hoje com a data de origem', () => {
    const task = buildTask({ date: '2026-11-03' })
    expect(noteRowsForDay([task], [], '2026-11-06', TODAY)).toEqual([openRow(task, '2026-11-03')])
  })

  it('tarefa do próprio dia não tem data de origem', () => {
    const task = buildTask({ date: TODAY })
    expect(noteRowsForDay([task], [], TODAY, TODAY)).toEqual([openRow(task)])
  })

  it('concluída em 5 nov: marcada em 5, aberta em 4 e ausente em 6', () => {
    const task = buildTask({ date: '2026-11-03', done_on: '2026-11-05' })
    const on = (day: ISODate) => noteRowsForDay([task], [], day, TODAY)
    expect(on('2026-11-05')).toEqual([doneRow(task, '2026-11-03')])
    expect(on('2026-11-04')).toEqual([openRow(task, '2026-11-03')])
    expect(on('2026-11-06')).toEqual([])
  })

  it('tarefa futura de 10 nov aparece só em 10 nov', () => {
    const task = buildTask({ date: '2026-11-10' })
    const on = (day: ISODate) => noteRowsForDay([task], [], day, TODAY)
    expect(on('2026-11-09')).toEqual([])
    expect(on('2026-11-10')).toEqual([openRow(task)])
    expect(on('2026-11-11')).toEqual([])
  })

  it('dia futuro não recebe pendência de hoje', () => {
    const task = buildTask({ date: '2026-11-03' })
    expect(noteRowsForDay([task], [], '2026-11-07', TODAY)).toEqual([])
  })

  it('nota antiga continua mostrando a tarefa aberta depois de concluída', () => {
    const task = buildTask({ date: '2026-11-03', done_on: '2026-11-05' })
    expect(noteRowsForDay([task], [], '2026-11-03', TODAY)).toEqual([openRow(task)])
  })

  it('remarcada uma vez: esmaecida de 3 a 5 nov, ausente em 6, aberta em 7', () => {
    const task = buildTask({ date: '2026-11-07' })
    const moves = [buildMove(task, '2026-11-03', '2026-11-07', '2026-11-05')]
    const on = (day: ISODate) => noteRowsForDay([task], moves, day, TODAY)
    expect(on('2026-11-03')).toEqual([movedRow(task, '2026-11-07')])
    expect(on('2026-11-04')).toEqual([movedRow(task, '2026-11-07', '2026-11-03')])
    expect(on('2026-11-05')).toEqual([movedRow(task, '2026-11-07', '2026-11-03')])
    expect(on('2026-11-06')).toEqual([])
    expect(on('2026-11-07')).toEqual([openRow(task)])
  })

  it('remarcada duas vezes: só o primeiro movimento cobre 3 e 4 nov', () => {
    const task = buildTask({ date: '2026-11-09' })
    const moves = [
      buildMove(task, '2026-11-03', '2026-11-07', '2026-11-04'),
      buildMove(task, '2026-11-07', '2026-11-09', '2026-11-06'),
    ]
    const on = (day: ISODate) => noteRowsForDay([task], moves, day, TODAY)
    expect(on('2026-11-03')).toEqual([movedRow(task, '2026-11-07')])
    expect(on('2026-11-04')).toEqual([movedRow(task, '2026-11-07', '2026-11-03')])
    expect(on('2026-11-05')).toEqual([])
    expect(on('2026-11-07')).toEqual([])
  })

  it('dois movimentos cobrindo o mesmo dia: vale o de moved_on mais recente', () => {
    const task = buildTask({ date: '2026-11-09' })
    const moves = [
      buildMove(task, '2026-11-05', '2026-11-07', '2026-11-05'),
      buildMove(task, '2026-11-07', '2026-11-04', '2026-11-05'),
      buildMove(task, '2026-11-04', '2026-11-09', '2026-11-06'),
    ]
    for (const order of [moves, moves.toReversed()]) {
      expect(noteRowsForDay([task], order, '2026-11-05', TODAY)).toEqual([
        movedRow(task, '2026-11-09', '2026-11-04'),
      ])
    }
  })

  it('empate em moved_on: vale o movimento criado por último, em qualquer ordem do array', () => {
    const task = buildTask({ date: '2026-11-09' })
    const moves = [
      buildMove(task, '2026-11-05', '2026-11-07', TODAY, '2026-11-06T13:00:00+00:00'),
      buildMove(task, '2026-11-07', '2026-11-05', TODAY, '2026-11-06T13:05:00+00:00'),
      buildMove(task, '2026-11-05', '2026-11-09', TODAY, '2026-11-06T13:10:00+00:00'),
    ]
    for (const order of [moves, moves.toReversed()]) {
      expect(noteRowsForDay([task], order, '2026-11-05', TODAY)).toEqual([movedRow(task, '2026-11-09')])
    }
  })

  it('dia futuro deixado antes de chegar não guarda marca', () => {
    const task = buildTask({ date: '2026-11-12' })
    const moves = [buildMove(task, '2026-11-10', '2026-11-12', '2026-11-06')]
    expect(noteRowsForDay([task], moves, '2026-11-10', TODAY)).toEqual([])
  })

  it('antecipada: aberta no novo dia, sem marca de remarcação', () => {
    const task = buildTask({ date: '2026-11-03' })
    const moves = [buildMove(task, '2026-11-07', '2026-11-03', '2026-11-02')]
    expect(noteRowsForDay([task], moves, '2026-11-03', TODAY)).toEqual([openRow(task)])
    expect(noteRowsForDay([task], moves, '2026-11-07', TODAY)).toEqual([])
  })

  it('ordena: com horário pelo início, sem horário, concluída por último', () => {
    const late = buildTask({ start_time: '10:30:00', end_time: '11:00:00' })
    const early = buildTask({ start_time: '08:00:00', end_time: '09:00:00' })
    const untimed = buildTask()
    const finished = buildTask({ start_time: '07:00:00', end_time: '07:30:00', done_on: TODAY })
    const tasks = [late, early, untimed, finished]
    expect(noteRowsForDay(tasks, [], TODAY, TODAY)).toEqual([
      openRow(early),
      openRow(late),
      openRow(untimed),
      doneRow(finished),
    ])
    expect(tasks).toEqual([late, early, untimed, finished])
  })

  it('remarcada fica entre as sem horário e as concluídas; empate por created_at', () => {
    const finished = buildTask({ done_on: TODAY, created_at: '2026-11-01T08:00:00+00:00' })
    const rescheduled = buildTask({ date: '2026-11-09', created_at: '2026-11-01T08:00:00+00:00' })
    const newer = buildTask({ created_at: '2026-11-02T08:00:00+00:00' })
    const older = buildTask({ created_at: '2026-11-01T08:00:00+00:00' })
    const moves = [buildMove(rescheduled, TODAY, '2026-11-09', TODAY)]
    expect(noteRowsForDay([finished, rescheduled, newer, older], moves, TODAY, TODAY)).toEqual([
      openRow(older),
      openRow(newer),
      movedRow(rescheduled, '2026-11-09'),
      doneRow(finished),
    ])
  })

  it('movimento de outra tarefa não marca esta', () => {
    const task = buildTask({ date: '2026-11-07' })
    const other = buildTask({ date: '2026-11-07' })
    const moves = [buildMove(other, '2026-11-03', '2026-11-07', '2026-11-05')]
    expect(noteRowsForDay([task], moves, '2026-11-03', TODAY)).toEqual([])
  })
})
