import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NoteRow, Task } from '@/domain/note'
import { MonthScreen } from './month-screen'
import { fetchDaySummary, fetchMonthMarks } from './month-api'
import type { DaySummary, MonthMarks } from './month-api'

vi.mock('./month-api', () => ({ fetchMonthMarks: vi.fn(), fetchDaySummary: vi.fn() }))

const marksMock = vi.mocked(fetchMonthMarks)
const summaryMock = vi.mocked(fetchDaySummary)
const TODAY = '2026-11-06'

const MARKS: MonthMarks = {
  tasks: new Map([['2026-11-06', 3], ['2026-11-13', 1]]),
  notes: new Set(['2026-11-06', '2026-11-01']),
  habits: new Map([['2026-11-06', 2], ['2026-11-01', 1]]),
}

function row(title: string, state: NoteRow['state'], movedTo: string | null = null): NoteRow {
  return { task: { id: title, title } as Task, state, originDate: null, movedTo }
}

const SUMMARY: DaySummary = {
  rows: [row('Pagar a conta de luz', 'open'), row('Revisar orçamento', 'moved', '2026-11-10'), row('Regar as plantas', 'done')],
  body: 'Dia corrido.',
  habits: [
    { id: 'h1', name: 'Água', color: 'agua', levelName: null },
    { id: 'h2', name: 'Humor', color: 'mel', levelName: 'Bem' },
  ],
}

async function renderMonth(month = '2026-11') {
  marksMock.mockResolvedValue(MARKS)
  summaryMock.mockResolvedValue(SUMMARY)
  render(<MonthScreen month={month} today={TODAY} />)
  await screen.findByRole('button', { name: /^6 de novembro, sexta, 3 tarefas/ })
}

beforeEach(() => window.history.replaceState(null, '', '/mes'))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('MonthScreen: grade', () => {
  it('título, setas com rótulo do destino e dias de outro mês desativados', async () => {
    await renderMonth()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Novembro de 2026')
    expect(screen.getByRole('link', { name: 'Mês anterior, outubro de 2026' })).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Próximo mês, dezembro de 2026' })).not.toBeNull()
    const outside = screen.getByRole('button', { name: '1 de dezembro, terça, fora deste mês' }) as HTMLButtonElement
    expect(outside.disabled).toBe(true)
  })

  it('nome acessível do dia traz tarefas, anotação e hábitos; dia vazio diz "nada marcado"', async () => {
    await renderMonth()
    expect(screen.getByRole('button', { name: '6 de novembro, sexta, 3 tarefas, com anotação, 2 hábitos marcados' })).not.toBeNull()
    expect(screen.getByRole('button', { name: '1 de novembro, domingo, com anotação, 1 hábito marcado' })).not.toBeNull()
    expect(screen.getByRole('button', { name: '13 de novembro, sexta, 1 tarefa' })).not.toBeNull()
    expect(screen.getByRole('button', { name: '18 de novembro, quarta, nada marcado' })).not.toBeNull()
  })

  it('marca de tarefa só nos dias com tarefa da própria data', async () => {
    await renderMonth()
    const withTask = screen.getByRole('button', { name: /^13 de novembro/ })
    const without = screen.getByRole('button', { name: /^14 de novembro/ })
    expect(withTask.querySelector('.m-tarefa')).not.toBeNull()
    expect(without.querySelector('.m-tarefa')).toBeNull()
    expect(screen.getByRole('button', { name: /^6 de novembro/ }).querySelector('.m-nota')).not.toBeNull()
    expect(screen.getByRole('button', { name: /^13 de novembro/ }).querySelector('.m-nota')).toBeNull()
  })

  it('todo dia do mês abre diálogo, e hoje leva aria-current', async () => {
    await renderMonth()
    const days = screen.getAllByRole('button', { name: /de novembro/ })
    expect(days).toHaveLength(30)
    expect(days.every((day) => day.getAttribute('aria-haspopup') === 'dialog')).toBe(true)
    expect(screen.getByRole('button', { name: /^6 de novembro/ }).getAttribute('aria-current')).toBe('date')
  })

  it('mês fora do atual mostra "Voltar para hoje"; o atual não', async () => {
    await renderMonth()
    expect(screen.queryByRole('link', { name: 'Voltar para hoje' })).toBeNull()
    cleanup()
    await act(async () => {
      marksMock.mockResolvedValue(MARKS)
      render(<MonthScreen month="2026-12" today={TODAY} />)
    })
    expect(screen.getByRole('link', { name: 'Voltar para hoje' }).getAttribute('href')).toBe('/mes')
  })

  it('deslizar troca de mês', async () => {
    await renderMonth()
    const main = screen.getByRole('main')
    fireEvent.touchStart(main, { touches: [{ clientX: 300, clientY: 400 }] })
    fireEvent.touchEnd(main, { changedTouches: [{ clientX: 200, clientY: 405 }] })
    expect(window.location.pathname).toBe('/mes/2026-12')
  })
})

