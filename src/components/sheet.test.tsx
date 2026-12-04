import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Sheet } from './sheet'

afterEach(cleanup)

function renderSheet(onClose = vi.fn()) {
  const view = render(
    <Sheet title="Nova tarefa" onClose={onClose}>
      <input aria-label="Campo" />
    </Sheet>,
  )
  return { onClose, ...view }
}

describe('Sheet', () => {
  it('abre como diálogo nomeado, com o foco no título e não no campo', () => {
    renderSheet()
    const dialog = screen.getByRole('dialog', { name: 'Nova tarefa' })
    expect(dialog.hasAttribute('open')).toBe(true)
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Nova tarefa' }))
  })

  it('Esc e o botão Fechar chamam onClose', () => {
    const { onClose } = renderSheet()
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('tocar no véu fecha, e tocar dentro da janela não', () => {
    const { onClose } = renderSheet()
    fireEvent.click(screen.getByLabelText('Campo'))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('dialog'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('devolve o foco ao gatilho ao fechar', () => {
    const opener = document.createElement('button')
    document.body.append(opener)
    opener.focus()
    const { unmount } = renderSheet()
    expect(document.activeElement).not.toBe(opener)
    unmount()
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })

  it('a confirmação usa alertdialog sem botão Fechar', () => {
    render(
      <Sheet role="alertdialog" title="Apagar?" description="Sem volta." onClose={vi.fn()}>
        <button type="button">Manter</button>
      </Sheet>,
    )
    expect(screen.getByRole('alertdialog', { name: 'Apagar?' }).getAttribute('aria-describedby')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull()
  })
})
