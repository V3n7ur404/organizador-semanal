import { afterEach, describe, expect, it, vi } from 'vitest'
import { isInstalled } from './is-installed'

function stubStandalone(value: unknown) {
  Object.defineProperty(window.navigator, 'standalone', { value, configurable: true })
}

function stubDisplayMode(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matches && query === '(display-mode: standalone)',
    media: query,
  }))
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(window.navigator, 'standalone')
})

describe('isInstalled', () => {
  it('false no Safari comum', () => {
    stubDisplayMode(false)
    expect(isInstalled()).toBe(false)
  })

  it('true com navigator.standalone', () => {
    stubDisplayMode(false)
    stubStandalone(true)
    expect(isInstalled()).toBe(true)
  })

  it('navigator.standalone falso não conta', () => {
    stubDisplayMode(false)
    stubStandalone(false)
    expect(isInstalled()).toBe(false)
  })

  it('true com display-mode standalone', () => {
    stubDisplayMode(true)
    expect(isInstalled()).toBe(true)
  })

  it('não quebra sem matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(isInstalled()).toBe(false)
  })

  it('VITE_SKIP_INSTALL_GATE=1 vale só no modo e2e', () => {
    stubDisplayMode(false)
    vi.stubEnv('VITE_SKIP_INSTALL_GATE', '1')
    vi.stubEnv('MODE', 'production')
    expect(isInstalled()).toBe(false)
    vi.stubEnv('MODE', 'test')
    expect(isInstalled()).toBe(false)
    vi.stubEnv('MODE', 'e2e')
    expect(isInstalled()).toBe(true)
  })

  it('modo e2e sem a variável não libera', () => {
    stubDisplayMode(false)
    vi.stubEnv('MODE', 'e2e')
    vi.stubEnv('VITE_SKIP_INSTALL_GATE', '')
    expect(isInstalled()).toBe(false)
  })
})