describe('MonthScreen: resumo do dia', () => {
  async function openSummary(name: RegExp, title = 'Sexta, 6 de novembro') {
    await renderMonth()
    fireEvent.click(screen.getByRole('button', { name }))
    return screen.findByRole('dialog', { name: title })
  }

  it('lista o que a nota mostra, só leitura, com estado em texto', async () => {
    const dialog = await openSummary(/^6 de novembro/)
    await within(dialog).findByText('Pagar a conta de luz')
    expect(within(dialog).getByText('Remarcada para terça, 10 nov')).not.toBeNull()
    expect(within(dialog).getByText('Concluída')).not.toBeNull()
    expect(within(dialog).getByText('1 aberta · 1 concluída · 1 remarcada')).not.toBeNull()
    expect(within(dialog).getByText('Aberta').querySelector('svg')).toBeNull()
    expect(within(dialog).queryByRole('checkbox')).toBeNull()
    expect(dialog.querySelectorAll('.leitura button, .leitura a')).toHaveLength(0)
    expect(summaryMock).toHaveBeenCalledWith('2026-11-06', TODAY)
  })

  it('mostra hábitos marcados, com o nome do nível, e a anotação', async () => {
    const dialog = await openSummary(/^6 de novembro/)
    await within(dialog).findByText('Humor: Bem')
    expect(within(dialog).getByText('Água')).not.toBeNull()
    expect(within(dialog).getByText('Dia corrido.')).not.toBeNull()
  })

  it('dia sem nada mostra o estado vazio, sem criar tarefa', async () => {
    await renderMonth()
    summaryMock.mockResolvedValue({ rows: [], body: '', habits: [] })
    fireEvent.click(screen.getByRole('button', { name: /^18 de novembro/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Quarta, 18 de novembro' })
    expect(await within(dialog).findByText('Nada marcado neste dia')).not.toBeNull()
    expect(within(dialog).queryByRole('button', { name: /criar|nova/i })).toBeNull()
  })

  it('"Abrir a nota do dia" navega para /dia/<data>', async () => {
    const dialog = await openSummary(/^13 de novembro/, 'Sexta, 13 de novembro')
    fireEvent.click(within(dialog).getByRole('link', { name: /Abrir a nota do dia/ }))
    expect(window.location.pathname).toBe('/dia/2026-11-13')
  })

  it('"Abrir a nota do dia" de hoje vai para a nota de hoje', async () => {
    const dialog = await openSummary(/^6 de novembro/)
    fireEvent.click(within(dialog).getByRole('link', { name: /Abrir a nota do dia/ }))
    expect(window.location.pathname).toBe('/')
  })

  it('erro ao carregar mostra aviso e tenta de novo', async () => {
    summaryMock.mockRejectedValueOnce(new Error('x'))
    await renderMonth()
    fireEvent.click(screen.getByRole('button', { name: /^6 de novembro/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Sexta, 6 de novembro' })
    expect(await within(dialog).findByRole('alert')).not.toBeNull()
    summaryMock.mockResolvedValue(SUMMARY)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tentar de novo' }))
    expect(await within(dialog).findByText('Pagar a conta de luz')).not.toBeNull()
  })
})
