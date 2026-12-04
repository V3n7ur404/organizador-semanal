import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Habit, HabitEntry } from './habits-api'
import { HabitCard } from './habit-card'

const habit = { id: 'h1', name: 'Água', color: 'agua', kind: 'yes_no', levels: [], start_date: '2026-11-06', archived_at: null, position: 0 } as Habit
const entry: HabitEntry = { habit_id: 'h1', date: '2026-11-06', level: 1 }

describe('HabitCard', () => {
  it('conta dias ativos confirmados e bloqueia dias antes da criação e no futuro', () => {
    const entries = new Map([['h1|2026-11-06', entry]])
    render(<HabitCard habit={habit} entries={entries} confirmedEntries={entries} today="2026-11-06" month="2026-11" onToggle={vi.fn()} onLevel={vi.fn()} onYear={vi.fn()} onManage={vi.fn()} />)

    expect(screen.getByText('1 de 1 dias marcados')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Água, 6 de novembro' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Água, 5 de novembro' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'Água, 7 de novembro' }).hasAttribute('disabled')).toBe(true)
  })
})
