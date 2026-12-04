import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchDayNote } from '@/features/note/note-api'
import { getSupabase } from '@/lib/supabase'
import { fetchDaySummary, fetchMonthMarks } from './month-api'

vi.mock('@/lib/supabase', () => ({ getSupabase: vi.fn() }))
vi.mock('@/features/note/note-api', () => ({ fetchDayNote: vi.fn() }))

type Result = { data: unknown; error: Error | null }
type Call = [method: string, ...args: unknown[]]

const queryMethods = ['select', 'gte', 'lte', 'eq']

function fakeQuery(result: Result) {
  const calls: Call[] = []
  const query: Record<string, unknown> = {
    then: (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject),
  }
  for (const method of queryMethods) query[method] = (...args: unknown[]) => { calls.push([method, ...args]); return query }
  return { query, calls }
}

function fakeClient(results: Record<string, Result>) {
  const tables = new Map<string, ReturnType<typeof fakeQuery>>()
  const from = vi.fn((table: string) => {
    const current = fakeQuery(results[table] ?? { data: [], error: null })
    tables.set(table, current)
    return current.query
  })
  vi.mocked(getSupabase).mockReturnValue({ from } as never)
  return { callsOf: (table: string) => tables.get(table)?.calls ?? [] }
}

beforeEach(() => vi.clearAllMocks())

describe('fetchMonthMarks', () => {
  it('consulta apenas datas do mês e agrega marcas por data original', async () => {
    const client = fakeClient({
      tasks: { data: [{ date: '2026-11-06' }, { date: '2026-11-06' }, { date: '2026-11-09' }], error: null },
      day_notes: { data: [{ date: '2026-11-06' }, { date: '2026-11-15' }], error: null },
      habit_entries: { data: [{ date: '2026-11-06' }, { date: '2026-11-06' }, { date: '2026-11-30' }], error: null },
    })

    const marks = await fetchMonthMarks('2026-11')

    expect(client.callsOf('tasks')).toEqual([['select', 'date'], ['gte', 'date', '2026-11-01'], ['lte', 'date', '2026-11-30']])
    expect(client.callsOf('day_notes')).toEqual([['select', 'date'], ['gte', 'date', '2026-11-01'], ['lte', 'date', '2026-11-30']])
    expect(client.callsOf('habit_entries')).toEqual([['select', 'date'], ['gte', 'date', '2026-11-01'], ['lte', 'date', '2026-11-30']])
    expect(marks).toEqual({
      tasks: new Map([['2026-11-06', 2], ['2026-11-09', 1]]),
      notes: new Set(['2026-11-06', '2026-11-15']),
      habits: new Map([['2026-11-06', 2], ['2026-11-30', 1]]),
    })
  })

  it('rejeita quando uma consulta falha', async () => {
    fakeClient({ tasks: { data: null, error: new Error('sem conexão') } })
    await expect(fetchMonthMarks('2026-11')).rejects.toThrow('sem conexão')
  })
})

describe('fetchDaySummary', () => {
  it('reaproveita as mesmas linhas da nota do dia e soma hábitos marcados', async () => {
    const rows = [{ task: { id: 't1' }, state: 'open', originDate: null, movedTo: null }] as never
    vi.mocked(fetchDayNote).mockResolvedValue({ rows, body: 'Consulta médica' })
    fakeClient({
      habit_entries: {
        data: [
          { habit_id: 'h1', level: 1, habit: { name: 'Água', color: 'agua', kind: 'yes-no', levels: [] } },
          { habit_id: 'h2', level: 3, habit: { name: 'Humor', color: 'mel', kind: 'levels', levels: [{ name: 'Baixo' }, { name: 'Médio' }, { name: 'Bem' }] } },
        ],
        error: null,
      },
    })

    await expect(fetchDaySummary('2026-11-06', '2026-11-06')).resolves.toEqual({
      rows,
      body: 'Consulta médica',
      habits: [
        { id: 'h1', name: 'Água', color: 'agua', levelName: null },
        { id: 'h2', name: 'Humor', color: 'mel', levelName: 'Bem' },
      ],
    })
    expect(fetchDayNote).toHaveBeenCalledWith('2026-11-06', '2026-11-06')
  })
})
