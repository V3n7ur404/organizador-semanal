import { beforeEach, describe, expect, it } from 'vitest'
import { clearAccessKey, getAccessKey, normalizeKey, saveAccessKey } from './access-key'

describe('normalizeKey', () => {
  it('tira espaço, tabulação e quebra de linha, no começo, no meio e no fim', () => {
    expect(normalizeKey('  pl_abc \n def\t\r\nghi  ')).toBe('pl_abcdefghi')
  })
})

describe('guarda da chave no aparelho', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('sem chave guardada devolve null', () => {
    expect(getAccessKey()).toBeNull()
  })

  it('guarda a chave normalizada e lê de volta', () => {
    saveAccessKey(' pl_abc\n123 ')
    expect(getAccessKey()).toBe('pl_abc123')
  })

  it('clearAccessKey apaga', () => {
    saveAccessKey('pl_abc123')
    clearAccessKey()
    expect(getAccessKey()).toBeNull()
  })

  it('valor guardado vazio, com espaço, comprido demais ou fora do ASCII visível vira null', () => {
    saveAccessKey('pl_abc123')
    const [storageKey] = Object.keys(window.localStorage)
    for (const bad of ['', '   ', 'tem espaço', 'a'.repeat(513), 'chavé']) {
      window.localStorage.setItem(storageKey, bad)
      expect(getAccessKey()).toBeNull()
    }
  })

  it('não guarda a chave sob nome VITE_', () => {
    saveAccessKey('pl_abc123')
    expect(Object.keys(window.localStorage).some((name) => name.startsWith('VITE_'))).toBe(false)
  })
})
