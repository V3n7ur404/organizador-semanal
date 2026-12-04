import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getSupabase } from '@/lib/supabase'
import { archiveHabit, createHabit, deleteHabit, fetchEntries, fetchHabits, setEntry, updateHabit } from './habits-api'

vi.mock('@/lib/supabase', () => ({ getSupabase: vi.fn() }))

const calls: unknown[][] = []
let result: { data: unknown; error: null }
const query = {
  select: (...args: unknown[]) => { calls.push(['select', ...args]); return query },
  is: (...args: unknown[]) => { calls.push(['is', ...args]); return query },
  order: (...args: unknown[]) => { calls.push(['order', ...args]); return query },
  limit: (...args: unknown[]) => { calls.push(['limit', ...args]); return query },
  insert: (...args: unknown[]) => { calls.push(['insert', ...args]); return query },
  update: (...args: unknown[]) => { calls.push(['update', ...args]); return query },
  delete: (...args: unknown[]) => { calls.push(['delete', ...args]); return query },
  upsert: (...args: unknown[]) => { calls.push(['upsert', ...args]); return query },
  eq: (...args: unknown[]) => { calls.push(['eq', ...args]); return query },
  gte: (...args: unknown[]) => { calls.push(['gte', ...args]); return query },
  lte: (...args: unknown[]) => { calls.push(['lte', ...args]); return query },
  single: () => { calls.push(['single']); return query },
  then: (resolve: (value: typeof result) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject),
}

beforeEach(() => {
  vi.clearAllMocks()
  calls.length = 0
  result = { data: [], error: null }
  vi.mocked(getSupabase).mockReturnValue({ from: (table: string) => { calls.push(['from', table]); return query } } as never)
})

describe('habits API', () => {
  it('lista hábitos ativos em ordem e grava criação no próximo lugar', async () => {
    result = { data: [{ position: 4 }], error: null }
    await fetchHabits()
    expect(calls).toEqual([['from', 'habits'], ['select', '*'], ['is', 'archived_at', null], ['order', 'position']])

    calls.length = 0
    result = { data: [{ position: 4 }], error: null }
    await createHabit({ name: 'Água', color: 'agua', kind: 'yes_no', levels: [] })
    expect(calls).toContainEqual(['insert', expect.objectContaining({ name: 'Água', position: 5, start_date: expect.any(String) })])
  })

  it('edita, arquiva e apaga o hábito pelo id', async () => {
    await updateHabit('h1', { name: 'Leitura' })
    await archiveHabit('h1')
    await deleteHabit('h1')
    expect(calls).toContainEqual(['update', { name: 'Leitura' }])
    expect(calls).toContainEqual(['update', { archived_at: expect.any(String) }])
    expect(calls).toContainEqual(['delete'])
    expect(calls.filter(([method]) => method === 'eq')).toEqual([['eq', 'id', 'h1'], ['eq', 'id', 'h1'], ['eq', 'id', 'h1']])
  })

  it('busca entradas no período e usa upsert ou delete para marcar', async () => {
    await fetchEntries('2026-11-01', '2026-11-30')
    await setEntry('h1', '2026-11-06', 3)
    await setEntry('h1', '2026-11-06', null)
    expect(calls).toContainEqual(['gte', 'date', '2026-11-01'])
    expect(calls).toContainEqual(['lte', 'date', '2026-11-30'])
    expect(calls).toContainEqual(['upsert', { habit_id: 'h1', date: '2026-11-06', level: 3 }])
    expect(calls).toContainEqual(['delete'])
    expect(calls.filter(([method]) => method === 'eq')).toEqual([['eq', 'habit_id', 'h1'], ['eq', 'date', '2026-11-06']])
  })
})
