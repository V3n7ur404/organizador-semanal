import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { InstallScreen } from './install-screen'

describe('InstallScreen', () => {
  it('mostra o título, os três passos em lista e o aviso do que vem depois', () => {
    render(<InstallScreen />)
    expect(screen.getByRole('heading', { level: 1, name: 'Instale na tela inicial' }).getAttribute('tabindex')).toBe('-1')
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByRole('heading', { level: 3, name: 'Toque em Compartilhar' })).not.toBeNull()
    expect(screen.getByRole('heading', { level: 3, name: 'Escolha “Adicionar à Tela de Início”' })).not.toBeNull()
    expect(screen.getByRole('heading', { level: 3, name: 'Toque em “Adicionar”' })).not.toBeNull()
    expect(document.title).toBe('Instale na tela inicial')
  })
})
