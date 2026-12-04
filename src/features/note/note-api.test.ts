import { PostgrestError } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Task, TaskMove } from '@/domain/note'
import { getSupabase } from '@/lib/supabase'
import { createTask, deleteTask, fetchDayNote, rescheduleTask, saveDayNote, setTaskDone, updateTask } from './note-api'
import type { TaskInput } from './note-api'

vi.mock('@/lib/supabase', () => ({ getSupabase: vi.fn() }))

type Result = { data: unknown; error: PostgrestError | null }
type Call = [method: string, ...args: unknown[]]

const DAY = '2026-11-06'
const TODAY = '2026-11-06'
const OK: Result = { data: null, error: null }
const NETWORK_ERROR: Result = {
  data: null,
  error: new PostgrestError({ message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' }),
}
const QUERY_METHODS = ['select', 'insert', 'upsert', 'update', 'delete', 'eq', 'lte', 'gte', 'gt', 'or', 'order', 'single', 'maybeSingle']

let sequence = 0

function buildTask(overrides: Partial<Task> = {}): Task {
  sequence += 1
  return {
    id: `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
    title: `Tarefa ${sequence}`,
    color: 'rosa',
    date: DAY,
    start_time: null,
    end_time: null,
    notify_minutes: null,
    notify_at: null,
    notified_at: null,
    done_on: null,
    created_at: '2026-11-01T10:00:00+00:00',
    ...overrides,
  }
}

function buildMove(task: Task, from: string, to: string, movedOn: string): TaskMove {
  sequence += 1
  return {
    id: `10000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
    task_id: task.id,
    from_date: from,
    to_date: to,
    moved_on: movedOn,
    created_at: '2026-11-06T13:00:00+00:00',
  }
}

function fakeQuery(result: Result) {
  const calls: Call[] = []
  const query: Record<string, unknown> = {
    then: (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  }
  for (const method of QUERY_METHODS) {
    query[method] = (...args: unknown[]) => {
      calls.push([method, ...args])
      return query
    }
  }
  return { query, calls }
}

function fakeClient(results: Partial<Record<string, Result>> = {}, rpcResult: Result = OK) {
  const tables = new Map<string, ReturnType<typeof fakeQuery>>()
  const rpc = vi.fn(() => Promise.resolve(rpcResult))
  const from = vi.fn((table: string) => {
    const fake = tables.get(table) ?? fakeQuery(results[table] ?? OK)
    tables.set(table, fake)
    return fake.query
  })
  vi.mocked(getSupabase).mockReturnValue({ from, rpc } as never)
  return { from, rpc, callsOf: (table: string) => tables.get(table)?.calls ?? [] }
}

function noteResults(tasks: Task[], moves: (TaskMove & { task: Task })[], body: string | null) {
  return {
    tasks: { data: tasks, error: null },
    task_moves: { data: moves, error: null },
    day_notes: { data: body === null ? null : { body }, error: null },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  sequence = 0
})

describe('fetchDayNote', () => {
  it('em hoje ou no passado pede tarefas com date <= dia e done_on nulo ou >= dia', async () => {
    const client = fakeClient(noteResults([], [], null))
    await fetchDayNote('2026-11-04', TODAY)
    expect(client.callsOf('tasks')).toEqual([
      ['select', '*'],
      ['lte', 'date', '2026-11-04'],
      ['or', 'done_on.is.null,done_on.gte.2026-11-04'],
    ])
  })

  it('em dia futuro pede só as tarefas com date igual ao dia', async () => {
    const client = fakeClient(noteResults([], [], null))
    await fetchDayNote('2026-11-10', TODAY)
    expect(client.callsOf('tasks')).toEqual([
      ['select', '*'],
      ['eq', 'date', '2026-11-10'],
    ])
  })

  it('pede os movimentos que cobrem o dia, com as tarefas deles, ordenados por moved_on e depois created_at', async () => {
    const client = fakeClient(noteResults([], [], null))
    await fetchDayNote(DAY, TODAY)
    expect(client.callsOf('task_moves')).toEqual([
      ['select', '*, task:tasks(*)'],
      ['lte', 'from_date', DAY],
      ['gte', 'moved_on', DAY],
      ['gt', 'to_date', DAY],
      ['order', 'moved_on'],
      ['order', 'created_at'],
    ])
  })

  it('pede a anotação do dia e devolve o corpo dela', async () => {
    const client = fakeClient(noteResults([], [], 'Comprar flores'))
    await expect(fetchDayNote(DAY, TODAY)).resolves.toMatchObject({ body: 'Comprar flores' })
    expect(client.callsOf('day_notes')).toEqual([
      ['select', 'body'],
      ['eq', 'date', DAY],
      ['maybeSingle'],
    ])
  })

  it('dia sem anotação devolve corpo vazio', async () => {
    fakeClient(noteResults([], [], null))
    await expect(fetchDayNote(DAY, TODAY)).resolves.toEqual({ rows: [], body: '' })
  })

  it('monta as linhas com as tarefas alcançadas e as remarcadas que vieram nos movimentos', async () => {
    const reached = buildTask({ date: DAY })
    const rescheduled = buildTask({ date: '2026-11-07' })
    const move = buildMove(rescheduled, '2026-11-03', '2026-11-07', DAY)
    fakeClient(noteResults([reached], [{ ...move, task: rescheduled }], null))
    const { rows } = await fetchDayNote(DAY, TODAY)
    expect(rows).toEqual([
      { task: reached, state: 'open', originDate: null, movedTo: null },
      { task: rescheduled, state: 'moved', originDate: '2026-11-03', movedTo: '2026-11-07' },
    ])
  })

  it('tarefa que veio nas duas consultas aparece uma vez só', async () => {
    const task = buildTask({ date: '2026-11-04' })
    const move = buildMove(task, '2026-11-05', '2026-11-09', TODAY)
    fakeClient(noteResults([task], [{ ...move, task }], null))
    const { rows } = await fetchDayNote('2026-11-05', TODAY)
    expect(rows).toEqual([{ task, state: 'open', originDate: '2026-11-04', movedTo: null }])
  })

  it('falha em qualquer consulta rejeita a promessa', async () => {
    fakeClient({ ...noteResults([], [], null), tasks: NETWORK_ERROR })
    await expect(fetchDayNote(DAY, TODAY)).rejects.toThrow('Failed to fetch')
  })
})

describe('createTask', () => {
  const input: TaskInput = {
    title: 'Dentista',
    date: DAY,
    startTime: null,
    endTime: null,
    notifyMinutes: null,
    color: 'salvia',
  }

  it('sem horário grava start_time, end_time e notify_minutes nulos e devolve a tarefa criada', async () => {
    const created = buildTask({ title: 'Dentista', color: 'salvia' })
    const client = fakeClient({ tasks: { data: created, error: null } })
    await expect(createTask(input)).resolves.toEqual(created)
    expect(client.callsOf('tasks')).toEqual([
      ['insert', { title: 'Dentista', color: 'salvia', date: DAY, start_time: null, end_time: null, notify_minutes: null }],
      ['select'],
      ['single'],
    ])
  })

  it('com horário grava início, fim e antecedência', async () => {
    const client = fakeClient({ tasks: { data: buildTask(), error: null } })
    await createTask({ ...input, startTime: '10:30', endTime: '11:30', notifyMinutes: 15 })
    expect(client.callsOf('tasks')[0]).toEqual([
      'insert',
      { title: 'Dentista', color: 'salvia', date: DAY, start_time: '10:30', end_time: '11:30', notify_minutes: 15 },
    ])
  })

  it('falha ao gravar rejeita a promessa', async () => {
    fakeClient({ tasks: NETWORK_ERROR })
    await expect(createTask(input)).rejects.toThrow('Failed to fetch')
  })
})

describe('updateTask', () => {
  it('regrava nome, cor e horário pela id, sem tocar na data', async () => {
    const client = fakeClient()
    await updateTask('tarefa-1', { title: 'Dentista', color: 'mel', startTime: '09:00', endTime: '10:00', notifyMinutes: 30 })
    expect(client.callsOf('tasks')).toEqual([
      ['update', { title: 'Dentista', color: 'mel', start_time: '09:00', end_time: '10:00', notify_minutes: 30 }],
      ['eq', 'id', 'tarefa-1'],
    ])
  })

  it('horário desligado limpa início, fim e antecedência', async () => {
    const client = fakeClient()
    await updateTask('tarefa-1', { title: 'Dentista', color: 'mel', startTime: null, endTime: null, notifyMinutes: null })
    expect(client.callsOf('tasks')[0]).toEqual([
      'update',
      { title: 'Dentista', color: 'mel', start_time: null, end_time: null, notify_minutes: null },
    ])
  })
})

describe('setTaskDone', () => {
  it('grava done_on com o dia recebido, pela id', async () => {
    const client = fakeClient()
    await setTaskDone('tarefa-1', '2026-11-05')
    expect(client.callsOf('tasks')).toEqual([
      ['update', { done_on: '2026-11-05' }],
      ['eq', 'id', 'tarefa-1'],
    ])
  })

  it('nulo reabre a tarefa', async () => {
    const client = fakeClient()
    await setTaskDone('tarefa-1', null)
    expect(client.callsOf('tasks')[0]).toEqual(['update', { done_on: null }])
  })
})

describe('deleteTask', () => {
  it('apaga pela id', async () => {
    const client = fakeClient()
    await deleteTask('tarefa-1')
    expect(client.callsOf('tasks')).toEqual([['delete'], ['eq', 'id', 'tarefa-1']])
  })
})

describe('rescheduleTask', () => {
  it('chama a RPC reschedule_task com a tarefa, a data nova e o dia de hoje', async () => {
    const client = fakeClient()
    await rescheduleTask('tarefa-1', '2026-11-08', TODAY)
    expect(client.rpc).toHaveBeenCalledWith('reschedule_task', { p_task: 'tarefa-1', p_to: '2026-11-08', p_today: TODAY })
    expect(client.from).not.toHaveBeenCalled()
  })

  it('erro da RPC rejeita a promessa', async () => {
    const refused = new PostgrestError({ message: 'tarefa concluída não muda de dia', details: '', hint: '', code: '23514' })
    fakeClient({}, { data: null, error: refused })
    await expect(rescheduleTask('tarefa-1', '2026-11-08', TODAY)).rejects.toThrow('tarefa concluída não muda de dia')
  })
})

describe('saveDayNote', () => {
  it('com texto faz upsert da linha do dia', async () => {
    const client = fakeClient()
    await saveDayNote(DAY, 'Comprar flores')
    expect(client.callsOf('day_notes')).toEqual([['upsert', { date: DAY, body: 'Comprar flores' }]])
  })

  it('com corpo vazio apaga a linha em vez de gravar', async () => {
    const client = fakeClient()
    await saveDayNote(DAY, '')
    expect(client.callsOf('day_notes')).toEqual([['delete'], ['eq', 'date', DAY]])
  })

  it('só espaço e quebra de linha conta como vazio', async () => {
    const client = fakeClient()
    await saveDayNote(DAY, ' \n\t')
    expect(client.callsOf('day_notes')).toEqual([['delete'], ['eq', 'date', DAY]])
  })

  it('falha ao salvar rejeita a promessa, para a tela avisar e manter o texto', async () => {
    fakeClient({ day_notes: NETWORK_ERROR })
    await expect(saveDayNote(DAY, 'Comprar flores')).rejects.toThrow('Failed to fetch')
  })
})
