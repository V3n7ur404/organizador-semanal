import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableReminders } from '@/lib/push'
import { NotifyToggle } from './notify-toggle'

vi.mock('@/lib/push', () => ({ enableReminders: vi.fn() }))

const enableMock = vi.mocked(enableReminders)

function Harness({ onChange }: { onChange?: (checked: boolean) => void }) {
  const [checked, setChecked] = useState(false)
  return (
    <NotifyToggle
      id="aviso"
      checked={checked}
      onChange={(value) => {
        setChecked(value)
        onChange?.(value)
      }}
    />
  )
}

const toggle = () => screen.getByRole('switch', { name: 'Notificação' }) as HTMLInputElement

beforeEach(() => window.history.replaceState(null, '', '/'))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('NotifyToggle', () => {
  it('não pede permissão ao abrir, só ao ligar; ok liga o interruptor', async () => {
    enableMock.mockResolvedValue({ ok: true })
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    expect(enableMock).not.toHaveBeenCalled()
    fireEvent.click(toggle())
    await waitFor(() => expect(toggle().checked).toBe(true))
    expect(enableMock).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('bloqueado: continua desligado, explica e leva aos ajustes', async () => {
    enableMock.mockResolvedValue({ ok: false, reason: 'denied' })
    render(<Harness />)
    fireEvent.click(toggle())
    expect((await screen.findByRole('alert')).textContent).toContain('Os avisos estão bloqueados nos Ajustes do iPhone.')
    expect(toggle().checked).toBe(false)
    const link = screen.getByRole('link', { name: 'Abrir os ajustes do app' })
    expect(link.getAttribute('href')).toBe('/ajustes')
  })

  it('falha de rede: mensagem própria, sem link, e o interruptor não fica ligado', async () => {
    enableMock.mockResolvedValue({ ok: false, reason: 'failed' })
    render(<Harness />)
    fireEvent.click(toggle())
    expect((await screen.findByRole('alert')).textContent).toContain('Não deu para ligar os avisos agora.')
    expect(screen.queryByRole('link')).toBeNull()
    expect(toggle().checked).toBe(false)
  })

  it('sem suporte (fora da tela de início): diz o motivo', async () => {
    enableMock.mockResolvedValue({ ok: false, reason: 'unsupported' })
    render(<Harness />)
    fireEvent.click(toggle())
    expect((await screen.findByRole('alert')).textContent).toContain('instalado na tela de início')
  })

  it('desligar não pede nada e limpa a mensagem; durante o pedido o interruptor fica ocupado', async () => {
    let finish: (result: { ok: false; reason: 'denied' }) => void = () => {}
    enableMock.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(<Harness />)
    fireEvent.click(toggle())
    await waitFor(() => expect(toggle().disabled).toBe(true))
    expect(toggle().getAttribute('aria-busy')).toBe('true')
    finish({ ok: false, reason: 'denied' })
    await screen.findByRole('alert')
    enableMock.mockResolvedValue({ ok: true })
    fireEvent.click(toggle())
    await waitFor(() => expect(toggle().checked).toBe(true))
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(toggle())
    expect(toggle().checked).toBe(false)
    expect(enableMock).toHaveBeenCalledTimes(2)
  })
})
