import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { navigate, parseRoute, routePath, useRoute, useRouteChange } from './router'
import type { Route } from './router'

describe('parseRoute', () => {
  it('lê as sete URLs do app', () => {
    expect(parseRoute('/')).toEqual({ name: 'day', date: null })
    expect(parseRoute('/dia/2026-11-10')).toEqual({ name: 'day', date: '2026-11-10' })
    expect(parseRoute('/habitos')).toEqual({ name: 'habits' })
    expect(parseRoute('/semana/2026-11-10')).toEqual({ name: 'week', date: '2026-11-10' })
    expect(parseRoute('/mes/2026-11')).toEqual({ name: 'month', month: '2026-11' })
    expect(parseRoute('/ajustes')).toEqual({ name: 'settings' })
    expect(parseRoute('/ajustes/chave')).toEqual({ name: 'change-key' })
  })

  it('data inválida vira null', () => {
    expect(parseRoute('/dia/2026-02-30')).toEqual({ name: 'day', date: null })
    expect(parseRoute('/semana/ontem')).toEqual({ name: 'week', date: null })
    expect(parseRoute('/mes/2026-13')).toEqual({ name: 'month', month: null })
  })

  it('caminho desconhecido cai no dia de hoje', () => {
    expect(parseRoute('/qualquer')).toEqual({ name: 'day', date: null })
    expect(parseRoute('/ajustes/outra')).toEqual({ name: 'day', date: null })
  })

  it('ignora barra no fim', () => {
    expect(parseRoute('/habitos/')).toEqual({ name: 'habits' })
  })
})

describe('routePath', () => {
  const routes: Route[] = [
    { name: 'day', date: null },
    { name: 'day', date: '2026-11-10' },
    { name: 'habits' },
    { name: 'week', date: null },
    { name: 'week', date: '2026-11-10' },
    { name: 'month', month: null },
    { name: 'month', month: '2026-11' },
    { name: 'settings' },
    { name: 'change-key' },
  ]

  it.each(routes)('ida e volta de %o', (route) => {
    expect(parseRoute(routePath(route))).toEqual(route)
  })

  it('escreve as URLs combinadas', () => {
    expect(routePath({ name: 'day', date: null })).toBe('/')
    expect(routePath({ name: 'day', date: '2026-11-10' })).toBe('/dia/2026-11-10')
    expect(routePath({ name: 'change-key' })).toBe('/ajustes/chave')
  })
})

describe('useRoute e navigate', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('acompanha navigate e o botão voltar', () => {
    const { result } = renderHook(() => useRoute())
    expect(result.current).toEqual({ name: 'day', date: null })

    act(() => navigate({ name: 'habits' }))
    expect(window.location.pathname).toBe('/habitos')
    expect(result.current).toEqual({ name: 'habits' })

    act(() => {
      window.history.replaceState(null, '', '/ajustes')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(result.current).toEqual({ name: 'settings' })
  })
})

describe('useRouteChange', () => {
  beforeEach(() => {
    document.title = 'Organizador'
    document.body.innerHTML = '<main><h1 tabindex="-1">Tela</h1></main>'
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('põe o título da rota ao abrir, sem roubar o foco', () => {
    renderHook(() => useRouteChange({ name: 'settings' }))
    expect(document.title).toBe('Ajustes')
    expect(document.activeElement).toBe(document.body)
  })

  it('na troca de rota muda o título, rola ao topo e foca o h1', () => {
    const main = document.querySelector('main')
    const heading = document.querySelector('h1')
    if (!main || !heading) throw new Error('markup do teste')
    const { rerender } = renderHook(({ route }) => useRouteChange(route), {
      initialProps: { route: { name: 'habits' } as Route },
    })
    expect(document.title).toBe('Hábitos')

    main.scrollTop = 200
    rerender({ route: { name: 'change-key' } })
    expect(document.title).toBe('Trocar a chave de acesso')
    expect(main.scrollTop).toBe(0)
    expect(document.activeElement).toBe(heading)
  })

  it('mesma rota com outro parâmetro também conta como troca', () => {
    const heading = document.querySelector('h1')
    const { rerender } = renderHook(({ route }) => useRouteChange(route), {
      initialProps: { route: { name: 'day', date: '2026-11-10' } as Route },
    })
    rerender({ route: { name: 'day', date: '2026-11-11' } })
    expect(document.activeElement).toBe(heading)
  })

  it('não quebra se a tela não tem h1', () => {
    document.body.innerHTML = '<main></main>'
    const { rerender } = renderHook(({ route }) => useRouteChange(route), {
      initialProps: { route: { name: 'habits' } as Route },
    })
    expect(() => rerender({ route: { name: 'settings' } })).not.toThrow()
  })
})
