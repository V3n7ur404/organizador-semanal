import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToday } from './use-today'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 10, 6, 23, 59))
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useToday', () => {
  it('começa no dia do relógio do aparelho, no fuso local', () => {
    const { result } = renderHook(() => useToday())
    expect(result.current).toBe('2026-11-06')
  })

  it('ao voltar a ficar visível depois da virada do dia, passa para o novo dia', () => {
    const { result } = renderHook(() => useToday())
    vi.setSystemTime(new Date(2026, 10, 7, 0, 1))
    expect(result.current).toBe('2026-11-06')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current).toBe('2026-11-07')
  })

  it('com a página escondida, não recalcula', () => {
    const { result } = renderHook(() => useToday())
    vi.setSystemTime(new Date(2026, 10, 7, 0, 1))
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current).toBe('2026-11-06')
  })

  it('para de ouvir a visibilidade ao desmontar', () => {
    const { result, unmount } = renderHook(() => useToday())
    unmount()
    vi.setSystemTime(new Date(2026, 10, 7, 0, 1))
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current).toBe('2026-11-06')
  })
})
