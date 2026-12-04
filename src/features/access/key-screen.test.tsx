import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getAccessKey, saveAccessKey } from '@/lib/access-key'
import { checkKey } from '@/lib/supabase'
import { KeyScreen } from './key-screen'

vi.mock('@/lib/supabase', () => ({ checkKey: vi.fn() }))

const checkKeyMock = vi.mocked(checkKey)

beforeEach(() => {
  window.localStorage.clear()
  saveAccessKey('pl_atual')
})

afterEach(() => {
  vi.clearAllMocks()
})

function submitNewKey(raw: string) {
  fireEvent.change(screen.getByLabelText('Chave de acesso'), { target: { value: raw } })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar chave' }))
}

describe('KeyScreen no modo trocar', () => {
  it('mostra o título, o botão e o link de volta aos Ajustes', () => {
    render(<KeyScreen mode="change" onSaved={() => {}} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Trocar a chave' }).getAttribute('tabindex')).toBe('-1')
    expect(screen.getByRole('link', { name: 'Voltar aos Ajustes' }).getAttribute('href')).toBe('/ajustes')
    expect(screen.getByRole('button', { name: 'Salvar chave' })).not.toBeNull()
  })

  it('a chave atual só é substituída depois de valid', async () => {
    const onSaved = vi.fn()
    let finish: (result: 'valid') => void = () => {}
    checkKeyMock.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(<KeyScreen mode="change" onSaved={onSaved} />)
    submitNewKey(' pl_nova \n')
    await screen.findByRole('button', { name: 'Salvando…' })
    expect(getAccessKey()).toBe('pl_atual')
    finish('valid')
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(getAccessKey()).toBe('pl_nova')
  })

  it('invalid e offline mantêm a chave atual', async () => {
    const onSaved = vi.fn()
    render(<KeyScreen mode="change" onSaved={onSaved} />)

    checkKeyMock.mockResolvedValueOnce('invalid')
    submitNewKey('pl_nova')
    await screen.findByText('O app não reconheceu essa chave.')
    expect(getAccessKey()).toBe('pl_atual')

    checkKeyMock.mockResolvedValueOnce('offline')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar chave' }))
    await screen.findByText('Sem conexão. Tente de novo quando estiver on-line.')
    expect(getAccessKey()).toBe('pl_atual')
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('digitar depois do erro tira a marca de erro do campo', async () => {
    checkKeyMock.mockResolvedValueOnce('invalid')
    render(<KeyScreen mode="change" onSaved={() => {}} />)
    submitNewKey('pl_nova')
    await screen.findByRole('alert')
    fireEvent.change(screen.getByLabelText('Chave de acesso'), { target: { value: 'pl_nova2' } })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('Chave de acesso').getAttribute('aria-invalid')).toBeNull()
  })
})
