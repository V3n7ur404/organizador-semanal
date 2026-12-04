import { afterEach, describe, expect, it, vi } from 'vitest'

const updateServiceWorker = vi.fn(() => Promise.resolve())
let onNeedRefresh: (() => void) | undefined

vi.mock('virtual:pwa-register', () => ({
  registerSW: (options: { onNeedRefresh?: () => void }) => {
    onNeedRefresh = options.onNeedRefresh
    return updateServiceWorker
  },
}))

const { registerServiceWorker, showUpdateBanner } = await import('./sw-update')

afterEach(() => {
  document.body.replaceChildren()
  updateServiceWorker.mockClear()
})

describe('showUpdateBanner', () => {
  it('mostra a mensagem em role=status e o botão Atualizar', () => {
    showUpdateBanner(() => {})
    expect(document.querySelector('[role="status"]')?.textContent).toBe('Nova versão disponível')
    expect(document.querySelector('button')?.textContent).toBe('Atualizar')
  })

  it('não duplica o aviso', () => {
    showUpdateBanner(() => {})
    showUpdateBanner(() => {})
    expect(document.querySelectorAll('.aviso-versao')).toHaveLength(1)
  })

  it('o botão chama a atualização uma vez', () => {
    const onUpdate = vi.fn()
    showUpdateBanner(onUpdate)
    const button = document.querySelector('button')
    button?.click()
    button?.click()
    expect(onUpdate).toHaveBeenCalledTimes(1)
  })
})

describe('registerServiceWorker', () => {
  it('mostra o aviso quando há versão nova e atualiza ao tocar no botão', () => {
    registerServiceWorker()
    expect(document.querySelector('.aviso-versao')).toBeNull()
    onNeedRefresh?.()
    document.querySelector('button')?.click()
    expect(updateServiceWorker).toHaveBeenCalledWith(true)
  })
})
