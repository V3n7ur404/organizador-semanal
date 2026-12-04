import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NoteRow } from '@/domain/note'
import { TaskRow } from './task-row'

const ROW = {
  state: 'open',
  originDate: null,
  movedTo: null,
  task: { id: 't1', title: 'Pagar conta', date: '2026-11-10', start_time: null, end_time: null, notify_minutes: null, done_on: null },
} as unknown as NoteRow
const WIDTH = 300

function pointer(type: 'pointerDown' | 'pointerMove' | 'pointerUp', target: Element, x: number, y = 0) {
  fireEvent[type](target, { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', button: 0 })
}

function drag(layer: Element, from: number, to: number) {
  pointer('pointerDown', layer, from)
  pointer('pointerMove', layer, from + (to - from) / 2)
  pointer('pointerMove', layer, to)
  pointer('pointerUp', layer, to)
}

function setup(props: { isRevealed?: boolean } = {}) {
  const onReveal = vi.fn()
  const onDelete = vi.fn()
  const view = render(
    <ul>
      <TaskRow row={ROW} day="2026-11-10" onToggleDone={vi.fn()} onReveal={onReveal} onDelete={onDelete} {...props} />
    </ul>,
  )
  const layer = view.container.querySelector('.tarefa-fio') as HTMLElement
  Object.defineProperty(layer, 'offsetWidth', { value: WIDTH })
  return { layer, onReveal, onDelete }
}

describe('TaskRow: arrastar para apagar', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('arrasto curto deixa o botão de excluir aberto, sem apagar', () => {
    const { layer, onReveal, onDelete } = setup()
    drag(layer, 250, 170)
    expect(onReveal).toHaveBeenCalledWith(true)
    act(() => void vi.advanceTimersByTime(500))
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('arrasto longo apaga a tarefa', () => {
    const { layer, onDelete } = setup()
    drag(layer, 280, 60)
    act(() => void vi.advanceTimersByTime(250))
    expect(onDelete).toHaveBeenCalledWith(ROW)
  })

  it('arrasto muito curto volta ao lugar', () => {
    const { layer, onReveal } = setup()
    drag(layer, 250, 230)
    expect(onReveal).toHaveBeenCalledWith(false)
  })

  it('arrasto na vertical não abre nada', () => {
    const { layer, onReveal } = setup()
    pointer('pointerDown', layer, 200, 0)
    pointer('pointerMove', layer, 195, 40)
    pointer('pointerUp', layer, 195, 40)
    expect(onReveal).not.toHaveBeenCalled()
  })

  it('com a linha aberta, tocar no botão apaga', () => {
    const { onDelete } = setup({ isRevealed: true })
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Pagar conta' }))
    act(() => void vi.advanceTimersByTime(250))
    expect(onDelete).toHaveBeenCalledWith(ROW)
  })

  it('fechada, a ação de excluir fica fora do alcance do leitor de tela', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'Excluir Pagar conta' })).toBeNull()
  })
})
