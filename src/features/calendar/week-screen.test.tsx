import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '@/domain/note'
import { WeekScreen } from './week-screen'
import { fetchTasksInRange } from './week-api'

vi.mock('./week-api', () => ({ fetchTasksInRange: vi.fn() }))
vi.mock('@/features/note/note-api', () => ({
  TASK_COLORS: ['rosa', 'pessego', 'mel', 'salvia', 'agua', 'ceu', 'lavanda', 'malva'],
  createTask: vi.fn(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
  rescheduleTask: vi.fn(),
}))

const fetchMock = vi.mocked(fetchTasksInRange)
const TODAY = '2026-11-06'
let seq = 0

function task(title: string, date: string, start: string, end: string, patch: Partial<Task> = {}): Task {
  seq += 1
  return {
    id: `t${seq}`,
    title,
    date,
    start_time: `${start}:00`,
    end_time: `${end}:00`,
    notify_minutes: null,
    color: 'ceu',
    done_on: null,
    ...patch,
  } as Task
}

async function renderWeek(tasks: Task[], center = TODAY, today = TODAY) {
  fetchMock.mockResolvedValue(tasks)
  render(<WeekScreen center={center} today={today} />)
  await screen.findByRole('region', { name: /hoje|sexta|terça/i })
  await act(async () => {})
}

beforeEach(() => {
  seq = 0
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date(2026, 10, 6, 9, 40))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('WeekScreen: grade', () => {
  it('mostra o título da janela de 3 dias e as colunas com nome completo', async () => {
    await renderWeek([])
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('5 a 7 de novembro')
    expect(screen.getByRole('region', { name: 'sexta, 6 de novembro, hoje' })).not.toBeNull()
    expect(screen.getByRole('region', { name: 'quinta, 5 de novembro' })).not.toBeNull()
  })

  it('o bloco tem nome acessível completo, e a concluída diz "concluída" e leva check, sem tachado', async () => {
    await renderWeek([
      task('Dentista', TODAY, '10:30', '11:30'),
      task('Ligar para o banco', TODAY, '09:00', '09:30', { done_on: TODAY, color: 'pessego' }),
    ])
    expect(screen.getByRole('button', { name: 'Dentista, sexta, 6 de novembro, das 10:30 às 11:30' })).not.toBeNull()
    const done = screen.getByRole('button', { name: 'Ligar para o banco, sexta, 6 de novembro, das 09:00 às 09:30, concluída' })
    expect(done.classList.contains('feita')).toBe(true)
    expect(done.querySelector('svg.ok')).not.toBeNull()
  })

  it('tarefa aberta de 3 nov continua em 3 nov, mesmo com hoje = 6 nov', async () => {
    await renderWeek([task('Pagar a conta', '2026-11-03', '10:00', '10:30')], '2026-11-04', TODAY)
    const column = screen.getByRole('region', { name: 'terça, 3 de novembro' })
    expect(within(column).getByRole('button', { name: /Pagar a conta/ })).not.toBeNull()
  })

  it('bloco de 5 minutos ocupa uma linha inteira de meia hora (44 px)', async () => {
    await renderWeek([task('Remédio', TODAY, '09:00', '09:05')])
    const block = screen.getByRole('button', { name: /Remédio/ })
    expect(block.style.getPropertyValue('--n')).toBe('1')
  })

  it('os blocos vêm antes das células vazias no DOM e as células cobertas somem', async () => {
    await renderWeek([task('Dentista', TODAY, '10:30', '11:30')])
    const column = screen.getByRole('region', { name: 'sexta, 6 de novembro, hoje' })
    const buttons = [...column.querySelectorAll('button')]
    expect(buttons[0].classList.contains('bloco')).toBe(true)
    expect(buttons.slice(1).every((button) => button.classList.contains('cel'))).toBe(true)
    expect(within(column).queryByRole('button', { name: 'Nova tarefa, sexta, 6 de novembro, 10:30' })).toBeNull()
    expect(within(column).queryByRole('button', { name: 'Nova tarefa, sexta, 6 de novembro, 11:00' })).toBeNull()
    expect(within(column).getByRole('button', { name: 'Nova tarefa, sexta, 6 de novembro, 11:30' })).not.toBeNull()
  })
})

describe('WeekScreen: toques', () => {
  it('tocar em horário vazio abre a janela com dia e início preenchidos e fim 1 h depois', async () => {
    await renderWeek([])
    fireEvent.click(screen.getByRole('button', { name: 'Nova tarefa, sexta, 6 de novembro, 14:00' }))
    expect(screen.getByRole('dialog', { name: 'Nova tarefa' })).not.toBeNull()
    expect((screen.getByLabelText('Dia') as HTMLInputElement).value).toBe(TODAY)
    expect((screen.getByLabelText('Começa às') as HTMLInputElement).value).toBe('14:00')
    expect((screen.getByLabelText('Termina às') as HTMLInputElement).value).toBe('15:00')
  })

  it('tocar em bloco abre a tarefa para editar', async () => {
    await renderWeek([task('Dentista', TODAY, '10:30', '11:30')])
    fireEvent.click(screen.getByRole('button', { name: /Dentista/ }))
    expect(screen.getByRole('dialog', { name: 'Editar tarefa' })).not.toBeNull()
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Dentista')
  })

  it('mais de 2 no mesmo horário: o selo +N abre a lista do horário, e tocar numa tarefa abre a edição', async () => {
    await renderWeek([
      task('Unhas', TODAY, '15:00', '16:00', { color: 'rosa' }),
      task('Cabelo', TODAY, '15:00', '16:00', { color: 'salvia' }),
      task('Boleto', TODAY, '15:00', '15:30', { color: 'mel' }),
    ])
    const more = screen.getByRole('button', { name: /mais 1 tarefa no mesmo horário\. Abre a lista do horário/ })
    expect(more.textContent).toContain('+1')
    fireEvent.click(more)
    const list = screen.getByRole('dialog', { name: 'Sexta, 6 de novembro' })
    expect(within(list).getByText('Das 15:00 às 16:00 · 3 tarefas')).not.toBeNull()
    expect(within(list).getAllByRole('button').filter((button) => button.classList.contains('item-hora'))).toHaveLength(3)
    fireEvent.click(within(list).getByRole('button', { name: /Boleto/ }))
    expect(screen.queryByRole('dialog', { name: 'Sexta, 6 de novembro' })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Editar tarefa' })).not.toBeNull()
  })
})

describe('WeekScreen: linha de agora e navegação', () => {
  it('a linha de agora atualiza a cada minuto e ao voltar ao app, sem região viva', async () => {
    await renderWeek([])
    const pill = () => document.querySelector('.agora-pill')?.textContent
    const line = () => document.querySelector<HTMLElement>('.agora')
    expect(pill()).toBe('09:40')
    expect(Number(line()?.style.getPropertyValue('--agora'))).toBeCloseTo(3.333, 2)
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(pill()).toBe('09:41')
    vi.setSystemTime(new Date(2026, 10, 6, 9, 46))
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(pill()).toBe('09:46')
    const grid = document.querySelector('.grade-tudo')
    expect(grid?.querySelector('[aria-live], [role="status"]')).toBeNull()
    expect(line()?.getAttribute('aria-hidden')).toBe('true')
  })

  it('sem hoje na janela não há linha de agora e aparece "Voltar para hoje"', async () => {
    await renderWeek([], '2026-11-20', TODAY)
    expect(document.querySelector('.agora')).toBeNull()
    expect(screen.getByRole('link', { name: 'Voltar para hoje' }).getAttribute('href')).toBe('/semana')
  })

  it('as setas pulam 3 dias e a tira marca os 7 dias da semana', async () => {
    await renderWeek([])
    expect(screen.getByRole('link', { name: 'Dias seguintes, 8 a 10 de novembro' }).getAttribute('href')).toBe('/semana/2026-11-09')
    expect(screen.getByRole('link', { name: 'Dias anteriores, 2 a 4 de novembro' }).getAttribute('href')).toBe('/semana/2026-11-03')
    const strip = screen.getByRole('navigation', { name: /Dias da semana/ })
    expect(within(strip).getAllByRole('link')).toHaveLength(7)
    expect(within(strip).getByRole('link', { name: /^dom 1,/ })).not.toBeNull()
  })

  it('deslizar para a esquerda avança 3 dias e para a direita volta 3 dias; hoje sem data na URL', async () => {
    await renderWeek([])
    const main = screen.getByRole('main')
    fireEvent.touchStart(main, { touches: [{ clientX: 300, clientY: 400 }] })
    fireEvent.touchEnd(main, { changedTouches: [{ clientX: 200, clientY: 410 }] })
    expect(window.location.pathname).toBe('/semana/2026-11-09')
    fireEvent.touchStart(main, { touches: [{ clientX: 100, clientY: 400 }] })
    fireEvent.touchEnd(main, { changedTouches: [{ clientX: 200, clientY: 400 }] })
    expect(window.location.pathname).toBe('/semana/2026-11-03')
  })

  it('falha ao carregar mostra o aviso e tenta de novo', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    render(<WeekScreen center={TODAY} today={TODAY} />)
    expect(await screen.findByText('Sem conexão. Tente de novo.')).not.toBeNull()
    fetchMock.mockResolvedValue([])
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('region', { name: /hoje/ })).not.toBeNull()
  })
})
