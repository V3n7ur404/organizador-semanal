import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveAccessKey } from './access-key'
import { enablePush, enableReminders, getPushState, sendTestPush, syncSubscription } from './push'
import { getSupabase } from './supabase'

vi.mock('./supabase', () => ({ getSupabase: vi.fn() }))

type Row = { endpoint: string; p256dh: string; auth: string; last_sent_at: string | null; last_error: string | null }

const ENDPOINT = 'https://push.example/abc'
const select = vi.fn()
const deleteRow = vi.fn()
const upsert = vi.fn()
const subscribe = vi.fn()
const getSubscription = vi.fn()
const requestPermission = vi.fn()

function fakeSubscription(endpoint = ENDPOINT, applicationServerKey?: ArrayBuffer) {
  return {
    endpoint,
    options: applicationServerKey === undefined ? undefined : { applicationServerKey },
    unsubscribe: vi.fn().mockResolvedValue(true),
    toJSON: () => ({ endpoint, keys: { p256dh: 'P256', auth: 'AUTH' } }),
  }
}

function fakeRow(overrides: Partial<Row> = {}): Row {
  return { endpoint: ENDPOINT, p256dh: 'P256', auth: 'AUTH', last_sent_at: null, last_error: null, ...overrides }
}

function stubPermission(permission: NotificationPermission) {
  vi.stubGlobal('Notification', { permission, requestPermission })
}

function stubRegistration(registration: unknown) {
  Object.defineProperty(window.navigator, 'serviceWorker', {
    configurable: true,
    value: {
      getRegistration: vi.fn().mockResolvedValue(registration),
      ready: Promise.resolve(registration),
    },
  })
}

function withRows(rows: Row[]) {
  select.mockResolvedValue({ data: rows, error: null })
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://exemplo.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_exemplo')
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'AQID')
  upsert.mockResolvedValue({ error: null })
  deleteRow.mockResolvedValue({ error: null })
  withRows([])
  vi.mocked(getSupabase).mockReturnValue({
    from: () => ({ select, upsert, delete: () => ({ eq: deleteRow }) }),
  } as never)
  stubPermission('granted')
  getSubscription.mockResolvedValue(null)
  subscribe.mockResolvedValue(fakeSubscription())
  stubRegistration({ pushManager: { getSubscription, subscribe } })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  Reflect.deleteProperty(window.navigator, 'serviceWorker')
})

describe('syncSubscription', () => {
  it('permitida e sem assinatura: reassina com a chave VAPID e grava só os campos do app', async () => {
    await syncSubscription()
    expect(subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: new Uint8Array([1, 2, 3]),
    })
    expect(upsert).toHaveBeenCalledTimes(1)
    expect(upsert).toHaveBeenCalledWith(
      { endpoint: ENDPOINT, p256dh: 'P256', auth: 'AUTH' },
      { onConflict: 'endpoint' },
    )
  })

  it('assinatura já gravada com o mesmo endpoint: não assina nem grava', async () => {
    getSubscription.mockResolvedValue(fakeSubscription())
    withRows([fakeRow()])
    await syncSubscription()
    expect(subscribe).not.toHaveBeenCalled()
    expect(upsert).not.toHaveBeenCalled()
  })

  it('assinatura do aparelho que sumiu do banco: grava de novo, sem assinar outra vez', async () => {
    getSubscription.mockResolvedValue(fakeSubscription())
    withRows([fakeRow({ endpoint: 'https://push.example/outro' })])
    await syncSubscription()
    expect(subscribe).not.toHaveBeenCalled()
    expect(upsert).toHaveBeenCalledTimes(1)
  })

  it('assinatura feita com outra chave VAPID: cancela, reassina com a atual, grava e apaga a linha antiga', async () => {
    const old = fakeSubscription('https://push.example/old', new Uint8Array([9, 9, 9]).buffer)
    getSubscription.mockResolvedValue(old)
    subscribe.mockResolvedValue(fakeSubscription('https://push.example/new'))
    withRows([fakeRow({ endpoint: 'https://push.example/old' })])
    await syncSubscription()
    expect(old.unsubscribe).toHaveBeenCalledTimes(1)
    expect(subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: new Uint8Array([1, 2, 3]),
    })
    expect(upsert).toHaveBeenCalledWith(
      { endpoint: 'https://push.example/new', p256dh: 'P256', auth: 'AUTH' },
      { onConflict: 'endpoint' },
    )
    expect(deleteRow).toHaveBeenCalledWith('endpoint', 'https://push.example/old')
  })

  it('assinatura com a mesma chave VAPID: não cancela nada', async () => {
    const current = fakeSubscription(ENDPOINT, new Uint8Array([1, 2, 3]).buffer)
    getSubscription.mockResolvedValue(current)
    withRows([fakeRow()])
    await syncSubscription()
    expect(current.unsubscribe).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()
    expect(upsert).not.toHaveBeenCalled()
    expect(deleteRow).not.toHaveBeenCalled()
  })

  it('linha do banco com p256dh ou auth diferentes: grava de novo, sem reassinar', async () => {
    getSubscription.mockResolvedValue(fakeSubscription())
    withRows([fakeRow({ p256dh: 'ANTIGA' })])
    await syncSubscription()
    expect(subscribe).not.toHaveBeenCalled()
    expect(upsert).toHaveBeenCalledTimes(1)
    withRows([fakeRow({ auth: 'ANTIGA' })])
    await syncSubscription()
    expect(upsert).toHaveBeenCalledTimes(2)
  })

  it.each(['denied', 'default'] as const)('permissão %s: não chama subscribe nem grava', async (permission) => {
    stubPermission(permission)
    await syncSubscription()
    expect(subscribe).not.toHaveBeenCalled()
    expect(getSubscription).not.toHaveBeenCalled()
    expect(upsert).not.toHaveBeenCalled()
  })

  it('sem service worker registrado: não faz nada e não lança', async () => {
    stubRegistration(undefined)
    await expect(syncSubscription()).resolves.toBeUndefined()
    expect(upsert).not.toHaveBeenCalled()
  })

  it('falha ao assinar não lança', async () => {
    subscribe.mockRejectedValue(new Error('NotAllowedError'))
    await expect(syncSubscription()).resolves.toBeUndefined()
    expect(upsert).not.toHaveBeenCalled()
  })

  it('sem conseguir ler o banco, não grava', async () => {
    getSubscription.mockResolvedValue(fakeSubscription())
    select.mockResolvedValue({ data: null, error: { code: 'PGRST301' } })
    await expect(syncSubscription()).resolves.toBeUndefined()
    expect(upsert).not.toHaveBeenCalled()
  })

  it('chamadas ao mesmo tempo dividem uma só execução', async () => {
    await Promise.all([syncSubscription(), syncSubscription()])
    expect(subscribe).toHaveBeenCalledTimes(1)
    expect(upsert).toHaveBeenCalledTimes(1)
  })
})

