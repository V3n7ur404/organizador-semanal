import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HabitStrip } from './habit-strip'
import { useHabits } from '@/features/habits/use-habits'

vi.mock('@/features/habits/use-habits', () => ({ useHabits: vi.fn() }))

const agua = { id: 'agua', name: 'Água', color: 'agua', kind: 'yes_no', levels: [], start_date: '2026-11-01', archived_at: null, position: 0 }
const humor = { id: 'humor', name: 'Humor', color: 'lavanda', kind: 'levels', levels: [{ name: 'Ótimo', color: 'salvia' }, { name: 'Bem', color: 'agua' }], start_date: '2026-11-01', archived_at: null, position: 1 }
const toggle = vi.fn()
const setLevel = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(useHabits).mockReturnValue({
    habits: [agua, humor] as never,
    entries: new Map(),
    confirmedEntries: new Map(),
    toggle,
    setLevel,
    statusById: {},
    retry: vi.fn(),
    today: '2026-11-06',
  })
})

describe('HabitStrip', () => {
  it('usa nome e data no rótulo acessível e marca sim/não', () => {
    render(<HabitStrip day="2026-11-04" />)
    const mark = screen.getByRole('button', { name: 'Água, 4 de novembro' })
    expect(mark.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(mark)
    expect(toggle).toHaveBeenCalledWith('agua', '2026-11-04')
  })

  it('bloqueia dias anteriores à criação e dias futuros', () => {
    vi.mocked(useHabits).mockReturnValue({
      ...vi.mocked(useHabits).mock.results[0]?.value,
      habits: [agua],
      entries: new Map(),
      toggle,
      statusById: {},
      today: '2026-11-06',
    } as never)
    const { rerender } = render(<HabitStrip day="2026-10-31" />)
    expect(screen.getByRole('button', { name: 'Água, 31 de outubro' }).hasAttribute('disabled')).toBe(true)
    rerender(<HabitStrip day="2026-11-07" />)
    expect(screen.getByRole('button', { name: 'Água, 7 de novembro' }).hasAttribute('disabled')).toBe(true)
    expect(toggle).not.toHaveBeenCalled()
  })

  it('abre níveis e permite limpar o registro do dia', () => {
    vi.mocked(useHabits).mockReturnValue({
      habits: [humor] as never,
      entries: new Map([['humor|2026-11-06', { habit_id: 'humor', date: '2026-11-06', level: 2 }]]),
      confirmedEntries: new Map(), toggle, setLevel, statusById: {}, retry: vi.fn(), today: '2026-11-06',
    })
    render(<HabitStrip day="2026-11-06" />)
    expect(screen.getByRole('button', { name: 'Humor, 6 de novembro, Bem' })).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Humor, 6 de novembro, Bem' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remover registro do dia' }))
    expect(setLevel).toHaveBeenCalledWith('humor', '2026-11-06', null)
  })
})
