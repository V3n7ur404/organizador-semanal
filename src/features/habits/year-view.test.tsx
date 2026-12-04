import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Habit } from './habits-api'
import { YearView } from './year-view'

const habit = { id: 'h1', name: 'Água', color: 'agua', kind: 'yes_no', levels: [], start_date: '2026-10-20', archived_at: null, position: 0 } as Habit

describe('YearView', () => {
  it('começa a grade no mês de criação e mostra só até o mês atual', () => {
    render(<YearView habit={habit} entries={new Map()} today="2026-11-06" onBack={vi.fn()} />)
    expect(screen.getByText('outubro')).toBeDefined()
    expect(screen.getByText('novembro')).toBeDefined()
    expect(screen.queryByText('janeiro')).toBeNull()
    expect(screen.getByText('Desde 20 de outubro')).toBeDefined()
  })
})
