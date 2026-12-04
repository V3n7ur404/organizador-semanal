import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getAccessKey, saveAccessKey } from '@/lib/access-key'
import { checkKey } from '@/lib/supabase'
import { AccessGate } from './access-gate'

vi.mock('@/lib/supabase', () => ({ checkKey: vi.fn() }))

const checkKeyMock = vi.mocked(checkKey)

function stubInstalled(isInstalled: boolean) {
  Object.defineProperty(window.navigator, 'standalone', { value: isInstalled, configurable: true })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
}

function renderGate() {
  return render(
    <AccessGate>
      <p>App aberto</p>
    </AccessGate>,
  )
}

function pasteAndSubmit(raw: string, buttonName: string) {
  fireEvent.change(screen.getByLabelText('Chave de acesso'), { target: { value: raw } })
  fireEvent.click(screen.getByRole('button', { name: buttonName }))
}

beforeEach(() => {
  window.localStorage.clear()
  stubInstalled(true)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  Reflect.deleteProperty(window.navigator, 'standalone')
})

describe('AccessGate: instalação', () => {
  it('fora da tela inicial mostra só a instalação, sem tocar na chave', () => {
    stubInstalled(false)
    saveAccessKey('pl_abc123')
    renderGate()
    expect(screen.getByRole('heading', { level: 1, name: 'Instale na tela inicial' })).not.toBeNull()
    expect(screen.queryByText('App aberto')).toBeNull()
    expect(checkKeyMock).not.toHaveBeenCalled()
    expect(getAccessKey()).toBe('pl_abc123')
  })
})

describe('AccessGate: chave guardada', () => {
  it('chave válida abre o app', async () => {
    saveAccessKey('pl_abc123')
    checkKeyMock.mockResolvedValue('valid')
    renderGate()
    await screen.findByText('App aberto')
    expect(checkKeyMock).toHaveBeenCalledWith('pl_abc123')
  })

  it('chave invalidada ao abrir apaga a chave e vai para a tela da chave', async () => {
    saveAccessKey('pl_abc123')
    checkKeyMock.mockResolvedValue('invalid')
    renderGate()
    await screen.findByRole('heading', { level: 1, name: 'Cole a chave de acesso' })
    expect(screen.queryByText('App aberto')).toBeNull()
    expect(getAccessKey()).toBeNull()
  })

  it('ao passar de conferindo para pedir a chave, move o foco para o título da tela', async () => {
    saveAccessKey('pl_abc123')
    checkKeyMock.mockResolvedValue('invalid')
    renderGate()
    const heading = await screen.findByRole('heading', { level: 1, name: 'Cole a chave de acesso' })
    await waitFor(() => expect(document.activeElement).toBe(heading))
  })

  it('sem chave guardada, a tela da chave abre sem roubar o foco', () => {
    renderGate()
    const heading = screen.getByRole('heading', { level: 1, name: 'Cole a chave de acesso' })
    expect(document.activeElement).not.toBe(heading)
  })

  it('offline não apaga a chave e mostra o app', async () => {
    saveAccessKey('pl_abc123')
    checkKeyMock.mockResolvedValue('offline')
    renderGate()
    await screen.findByText('App aberto')
    expect(getAccessKey()).toBe('pl_abc123')
  })

  it('enquanto confere, não mostra a tela da chave nem o app', () => {
    saveAccessKey('pl_abc123')
    checkKeyMock.mockReturnValue(new Promise(() => {}))
    renderGate()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.queryByText('App aberto')).toBeNull()
  })
})

describe('AccessGate: tela da chave', () => {
  it('sem chave guardada mostra a tela da chave', () => {
    renderGate()
    expect(screen.getByRole('heading', { level: 1, name: 'Cole a chave de acesso' })).not.toBeNull()
    expect(checkKeyMock).not.toHaveBeenCalled()
  })

  it('chave válida é normalizada, guardada, e abre o app', async () => {
    checkKeyMock.mockResolvedValue('valid')
    renderGate()
    pasteAndSubmit('  pl_abc\n123 \n', 'Entrar')
    await screen.findByText('App aberto')
    expect(checkKeyMock).toHaveBeenCalledWith('pl_abc123')
    expect(getAccessKey()).toBe('pl_abc123')
  })

  it('invalid mostra o erro, marca o campo, foca o erro e não guarda', async () => {
    checkKeyMock.mockResolvedValue('invalid')
    renderGate()
    pasteAndSubmit('pl_errada', 'Entrar')
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('O app não reconheceu essa chave.')
    expect(document.activeElement).toBe(alert)
    const field = screen.getByLabelText('Chave de acesso')
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(field.getAttribute('aria-describedby')).toContain(alert.id)
    expect(getAccessKey()).toBeNull()
  })

  it('offline mostra outra mensagem, não diz que a chave está errada e não guarda', async () => {
    checkKeyMock.mockResolvedValue('offline')
    renderGate()
    pasteAndSubmit('pl_abc123', 'Entrar')
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Sem conexão. Tente de novo quando estiver on-line.')
    expect(alert.textContent).not.toContain('O app não reconheceu essa chave.')
    expect(screen.getByLabelText('Chave de acesso').getAttribute('aria-invalid')).toBeNull()
    expect(getAccessKey()).toBeNull()
    expect(screen.queryByText('App aberto')).toBeNull()
  })

  it('campo vazio pede a chave sem chamar o servidor', async () => {
    renderGate()
    pasteAndSubmit('  \n ', 'Entrar')
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Cole a chave')
    expect(checkKeyMock).not.toHaveBeenCalled()
  })

  it('mostra "Entrando…" com aria-busy enquanto confere', async () => {
    let finish: (result: 'valid') => void = () => {}
    checkKeyMock.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    renderGate()
    pasteAndSubmit('pl_abc123', 'Entrar')
    const busy = await screen.findByRole('button', { name: 'Entrando…' })
    expect(busy.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(busy)
    expect(checkKeyMock).toHaveBeenCalledTimes(1)
    finish('valid')
    await screen.findByText('App aberto')
  })

  it('o envio nunca vai para a URL: o formulário não é GET e o evento é cancelado', async () => {
    checkKeyMock.mockResolvedValue('invalid')
    const { container } = renderGate()
    const form = container.querySelector('form')
    expect(form?.getAttribute('method')?.toLowerCase()).toBe('post')
    expect(form?.hasAttribute('action')).toBe(false)
    fireEvent.change(screen.getByLabelText('Chave de acesso'), { target: { value: 'pl_abc123' } })
    const submit = new Event('submit', { bubbles: true, cancelable: true })
    form?.dispatchEvent(submit)
    expect(submit.defaultPrevented).toBe(true)
    await waitFor(() => expect(checkKeyMock).toHaveBeenCalled())
    expect(window.location.search).toBe('')
  })

  it('colar nunca é bloqueado', () => {
    renderGate()
    const field = screen.getByLabelText('Chave de acesso')
    const paste = new Event('paste', { bubbles: true, cancelable: true })
    field.dispatchEvent(paste)
    expect(paste.defaultPrevented).toBe(false)
  })
})
