import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { HabitSheet } from './habit-sheet'

describe('HabitSheet', () => {
  it('cria hábito com níveis e apresenta cinco pares de nome/cor', () => {
    render(<HabitSheet onClose={vi.fn()} onSave={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Níveis'))
    expect(screen.getAllByRole('textbox')).toHaveLength(6)
    expect(screen.getAllByRole('combobox')).toHaveLength(5)
    expect(screen.getByLabelText('Nível 1').getAttribute('enterkeyhint')).toBe('next')
    expect(screen.getByLabelText('Nível 5').hasAttribute('enterkeyhint')).toBe(false)
    expect(screen.getByRole('button', { name: 'Salvar hábito' }).getAttribute('type')).toBe('submit')
    expect(screen.getByLabelText('Nome').getAttribute('maxlength')).toBe('32')
  })

  it('salva o formulário de hábito', () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(<HabitSheet onClose={vi.fn()} onSave={onSave} />)
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Alongar' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar hábito' }))
    expect(onSave).toHaveBeenCalledWith({ name: 'Alongar', color: 'agua', kind: 'yes_no', levels: [] })
  })

  it('nome só com espaços não salva e avisa', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(<HabitSheet onClose={vi.fn()} onSave={onSave} />)
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar hábito' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Dê um nome para o hábito.')
    expect(onSave).not.toHaveBeenCalled()
  })
})
