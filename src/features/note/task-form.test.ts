import { describe, expect, it } from 'vitest'
import {
  defaultEndTime,
  describeNotice,
  emptyTaskForm,
  isSameTaskForm,
  taskFormFromTask,
  taskInputFrom,
  validateTask,
} from './task-form'
import type { TaskFormValues } from './task-form'
import type { Task } from '@/domain/note'

const NOW = new Date(2026, 10, 6, 9, 0)

function form(patch: Partial<TaskFormValues> = {}): TaskFormValues {
  return { ...emptyTaskForm('2026-11-06'), title: 'Dentista', ...patch }
}

describe('defaultEndTime', () => {
  it('soma uma hora', () => expect(defaultEndTime('10:30')).toBe('11:30'))
  it('satura em 23:59 perto da meia-noite', () => expect(defaultEndTime('23:30')).toBe('23:59'))
})

describe('validateTask', () => {
  it('nome vazio ou só espaços dá erro em title', () => {
    for (const title of ['', '   ']) {
      expect(validateTask(form({ title }), NOW)).toEqual([{ field: 'title', message: 'Dê um nome para a tarefa.' }])
    }
  })

  it('fim igual ou antes do início dá erro em end', () => {
    const errors = validateTask(form({ hasTime: true, start: '10:30', end: '10:30' }), NOW)
    expect(errors).toEqual([{ field: 'end', message: 'O fim precisa ser depois do início.' }])
    expect(validateTask(form({ hasTime: true, start: '10:30', end: '09:00' }), NOW)).toHaveLength(1)
  })

  it('sem horário, ignora fim e aviso', () => {
    expect(validateTask(form({ hasTime: false, start: '10:30', end: '09:00', hasNotice: true }), NOW)).toEqual([])
  })

  it('aviso personalizado fora de 1 a 999 dá erro em notify', () => {
    for (const customAmount of ['0', '1000', '', '1,5', '-2']) {
      const errors = validateTask(
        form({ hasTime: true, start: '10:30', end: '11:30', hasNotice: true, noticePreset: 'outro', customAmount }),
        NOW,
      )
      expect(errors).toEqual([{ field: 'notify', message: 'Escolha um número de 1 a 999.' }])
    }
  })

  it('aviso que já teria passado dá erro em notify', () => {
    const errors = validateTask(
      form({ hasTime: true, start: '09:10', end: '10:00', hasNotice: true, noticePreset: '15' }),
      NOW,
    )
    expect(errors).toEqual([
      { field: 'notify', message: 'Esse aviso já passou. Escolha um horário ou antecedência menor.' },
    ])
  })

  it('tarefa válida não tem erro', () => {
    const values = form({ hasTime: true, start: '10:30', end: '11:30', hasNotice: true, noticePreset: '15' })
    expect(validateTask(values, NOW)).toEqual([])
  })
})

describe('describeNotice', () => {
  it('diz quando o aviso chega', () => {
    const values = form({ hasTime: true, start: '10:30', hasNotice: true, noticePreset: '15' })
    expect(describeNotice(values, '2026-11-06')).toBe('Você recebe o aviso hoje, às 10:15.')
  })

  it('atravessa a meia-noite com 1 dia de antecedência', () => {
    const values = form({ hasTime: true, start: '08:00', hasNotice: true, noticePreset: '1440' })
    expect(describeNotice(values, '2026-11-06')).toBe('Você recebe o aviso ontem, às 08:00.')
  })

  it('sem horário ou sem aviso não descreve', () => {
    expect(describeNotice(form({ hasTime: false, hasNotice: true }), '2026-11-06')).toBeNull()
    expect(describeNotice(form({ hasTime: true, hasNotice: false }), '2026-11-06')).toBeNull()
  })
})

describe('taskInputFrom e taskFormFromTask', () => {
  it('sem horário grava horário e aviso nulos', () => {
    const input = taskInputFrom(form({ hasTime: false, hasNotice: true }))
    expect(input).toMatchObject({ startTime: null, endTime: null, notifyMinutes: null, title: 'Dentista' })
  })

  it('aviso personalizado vira minutos', () => {
    const input = taskInputFrom(
      form({ hasTime: true, hasNotice: true, noticePreset: 'outro', customAmount: '2', customUnit: 'h' }),
    )
    expect(input.notifyMinutes).toBe(120)
  })

  it('reconstrói o formulário a partir da tarefa e reconhece que nada mudou', () => {
    const task = {
      id: 't1',
      title: 'Dentista',
      date: '2026-11-06',
      start_time: '10:30:00',
      end_time: '11:30:00',
      notify_minutes: 180,
      color: 'mel',
    } as Task
    const values = taskFormFromTask(task)
    expect(values).toMatchObject({
      hasTime: true,
      start: '10:30',
      end: '11:30',
      hasNotice: true,
      noticePreset: 'outro',
      customAmount: '3',
      customUnit: 'h',
      color: 'mel',
    })
    expect(isSameTaskForm(values, taskFormFromTask(task))).toBe(true)
    expect(isSameTaskForm(values, { ...values, title: 'Dentista ' })).toBe(false)
  })
})
