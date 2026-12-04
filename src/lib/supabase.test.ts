import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveAccessKey } from './access-key'
import { checkKey, getSupabase } from './supabase'

const rpc = vi.fn()
const abortSignal = vi.fn()

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({ rpc })),
}))

function builderOf(make: () => Promise<unknown>) {
  return {
    abortSignal: (signal: AbortSignal) => {
      abortSignal(signal)
      return make()
    },
  }
}

function answer(response: unknown) {
  rpc.mockReturnValueOnce(builderOf(() => Promise.resolve(response)))
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://exemplo.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_exemplo')
  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('checkKey', () => {
  it('true vira valid e manda a chave no cabeçalho x-planner-key', async () => {
    answer({ data: true, error: null, status: 200 })
    await expect(checkKey('pl_abc123')).resolves.toBe('valid')
    expect(rpc).toHaveBeenCalledWith('check_key')
    expect(createClient).toHaveBeenCalledWith(
      'https://exemplo.supabase.co',
      'sb_publishable_exemplo',
      {
        auth: { persistSession: false, autoRefreshToken: false, storageKey: expect.stringMatching(/^planner-auth-\d+$/) },
        global: { headers: { 'x-planner-key': 'pl_abc123' } },
      },
    )
  })

  it('false vira invalid', async () => {
    answer({ data: false, error: null, status: 200 })
    await expect(checkKey('pl_errada')).resolves.toBe('invalid')
  })

  it('fetch que rejeita vira offline', async () => {
    rpc.mockReturnValueOnce(builderOf(() => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(checkKey('pl_abc123')).resolves.toBe('offline')
  })

  it('erro de rede devolvido pela biblioteca (status 0) vira offline', async () => {
    answer({ data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 })
    await expect(checkKey('pl_abc123')).resolves.toBe('offline')
  })

  it('sem rede no aparelho vira offline sem chamar o servidor', async () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    await expect(checkKey('pl_abc123')).resolves.toBe('offline')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('erro 5xx vira offline: o servidor não disse que a chave está errada', async () => {
    answer({ data: null, error: { message: 'upstream' }, status: 503 })
    await expect(checkKey('pl_abc123')).resolves.toBe('offline')
  })

  it('qualquer resposta que não seja um booleano vira offline, nunca invalid', async () => {
    answer({ data: null, error: { message: 'not found' }, status: 404 })
    answer({ data: null, error: null, status: 200 })
    await expect(checkKey('pl_abc123')).resolves.toBe('offline')
    await expect(checkKey('pl_abc123')).resolves.toBe('offline')
  })

  it('chave fora do ASCII visível é invalid sem sair do aparelho', async () => {
    await expect(checkKey('chavé')).resolves.toBe('invalid')
    await expect(checkKey('')).resolves.toBe('invalid')
    expect(createClient).not.toHaveBeenCalled()
  })

  it('sem resposta em 6 s vira offline e aborta o pedido', async () => {
    vi.useFakeTimers()
    rpc.mockReturnValueOnce(builderOf(() => new Promise(() => {})))
    const result = checkKey('pl_abc123')
    await vi.advanceTimersByTimeAsync(5999)
    expect(abortSignal.mock.calls[0][0].aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await expect(result).resolves.toBe('offline')
    expect(abortSignal.mock.calls[0][0].aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
    vi.useRealTimers()
  })

  it('resposta a tempo limpa o cronômetro', async () => {
    vi.useFakeTimers()
    answer({ data: true, error: null, status: 200 })
    await expect(checkKey('pl_abc123')).resolves.toBe('valid')
    expect(vi.getTimerCount()).toBe(0)
    vi.useRealTimers()
  })

  it('configuração ausente vira offline, não apaga a chave de ninguém', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    await expect(checkKey('pl_abc123')).resolves.toBe('offline')
  })
})

describe('getSupabase', () => {
  it('sem chave guardada lança erro', () => {
    expect(() => getSupabase()).toThrow()
  })

  it('reaproveita o cliente enquanto a chave é a mesma e recria ao trocar', () => {
    saveAccessKey('pl_primeira')
    const first = getSupabase()
    expect(getSupabase()).toBe(first)
    expect(createClient).toHaveBeenCalledTimes(1)

    saveAccessKey('pl_segunda')
    getSupabase()
    expect(createClient).toHaveBeenCalledTimes(2)
    expect(createClient).toHaveBeenLastCalledWith(
      'https://exemplo.supabase.co',
      'sb_publishable_exemplo',
      {
        auth: { persistSession: false, autoRefreshToken: false, storageKey: expect.stringMatching(/^planner-auth-\d+$/) },
        global: { headers: { 'x-planner-key': 'pl_segunda' } },
      },
    )
  })

  it('cada cliente criado usa um storageKey próprio, para o auth-js não avisar de instâncias repetidas', async () => {
    saveAccessKey('pl_primeira')
    getSupabase()
    answer({ data: true, error: null, status: 200 })
    await checkKey('pl_abc123')
    answer({ data: true, error: null, status: 200 })
    await checkKey('pl_abc123')
    const storageKeys = vi.mocked(createClient).mock.calls.map(([, , options]) => options?.auth?.storageKey)
    expect(storageKeys).toHaveLength(3)
    expect(new Set(storageKeys).size).toBe(3)
  })
})
