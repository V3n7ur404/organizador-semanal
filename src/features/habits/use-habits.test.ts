import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchEntries, fetchHabits, setEntry } from './habits-api'
import { useHabits } from './use-habits'

vi.mock('./habits-api', () => ({ fetchEntries: vi.fn(), fetchHabits: vi.fn(), setEntry: vi.fn() }))

const range = { from: '2026-11-01', to: '2026-11-30' }
const habit = { id: 'h1', name: 'Água', start_date: '2026-11-01', color: 'agua', kind: 'yes_no', levels: [], archived_at: null, position: 0 }

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(fetchHabits).mockResolvedValue([habit] as never)
  vi.mocked(fetchEntries).mockResolvedValue([])
  vi.mocked(setEntry).mockResolvedValue()
})

afterEach(() => vi.useRealTimers())

describe('useHabits', () => {
  it('marca imediatamente e desfaz com aviso quando a gravação falha', async () => {
    vi.mocked(setEntry).mockRejectedValueOnce(new Error('offline'))
    const { result } = renderHook(() => useHabits(range))
    await waitFor(() => expect(result.current.statusById.h1?.status).toBe('ready'))

    act(() => result.current.toggle('h1', '2026-11-09'))
    expect(result.current.entries.has('h1|2026-11-09')).toBe(true)
    expect(result.current.confirmedEntries.has('h1|2026-11-09')).toBe(false)
    await waitFor(() => expect(result.current.statusById.h1).toMatchObject({ status: 'error', message: 'Não salvou. Tente de novo.' }))
    await waitFor(() => expect(result.current.entries.has('h1|2026-11-09')).toBe(false))
  })

  it('serializa toques rápidos e persiste o estado do último toque', async () => {
    let finish!: () => void
    vi.mocked(setEntry).mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve }))
    const { result } = renderHook(() => useHabits(range))
    await waitFor(() => expect(result.current.statusById.h1?.status).toBe('ready'))

    act(() => {
      result.current.toggle('h1', '2026-11-09')
      result.current.toggle('h1', '2026-11-09')
    })
    expect(setEntry).toHaveBeenCalledTimes(1)
    expect(result.current.entries.has('h1|2026-11-09')).toBe(false)
    await act(async () => finish())
    await waitFor(() => expect(setEntry).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.statusById.h1?.status).toBe('ready'))
    expect(setEntry).toHaveBeenLastCalledWith('h1', '2026-11-09', null)
    expect(result.current.confirmedEntries.has('h1|2026-11-09')).toBe(false)
  })

  it('só atualiza os registros confirmados depois da resposta do servidor', async () => {
    let finish!: () => void
    vi.mocked(setEntry).mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve }))
    const { result } = renderHook(() => useHabits(range))
    await waitFor(() => expect(result.current.statusById.h1?.status).toBe('ready'))

    act(() => result.current.toggle('h1', '2026-11-09'))
    expect(result.current.entries.size).toBe(1)
    expect(result.current.confirmedEntries.size).toBe(0)
    await act(async () => finish())
    await waitFor(() => expect(result.current.confirmedEntries.size).toBe(1))
  })

  it('avança o dia à meia-noite local, sem usar a data UTC', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 6, 22, 0))
    const { result } = renderHook(() => useHabits(range))
    expect(result.current.today).toBe('2026-11-06')
    act(() => vi.advanceTimersByTime(2 * 60 * 60 * 1000))
    expect(result.current.today).toBe('2026-11-07')
  })

  it('atualiza o dia quando a aba volta a ficar visível', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 6, 22, 0))
    const originalVisibility = document.visibilityState
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    const { result } = renderHook(() => useHabits(range))
    vi.setSystemTime(new Date(2026, 10, 7, 0, 1))
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    expect(result.current.today).toBe('2026-11-07')
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: originalVisibility })
  })
})
