import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getAccessKey, saveAccessKey } from '@/lib/access-key'
import { AccessGate } from './access-gate'
import { KeyScreen } from './key-screen'

const CHECK_TIMEOUT_MS = 6000

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    rpc: () => ({ abortSignal: () => new Promise(() => {}) }),
  })),
}))

async function passTimeout() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  window.localStorage.clear()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://exemplo.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_exemplo')
  Object.defineProperty(window.navigator, 'standalone', { value: true, configurable: true })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  Reflect.deleteProperty(window.navigator, 'standalone')
})

describe('conferência da chave sem resposta', () => {
  it('no gate, a região de status já existe vazia, é preenchida enquanto confere e esvazia depois, sem trocar de elemento', async () => {
    saveAccessKey('pl_abc123')
    render(
      <AccessGate>
        <p>App aberto</p>
      </AccessGate>,
    )
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')
    expect(status.closest('[aria-busy="true"]')).toBeNull()
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.queryByText('App aberto')).toBeNull()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('status')).toBe(status)
    expect(status.textContent).toBe('Conferindo a chave…')
    expect(status.closest('[aria-busy="true"]')).toBeNull()

    await passTimeout()
    expect(screen.getByText('App aberto')).not.toBeNull()
    expect(getAccessKey()).toBe('pl_abc123')
    expect(screen.getByRole('status')).toBe(status)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(status.textContent).toBe('')
  })

  it('na tela da chave, mostra a mensagem de sem conexão e não guarda a chave', async () => {
    render(<KeyScreen mode="first" onSaved={() => {}} />)
    fireEvent.change(screen.getByLabelText('Chave de acesso'), { target: { value: 'pl_nova' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(screen.getByRole('button', { name: 'Entrando…' })).not.toBeNull()

    await passTimeout()
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('Sem conexão. Tente de novo quando estiver on-line.')
    expect(getAccessKey()).toBeNull()
    expect(screen.getByRole('button', { name: 'Entrar' })).not.toBeNull()
  })

  it('ao trocar a chave, a atual continua valendo depois do tempo esgotado', async () => {
    saveAccessKey('pl_atual')
    const onSaved = vi.fn()
    render(<KeyScreen mode="change" onSaved={onSaved} />)
    fireEvent.change(screen.getByLabelText('Chave de acesso'), { target: { value: 'pl_nova' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar chave' }))

    await passTimeout()
    expect(screen.getByRole('alert').textContent).toContain('Sem conexão.')
    expect(getAccessKey()).toBe('pl_atual')
    expect(onSaved).not.toHaveBeenCalled()
  })
})
