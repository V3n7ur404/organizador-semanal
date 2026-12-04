import { describe, expect, it, vi } from 'vitest'
import { openUrl, type ClientsLike, type WindowClientLike } from './notification-click'

function fakeWindow(overrides: Partial<WindowClientLike> = {}): WindowClientLike {
  return {
    navigate: vi.fn(() => Promise.resolve(null)),
    focus: vi.fn(() => Promise.resolve()),
    ...overrides,
  }
}

function fakeClients(windows: WindowClientLike[]): ClientsLike {
  return {
    matchAll: vi.fn(() => Promise.resolve(windows)),
    openWindow: vi.fn(() => Promise.resolve(null)),
  }
}

describe('openUrl', () => {
  it('sem janela aberta, chama openWindow', async () => {
    const clients = fakeClients([])
    await openUrl(clients, '/dia/2026-11-10')
    expect(clients.matchAll).toHaveBeenCalledWith({ type: 'window' })
    expect(clients.openWindow).toHaveBeenCalledWith('/dia/2026-11-10')
  })

  it('navigate devolve um cliente novo: foca o novo e não abre outra janela', async () => {
    const novo = fakeWindow()
    const antigo = fakeWindow({ navigate: vi.fn(() => Promise.resolve(novo)) })
    const clients = fakeClients([antigo])
    await openUrl(clients, '/dia/2026-11-10')
    expect(antigo.navigate).toHaveBeenCalledWith('/dia/2026-11-10')
    expect(novo.focus).toHaveBeenCalledTimes(1)
    expect(antigo.focus).not.toHaveBeenCalled()
    expect(clients.openWindow).not.toHaveBeenCalled()
  })

  it('navigate devolve null: foca o cliente original', async () => {
    const original = fakeWindow({ navigate: vi.fn(() => Promise.resolve(null)) })
    const clients = fakeClients([original])
    await openUrl(clients, '/')
    expect(original.focus).toHaveBeenCalledTimes(1)
    expect(clients.openWindow).not.toHaveBeenCalled()
  })

  it('navigate lança erro: chama openWindow', async () => {
    const quebrado = fakeWindow({ navigate: vi.fn(() => Promise.reject(new Error('recusado'))) })
    const clients = fakeClients([quebrado])
    await openUrl(clients, '/dia/2026-11-10')
    expect(quebrado.focus).not.toHaveBeenCalled()
    expect(clients.openWindow).toHaveBeenCalledWith('/dia/2026-11-10')
  })

  it('focus lança erro depois de navegar: não abre outra janela', async () => {
    const novo = fakeWindow({ focus: vi.fn(() => Promise.reject(new Error('sem foco'))) })
    const antigo = fakeWindow({ navigate: vi.fn(() => Promise.resolve(novo)) })
    const clients = fakeClients([antigo])
    await expect(openUrl(clients, '/dia/2026-11-10')).resolves.toBeUndefined()
    expect(novo.focus).toHaveBeenCalledTimes(1)
    expect(clients.openWindow).not.toHaveBeenCalled()
  })

  it('usa a primeira janela quando há várias', async () => {
    const primeira = fakeWindow()
    const segunda = fakeWindow()
    await openUrl(fakeClients([primeira, segunda]), '/')
    expect(primeira.navigate).toHaveBeenCalledTimes(1)
    expect(segunda.navigate).not.toHaveBeenCalled()
  })
})
