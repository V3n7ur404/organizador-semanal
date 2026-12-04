import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { archiveHabit, createHabit, deleteHabit, updateHabit } from './habits-api'
import { useHabits } from './use-habits'
import { HabitsScreen } from './habits-screen'

vi.mock('./use-habits', () => ({ useHabits: vi.fn() }))
vi.mock('./habits-api', () => ({ archiveHabit: vi.fn(), createHabit: vi.fn(), deleteHabit: vi.fn(), updateHabit: vi.fn() }))

const habit = { id: 'h1', name: 'Água', color: 'agua', kind: 'yes_no', levels: [], start_date: '2026-11-01', archived_at: null, position: 0 }
const emptyState = { habits: [], entries: new Map(), confirmedEntries: new Map(), toggle: vi.fn(), setLevel: vi.fn(), statusById: {}, retry: vi.fn(), today: '2026-11-06' }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(useHabits).mockReturnValue(emptyState as never)
  vi.mocked(archiveHabit).mockResolvedValue()
  vi.mocked(createHabit).mockResolvedValue(habit as never)
  vi.mocked(deleteHabit).mockResolvedValue()
  vi.mocked(updateHabit).mockResolvedValue()
})

describe('HabitsScreen', () => {
  it('oferece criação no estado vazio', () => {
    render(<HabitsScreen today="2026-11-06" />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Novo hábito' })[0])
    expect(screen.getByRole('dialog', { name: 'Novo hábito' })).toBeDefined()
  })

  it('pede confirmação antes de apagar um hábito', async () => {
    vi.mocked(useHabits).mockReturnValue({ ...emptyState, habits: [habit] } as never)
    render(<HabitsScreen today="2026-11-06" />)
    fireEvent.click(screen.getByRole('button', { name: 'Opções de Água' }))
    fireEvent.click(screen.getByRole('button', { name: 'Apagar hábito' }))
    expect(screen.getByRole('alertdialog', { name: 'Apagar “Água”?' })).toBeDefined()
    expect(deleteHabit).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Apagar hábito' }))
    await waitFor(() => expect(deleteHabit).toHaveBeenCalledWith('h1'))
  })

  it('confirma arquivamento mantendo a ação separada da exclusão', async () => {
    vi.mocked(useHabits).mockReturnValue({ ...emptyState, habits: [habit] } as never)
    render(<HabitsScreen today="2026-11-06" />)
    fireEvent.click(screen.getByRole('button', { name: 'Opções de Água' }))
    fireEvent.click(screen.getByRole('button', { name: 'Arquivar hábito' }))
    expect(screen.getByRole('alertdialog', { name: 'Arquivar “Água”?' })).toBeDefined()
    fireEvent.click(screen.getAllByRole('button', { name: 'Arquivar hábito' })[0])
    await waitFor(() => expect(archiveHabit).toHaveBeenCalledWith('h1'))
  })
})
