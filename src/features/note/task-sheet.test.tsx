import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '@/domain/note'
import { enableReminders } from '@/lib/push'
import { createTask, deleteTask, rescheduleTask, updateTask } from './note-api'
import { TaskSheet } from './task-sheet'

vi.mock('@/lib/push', () => ({ enableReminders: vi.fn() }))
vi.mock('./note-api', () => ({
  TASK_COLORS: ['rosa', 'pessego', 'mel', 'salvia', 'agua', 'ceu', 'lavanda', 'malva'],
  createTask: vi.fn(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
  rescheduleTask: vi.fn(),
}))

const TODAY = '2099-11-06'
const createMock = vi.mocked(createTask)
const updateMock = vi.mocked(updateTask)
const deleteMock = vi.mocked(deleteTask)
const rescheduleMock = vi.mocked(rescheduleTask)

function task(patch: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Dentista',
    date: '2099-11-10',
    start_time: null,
    end_time: null,
    notify_minutes: null,
    color: 'rosa',
    done_on: null,
    ...patch,
  } as Task
}

function renderNew(onClose = vi.fn(), onChanged = vi.fn()) {
  render(<TaskSheet mode="new" initial={{ date: TODAY }} today={TODAY} onClose={onClose} onChanged={onChanged} />)
  return { onClose, onChanged }
}

function renderEdit(value: Task, onClose = vi.fn(), onChanged = vi.fn()) {
  render(<TaskSheet mode="edit" task={value} today={TODAY} onClose={onClose} onChanged={onChanged} />)
  return { onClose, onChanged }
}

const nameField = () => screen.getByLabelText('Nome') as HTMLInputElement
const save = () => screen.getByRole('button', { name: 'Salvar' })