describe('getPushState', () => {
  it('permitida, assinada: devolve o último envio mais recente e o erro do próprio aparelho', async () => {
    getSubscription.mockResolvedValue(fakeSubscription())
    withRows([
      fakeRow({ endpoint: 'https://push.example/outro', last_sent_at: '2026-11-06T20:00:00Z' }),
      fakeRow({ last_sent_at: '2026-11-05T20:45:00Z', last_error: 'HTTP 503' }),
    ])
    await expect(getPushState()).resolves.toEqual({
      permission: 'granted',
      subscribed: true,
      lastSentAt: '2026-11-06T20:00:00Z',
      lastError: 'HTTP 503',
    })
  })

  it('negada e sem service worker: não assinado', async () => {
    stubPermission('denied')
    stubRegistration(undefined)
    await expect(getPushState()).resolves.toMatchObject({ permission: 'denied', subscribed: false })
  })

  it('sem Notification no navegador: permissão default', async () => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(window.navigator, 'serviceWorker')
    await expect(getPushState()).resolves.toEqual({
      permission: 'default',
      subscribed: false,
      lastSentAt: null,
      lastError: null,
    })
  })

  it('falha no banco: devolve o que o aparelho sabe, sem datas', async () => {
    getSubscription.mockResolvedValue(fakeSubscription())
    select.mockRejectedValue(new Error('offline'))
    await expect(getPushState()).resolves.toEqual({
      permission: 'granted',
      subscribed: true,
      lastSentAt: null,
      lastError: null,
    })
  })
})

