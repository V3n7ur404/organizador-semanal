import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './app'
import { fetchDayNote } from './features/note/note-api'
import { todayISO } from './lib/dates'
import { getPushState, syncSubscription } from './lib/push'
import { navigate } from './lib/router'

vi.mock('./lib/push', () => ({
  enablePush: vi.fn(),
  getPushState: vi.fn(),
  sendTestPush: vi.fn(),
  syncSubscription: vi.fn(),
}))

vi.mock('./features/note/note-api', () => ({
  fetchDayNote: vi.fn(),
  saveDayNote: vi.fn(),
  setTaskDone: vi.fn(),
}))

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  vi.mocked(syncSubscription).mockResolvedValue(undefined)
  vi.mocked(getPushState).mockResolvedValue({
    permission: 'granted',
    subscribed: true,
    lastSentAt: null,
    lastError: null,
  })
  vi.mocked(fetchDayNote).mockReturnValue(new Promise(() => {}))
})

afterEach(() => {
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '/')
  vi.clearAllMocks()
})

function bar() {
  return within(screen.getByRole('navigation', { name: 'Áreas do app' }))
}

describe('App', () => {
  it('em /ajustes/chave mostra a tela de trocar a chave, sem a barra de áreas', () => {
    window.history.replaceState(null, '', '/ajustes/chave')
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Trocar a chave' })).not.toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Áreas do app' })).toBeNull()
  })

  it('nas outras rotas mostra a casca com a barra de áreas', () => {
    render(<App />)
    expect(screen.getByRole('navigation', { name: 'Áreas do app' })).not.toBeNull()
  })

  it('em / abre a nota de hoje, com o título focável e a busca do dia de hoje', () => {
    render(<App />)
    const title = screen.getByRole('heading', { level: 1 })
    expect(title.getAttribute('tabindex')).toBe('-1')
    expect(screen.getByText('Hoje', { selector: 'p' })).not.toBeNull()
    expect(fetchDayNote).toHaveBeenCalledWith(todayISO(), todayISO())
    expect(screen.getByRole('button', { name: 'Nova tarefa' })).not.toBeNull()
  })

  it('em /dia/<data> abre a nota daquele dia', () => {
    window.history.replaceState(null, '', '/dia/2026-11-03')
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Terça, 3 de novembro' })).not.toBeNull()
    expect(fetchDayNote).toHaveBeenCalledWith('2026-11-03', todayISO())
  })

  it('voltar aos Ajustes sai da tela da chave pelo roteador', () => {
    window.history.replaceState(null, '', '/ajustes/chave')
    render(<App />)
    act(() => navigate({ name: 'settings' }))
    expect(window.location.pathname).toBe('/ajustes')
    expect(screen.getByRole('navigation', { name: 'Áreas do app' })).not.toBeNull()
  })

  it('sincroniza a assinatura de avisos ao abrir e quando a página volta a ficar visível', () => {
    render(<App />)
    expect(syncSubscription).toHaveBeenCalledTimes(1)
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(syncSubscription).toHaveBeenCalledTimes(2)
  })
})

describe('App: barra de áreas', () => {
  it('em / marca Hoje como página atual e Ajustes é um link para /ajustes', () => {
    render(<App />)
    const today = bar().getByRole('link', { name: 'Hoje' })
    expect(today.getAttribute('aria-current')).toBe('page')
    expect(today.getAttribute('href')).toBe('/')
    const settings = bar().getByRole('link', { name: 'Ajustes' })
    expect(settings.getAttribute('href')).toBe('/ajustes')
    expect(settings.getAttribute('aria-current')).toBeNull()
  })

  it('tocar em Ajustes navega pelo roteador e marca Ajustes como página atual', async () => {
    render(<App />)
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    bar().getByRole('link', { name: 'Ajustes' }).dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)
    expect(window.location.pathname).toBe('/ajustes')
    expect(await screen.findByRole('heading', { level: 1, name: 'Ajustes' })).not.toBeNull()
    expect(bar().getByRole('link', { name: 'Ajustes' }).getAttribute('aria-current')).toBe('page')
    expect(bar().getByRole('link', { name: 'Hoje' }).getAttribute('aria-current')).toBeNull()
  })

  it('tocar em Hoje em outro dia leva à nota de hoje pelo roteador', async () => {
    window.history.replaceState(null, '', '/dia/2026-11-03')
    render(<App />)
    const today = bar().getByRole('link', { name: 'Hoje' })
    expect(today.getAttribute('aria-current')).toBe('page')
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    today.dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)
    expect(window.location.pathname).toBe('/')
    expect(await screen.findByText('Hoje', { selector: 'p' })).not.toBeNull()
  })

  it('Hábitos e Calendário navegam para suas telas', async () => {
    render(<App />)
    const habits = bar().getByRole('link', { name: 'Hábitos' })
    expect(habits.getAttribute('href')).toBe('/habitos')
    habits.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(window.location.pathname).toBe('/habitos')
    expect(await screen.findByRole('heading', { level: 1, name: 'Hábitos' })).not.toBeNull()

    const calendar = bar().getByRole('link', { name: 'Calendário' })
    expect(calendar.getAttribute('href')).toBe('/semana')
    calendar.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(window.location.pathname).toBe('/semana')
    expect(await screen.findByRole('heading', { level: 1 })).not.toBeNull()
  })

  it('só uma área fica marcada como atual por vez', async () => {
    window.history.replaceState(null, '', '/ajustes')
    render(<App />)
    await screen.findByRole('heading', { level: 1, name: 'Ajustes' })
    expect(screen.getAllByRole('link', { current: 'page' })).toHaveLength(1)
  })
})
