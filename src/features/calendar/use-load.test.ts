import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useLoad } from './use-load'

describe('useLoad com cacheKey', () => {
  it('na segunda abertura já mostra o dado guardado, sem passar por Carregando', async () => {
    const fetcher = vi.fn().mockResolvedValue('dado')
    const first = renderHook(() => useLoad(fetcher, 'mes|2026-11'))
    expect(first.result.current.load.status).toBe('loading')
    await waitFor(() => expect(first.result.current.load.status).toBe('ready'))
    first.unmount()

    const second = renderHook(() => useLoad(fetcher, 'mes|2026-11'))
    expect(second.result.current.load).toEqual({ status: 'ready', data: 'dado' })
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  })

  it('sem cacheKey sempre começa em Carregando', async () => {
    const fetcher = vi.fn().mockResolvedValue('dado')
    const first = renderHook(() => useLoad(fetcher))
    await waitFor(() => expect(first.result.current.load.status).toBe('ready'))
    first.unmount()
    const second = renderHook(() => useLoad(fetcher))
    expect(second.result.current.load.status).toBe('loading')
  })
})