describe('enablePush', () => {
  it('pede a permissão antes de qualquer outra chamada, assina e grava', async () => {
    stubPermission('default')
    requestPermission.mockImplementation(() => {
      stubPermission('granted')
      return Promise.resolve('granted')
    })
    getSubscription.mockResolvedValueOnce(null).mockResolvedValue(fakeSubscription())
    const pending = enablePush()
    expect(requestPermission).toHaveBeenCalledTimes(1)
    expect(getSubscription).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()
    const state = await pending
    expect(subscribe).toHaveBeenCalledTimes(1)
    expect(upsert).toHaveBeenCalledTimes(1)
    expect(state).toMatchObject({ permission: 'granted', subscribed: true })
  })

  it('assinatura com outra chave VAPID também é renovada a partir do toque', async () => {
    const old = fakeSubscription('https://push.example/old', new Uint8Array([9, 9, 9]).buffer)
    getSubscription.mockResolvedValue(old)
    subscribe.mockResolvedValue(fakeSubscription('https://push.example/new'))
    requestPermission.mockResolvedValue('granted')
    await enablePush()
    expect(old.unsubscribe).toHaveBeenCalledTimes(1)
    expect(subscribe).toHaveBeenCalledTimes(1)
    expect(deleteRow).toHaveBeenCalledWith('endpoint', 'https://push.example/old')
  })

  it('service worker que nunca fica pronto não prende o botão: desiste em 10 s sem assinar', async () => {
    vi.useFakeTimers()
    try {
      requestPermission.mockResolvedValue('granted')
      Object.defineProperty(window.navigator, 'serviceWorker', {
        configurable: true,
        value: { getRegistration: vi.fn().mockResolvedValue(undefined), ready: new Promise(() => {}) },
      })
      const pending = enablePush()
      await vi.advanceTimersByTimeAsync(10_000)
      await expect(pending).resolves.toMatchObject({ subscribed: false })
      expect(subscribe).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('permissão negada na hora: não assina', async () => {
    stubPermission('default')
    requestPermission.mockImplementation(() => {
      stubPermission('denied')
      return Promise.resolve('denied')
    })
    const state = await enablePush()
    expect(subscribe).not.toHaveBeenCalled()
    expect(upsert).not.toHaveBeenCalled()
    expect(state).toMatchObject({ permission: 'denied', subscribed: false })
  })

  it('já permitida mas sem assinatura: ainda assina a partir do toque', async () => {
    requestPermission.mockResolvedValue('granted')
    await enablePush()
    expect(subscribe).toHaveBeenCalledTimes(1)
    expect(upsert).toHaveBeenCalledTimes(1)
  })

  it('falha ao assinar não lança e devolve o estado', async () => {
    requestPermission.mockResolvedValue('granted')
    subscribe.mockRejectedValue(new Error('falhou'))
    await expect(enablePush()).resolves.toMatchObject({ subscribed: false })
  })
})

describe('enableReminders', () => {
  it('permissão default: pede só ao ser chamada, e granted assina e grava', async () => {
    stubPermission('default')
    requestPermission.mockResolvedValue('granted')
    expect(requestPermission).not.toHaveBeenCalled()
    expect(await enableReminders()).toEqual({ ok: true })
    expect(requestPermission).toHaveBeenCalledTimes(1)
    expect(subscribe).toHaveBeenCalledTimes(1)
    expect(upsert).toHaveBeenCalledTimes(1)
  })

  it('negada antes: não pede de novo nem assina', async () => {
    stubPermission('denied')
    expect(await enableReminders()).toEqual({ ok: false, reason: 'denied' })
    expect(requestPermission).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('o usuário nega no pedido: denied, sem assinar', async () => {
    stubPermission('default')
    requestPermission.mockResolvedValue('denied')
    expect(await enableReminders()).toEqual({ ok: false, reason: 'denied' })
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('já permitida sem assinatura: reassina ao ligar', async () => {
    stubPermission('granted')
    requestPermission.mockResolvedValue('granted')
    expect(await enableReminders()).toEqual({ ok: true })
    expect(subscribe).toHaveBeenCalledTimes(1)
  })

  it('falha ao assinar vira failed', async () => {
    requestPermission.mockResolvedValue('granted')
    subscribe.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await enableReminders()).toEqual({ ok: false, reason: 'failed' })
  })

  it('falha ao gravar no banco vira failed', async () => {
    requestPermission.mockResolvedValue('granted')
    upsert.mockResolvedValue({ error: { code: '500' } })
    expect(await enableReminders()).toEqual({ ok: false, reason: 'failed' })
  })

  it('sem Notification ou sem service worker: unsupported', async () => {
    vi.stubGlobal('Notification', undefined)
    expect(await enableReminders()).toEqual({ ok: false, reason: 'unsupported' })
  })
})

describe('sendTestPush', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    saveAccessKey('pl_abc123')
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  function reply(status: number, body: unknown) {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }))
  }

  it('chama a função com a chave no cabeçalho e corpo { test: true }', async () => {
    reply(200, { sent: 1, failed: 0 })
    await expect(sendTestPush()).resolves.toEqual({ ok: true, sent: 1, failed: 0 })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://exemplo.supabase.co/functions/v1/send-reminders')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'Content-Type': 'application/json', 'x-planner-key': 'pl_abc123' })
    expect(init.body).toBe('{"test":true}')
  })

  it('401 vira unauthorized', async () => {
    reply(401, { error: 'unauthorized' })
    await expect(sendTestPush()).resolves.toEqual({ ok: false, reason: 'unauthorized' })
  })

  it('500 e resposta fora do formato viram error', async () => {
    reply(500, { error: 'internal' })
    await expect(sendTestPush()).resolves.toEqual({ ok: false, reason: 'error' })
    reply(200, { sent: 'um' })
    await expect(sendTestPush()).resolves.toEqual({ ok: false, reason: 'error' })
  })

  it('falha de rede vira offline', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(sendTestPush()).resolves.toEqual({ ok: false, reason: 'offline' })
  })

  it('estouro do tempo vira error, não offline', async () => {
    fetchMock.mockRejectedValue(new DOMException('timeout', 'TimeoutError'))
    await expect(sendTestPush()).resolves.toEqual({ ok: false, reason: 'error' })
  })

  it('sem chave guardada vira unauthorized, sem chamar a rede', async () => {
    window.localStorage.clear()
    await expect(sendTestPush()).resolves.toEqual({ ok: false, reason: 'unauthorized' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
