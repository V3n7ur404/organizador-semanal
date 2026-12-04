import { afterEach, describe, expect, it, vi } from 'vitest'
import { isOfflineError } from './offline'

afterEach(() => vi.restoreAllMocks())

describe('isOfflineError', () => {
  it('reconhece o TypeError do fetch', () => {
    expect(isOfflineError(new TypeError('Failed to fetch'))).toBe(true)
  })

  it('reconhece o objeto simples que o postgrest-js devolve quando o fetch cai', () => {
    expect(isOfflineError({ message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' })).toBe(true)
    expect(isOfflineError({ message: 'FetchError: request to ... failed' })).toBe(true)
  })

  it('não confunde erro do servidor com falta de rede', () => {
    expect(isOfflineError({ message: 'permission denied for table tasks', code: '42501' })).toBe(false)
    expect(isOfflineError(new Error('boom'))).toBe(false)
    expect(isOfflineError(null)).toBe(false)
  })

  it('considera off-line quando o navegador diz que está sem rede', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(isOfflineError(new Error('qualquer'))).toBe(true)
  })
})