beforeEach(() => {
  vi.mocked(enableReminders).mockResolvedValue({ ok: true })
  createMock.mockResolvedValue(task())
  updateMock.mockResolvedValue()
  deleteMock.mockResolvedValue()
  rescheduleMock.mockResolvedValue()
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('TaskSheet: nova tarefa', () => {
  it('Salvar fica ativo com nome vazio e o toque mostra o erro, foca o campo e não chama a API', () => {
    renderNew()
    expect((save() as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(save())
    const error = screen.getByText('Dê um nome para a tarefa.')
    expect(nameField().getAttribute('aria-invalid')).toBe('true')
    expect(nameField().getAttribute('aria-describedby')).toBe(error.closest('p')?.id)
    expect(document.activeElement).toBe(nameField())
    expect(createMock).not.toHaveBeenCalled()
  })

  it('Enter no Nome não envia', () => {
    renderNew()
    fireEvent.change(nameField(), { target: { value: 'Pão' } })
    const notPrevented = fireEvent.keyDown(nameField(), { key: 'Enter' })
    expect(notPrevented).toBe(false)
    expect(createMock).not.toHaveBeenCalled()
    expect(nameField().getAttribute('enterkeyhint')).toBe('done')
  })

  it('horário desligado esconde início, fim e notificação; ligar mostra as fichas e o aviso', async () => {
    renderNew()
    expect(screen.queryByLabelText('Começa às')).toBeNull()
    expect(screen.queryByRole('switch', { name: 'Notificação' })).toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: 'Horário' }))
    expect(screen.getByLabelText('Começa às')).not.toBeNull()
    expect(screen.getByLabelText('Termina às')).not.toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: 'Notificação' }))
    await screen.findByRole('radio', { name: '5 min' })
    for (const label of ['5 min', '10 min', '15 min', '30 min', '1 hora', '1 dia', 'Outro']) {
      expect(screen.getByRole('radio', { name: label })).not.toBeNull()
    }
    fireEvent.click(screen.getByRole('radio', { name: '30 min' }))
    fireEvent.change(screen.getByLabelText('Começa às'), { target: { value: '10:45' } })
    const status = screen.getAllByRole('status').find((node) => node.textContent?.includes('aviso'))
    expect(status?.textContent).toBe('Você recebe o aviso hoje, às 10:15.')
  })

  it('o fim acompanha o início quando ainda era o padrão', () => {
    renderNew()
    fireEvent.click(screen.getByRole('switch', { name: 'Horário' }))
    fireEvent.change(screen.getByLabelText('Começa às'), { target: { value: '23:30' } })
    expect((screen.getByLabelText('Termina às') as HTMLInputElement).value).toBe('23:59')
  })

  it('grava a tarefa, avisa a tela e fecha', async () => {
    const { onClose, onChanged } = renderNew()
    fireEvent.change(nameField(), { target: { value: '  Comprar pão ' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Sálvia' }))
    fireEvent.click(save())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(createMock).toHaveBeenCalledWith({
      title: 'Comprar pão',
      date: TODAY,
      startTime: null,
      endTime: null,
      notifyMinutes: null,
      color: 'salvia',
    })
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('falha ao gravar mantém a janela aberta, com o texto e o aviso', async () => {
    createMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const { onClose } = renderNew()
    fireEvent.change(nameField(), { target: { value: 'Pão' } })
    fireEvent.click(save())
    expect(await screen.findByText('Não salvou. Sem conexão.')).not.toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(nameField().value).toBe('Pão')
  })
})

describe('TaskSheet: editar tarefa', () => {
  it('tarefa concluída desativa o Dia, com explicação', () => {
    renderEdit(task({ done_on: '2099-11-06' }))
    expect((screen.getByLabelText('Dia') as HTMLInputElement).disabled).toBe(true)
    expect(screen.getByText(/Tarefa concluída não muda de dia/)).not.toBeNull()
  })

  it('mudar o dia de tarefa aberta remarca com o dia real de hoje, não com updateTask', async () => {
    const { onClose } = renderEdit(task({ date: '2099-11-10' }))
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '2099-11-12' } })
    fireEvent.click(save())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(rescheduleMock).toHaveBeenCalledWith('t1', '2099-11-12', TODAY)
    expect(updateMock).toHaveBeenCalledTimes(1)
    expect(updateMock.mock.calls[0][1]).not.toHaveProperty('date')
  })

  it('sem mudar o dia não remarca', async () => {
    const { onClose } = renderEdit(task())
    fireEvent.change(nameField(), { target: { value: 'Dentista novo' } })
    fireEvent.click(save())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(rescheduleMock).not.toHaveBeenCalled()
  })

  it('o aviso já vencido de uma tarefa não bloqueia mudar só o nome', async () => {
    const old = task({ date: '2020-01-10', start_time: '10:00:00', end_time: '11:00:00', notify_minutes: 15 })
    const { onClose } = renderEdit(old)
    fireEvent.change(nameField(), { target: { value: 'Novo nome' } })
    fireEvent.click(save())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(updateMock).toHaveBeenCalled()
  })
})

describe('TaskSheet: fechar e apagar', () => {
  it('fechar sem alteração fecha direto', () => {
    const { onClose } = renderNew()
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('fechar com alteração pede confirmação de descarte', () => {
    const { onClose } = renderNew()
    fireEvent.change(nameField(), { target: { value: 'Algo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(onClose).not.toHaveBeenCalled()
    const confirm = screen.getByRole('alertdialog', { name: 'Descartar alterações?' })
    fireEvent.click(within(confirm).getByRole('button', { name: 'Continuar editando' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Descartar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('apagar abre a confirmação com foco em "Manter tarefa" e dois botões', async () => {
    const { onClose, onChanged } = renderEdit(task())
    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }))
    const confirm = screen.getByRole('alertdialog', { name: 'Apagar “Dentista”?' })
    expect(within(confirm).getAllByRole('button').map((button) => button.textContent)).toEqual(['Apagar tarefa', 'Manter tarefa'])
    expect(document.activeElement).toBe(within(confirm).getByRole('button', { name: 'Manter tarefa' }))
    fireEvent.click(within(confirm).getByRole('button', { name: 'Apagar tarefa' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(deleteMock).toHaveBeenCalledWith('t1')
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('falha ao apagar mostra o aviso e mantém a tarefa', async () => {
    deleteMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const { onClose } = renderEdit(task())
    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Apagar tarefa' }))
    expect(await screen.findByText('Não apagou. Sem conexão.')).not.toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })
})
