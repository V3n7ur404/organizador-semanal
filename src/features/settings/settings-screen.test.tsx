import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveAccessKey } from '@/lib/access-key'
import { enablePush, getPushState, sendTestPush, syncSubscription } from '@/lib/push'
import type { PushState } from '@/lib/push'
import { SettingsScreen } from './settings-screen'

vi.mock('@/lib/push', () => ({
  enablePush: vi.fn(),
  getPushState: vi.fn(),
  sendTestPush: vi.fn(),
  syncSubscription: vi.fn(),
}))

const getPushStateMock = vi.mocked(getPushState)
const enablePushMock = vi.mocked(enablePush)
const sendTestPushMock = vi.mocked(sendTestPush)
const syncMock = vi.mocked(syncSubscription)

const SENT_AT = new Date(2026, 10, 5, 17, 45).toISOString()

const OK: PushState = { permission: 'granted', subscribed: true, lastSentAt: SENT_AT, lastError: null }
const DENIED: PushState = { permission: 'denied', subscribed: false, lastSentAt: null, lastError: null }
const ASK: PushState = { permission: 'default', subscribed: false, lastSentAt: null, lastError: null }
const LOST: PushState = { permission: 'granted', subscribed: false, lastSentAt: null, lastError: null }

async function renderReady(state: PushState) {
  getPushStateMock.mockResolvedValue(state)
  const view = render(<SettingsScreen />)
  await screen.findByRole('heading', { level: 3, name: /./ }, { timeout: 2000 })
  await waitFor(() => expect(screen.queryByText('Verificando…', { selector: 'h3' })).toBeNull())
  return view
}

function row(name: string) {
  const term = screen.getByText(name, { selector: 'dt' })
  const wrapper = term.parentElement
  if (!wrapper) throw new Error('linha sem pai')
  return within(wrapper)
}

beforeEach(() => {
  window.localStorage.clear()
  syncMock.mockResolvedValue(undefined)
  enablePushMock.mockResolvedValue(OK)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('SettingsScreen: estrutura', () => {
  it('usa a classe do mockup, título focável e o nome da página', async () => {
    const { container } = await renderReady(OK)
    expect(container.querySelector('main.tela-ajustes')).not.toBeNull()
    const title = screen.getByRole('heading', { level: 1, name: 'Ajustes' })
    expect(title.getAttribute('tabindex')).toBe('-1')
  })

  it('mostra o fim da chave guardada e o link para trocar', async () => {
    saveAccessKey('pl_abcdefghZc4Y')
    await renderReady(OK)
    expect(screen.getByText('termina em Zc4Y')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Trocar chave' }).getAttribute('href')).toBe('/ajustes/chave')
  })

  it('trocar a chave navega pelo roteador, sem recarregar', async () => {
    await renderReady(OK)
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    screen.getByRole('link', { name: 'Trocar chave' }).dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)
    expect(window.location.pathname).toBe('/ajustes/chave')
    window.history.replaceState(null, '', '/')
  })

  it('mostra a versão e quem criou o app', async () => {
    await renderReady(OK)
    expect(screen.getByText('V3n7ur404')).not.toBeNull()
    expect(screen.getByText('1.0')).not.toBeNull()
  })
})

describe('SettingsScreen: carregando', () => {
  it('mostra "Verificando…" em aria-busy dentro da região de status até saber o estado', async () => {
    let finish: (state: PushState) => void = () => {}
    getPushStateMock.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(<SettingsScreen />)
    const status = screen.getByRole('heading', { level: 3, name: 'Verificando…' }).closest('[role="status"]')
    expect(status?.getAttribute('aria-busy')).toBe('true')
    await act(async () => finish(OK))
    expect(status?.getAttribute('aria-busy')).toBe('false')
    expect(within(status as HTMLElement).getByRole('heading', { level: 3 }).textContent).toBe(
      'Tudo certo para receber avisos',
    )
  })

  it('sincroniza a assinatura antes de ler o estado', async () => {
    const order: string[] = []
    syncMock.mockImplementation(() => {
      order.push('sync')
      return Promise.resolve()
    })
    getPushStateMock.mockImplementation(() => {
      order.push('state')
      return Promise.resolve(OK)
    })
    render(<SettingsScreen />)
    await screen.findByText('Tudo certo para receber avisos')
    expect(order).toEqual(['sync', 'state'])
  })
})

describe('SettingsScreen: permitida e ativa', () => {
  it('mostra tudo certo, a data do último aviso e o botão de teste', async () => {
    await renderReady(OK)
    expect(screen.getByRole('heading', { level: 3, name: 'Tudo certo para receber avisos' })).not.toBeNull()
    expect(row('Permissão do iPhone').getByText('Permitida')).not.toBeNull()
    expect(row('Avisos neste iPhone').getByText('Ativos')).not.toBeNull()
    expect(row('Último aviso enviado').getByText('Quinta, 5 de novembro, às 17:45')).not.toBeNull()
    const test = screen.getByRole('button', { name: 'Enviar notificação de teste' })
    expect(test.hasAttribute('disabled')).toBe(false)
    expect(screen.queryByRole('button', { name: 'Ativar avisos' })).toBeNull()
  })

  it('sem aviso enviado ainda, diz isso', async () => {
    await renderReady({ ...OK, lastSentAt: null })
    expect(row('Último aviso enviado').getByText('Nenhum aviso enviado ainda')).not.toBeNull()
  })

  it('mostra o erro do último envio quando existe', async () => {
    await renderReady({ ...OK, lastError: 'HTTP 503' })
    expect(row('Último aviso enviado').getByText(/HTTP 503/)).not.toBeNull()
  })

  it('com erro no último envio, o resumo deixa de dizer "Tudo certo" e o teste continua disponível', async () => {
    await renderReady({ ...OK, lastError: 'HTTP 503' })
    expect(screen.getByRole('heading', { level: 3, name: 'O último aviso não foi entregue' })).not.toBeNull()
    expect(screen.queryByText('Tudo certo para receber avisos')).toBeNull()
    expect(document.querySelector('.estado-resumo')?.classList.contains('problema')).toBe(true)
    expect(screen.getByRole('button', { name: 'Enviar notificação de teste' }).hasAttribute('disabled')).toBe(false)
  })
})

describe('SettingsScreen: negada', () => {
  it('explica como resolver, bloqueia o teste e oferece Verificar de novo', async () => {
    await renderReady(DENIED)
    expect(screen.getByRole('heading', { level: 3, name: 'Os avisos não vão chegar' })).not.toBeNull()
    expect(row('Permissão do iPhone').getByText('Negada')).not.toBeNull()
    expect(row('Avisos neste iPhone').getByText('Desativados')).not.toBeNull()
    expect(screen.getByRole('heading', { level: 3, name: 'Como resolver' })).not.toBeNull()
    const test = screen.getByRole('button', { name: 'Enviar notificação de teste' })
    expect(test.hasAttribute('disabled')).toBe(true)
    expect(test.getAttribute('aria-describedby')).toBe('nota-teste')
    expect(screen.getByRole('button', { name: 'Verificar de novo' })).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Ativar avisos' })).toBeNull()
  })

  it('Verificar de novo sincroniza e relê o estado, com "Verificando…" em aria-busy', async () => {
    await renderReady(DENIED)
    syncMock.mockClear()
    getPushStateMock.mockClear()
    let finish: (state: PushState) => void = () => {}
    getPushStateMock.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    fireEvent.click(screen.getByRole('button', { name: 'Verificar de novo' }))
    const busy = await screen.findByRole('button', { name: 'Verificando…' })
    expect(busy.getAttribute('aria-busy')).toBe('true')
    await act(async () => finish(OK))
    await screen.findByText('Tudo certo para receber avisos')
    expect(syncMock).toHaveBeenCalledTimes(1)
  })
})

describe('SettingsScreen: ainda não pedida e assinatura perdida', () => {
  it('permissão default: oferece Ativar avisos e não pede nada sozinha', async () => {
    await renderReady(ASK)
    expect(screen.getByRole('heading', { level: 3, name: 'Os avisos ainda não estão ligados' })).not.toBeNull()
    expect(row('Permissão do iPhone').getByText('Ainda não pedida')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Enviar notificação de teste' }).hasAttribute('disabled')).toBe(true)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(enablePushMock).not.toHaveBeenCalled()
  })

  it('enablePush só roda no toque do botão', async () => {
    getPushStateMock.mockResolvedValue(ASK)
    enablePushMock.mockResolvedValue(OK)
    render(<SettingsScreen />)
    const button = await screen.findByRole('button', { name: 'Ativar avisos' })
    expect(enablePushMock).not.toHaveBeenCalled()
    fireEvent.click(button)
    expect(enablePushMock).toHaveBeenCalledTimes(1)
    await screen.findByText('Tudo certo para receber avisos')
  })

  it('mostra "Ativando…" em aria-busy enquanto pede', async () => {
    getPushStateMock.mockResolvedValue(ASK)
    let finish: (state: PushState) => void = () => {}
    enablePushMock.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(<SettingsScreen />)
    fireEvent.click(await screen.findByRole('button', { name: 'Ativar avisos' }))
    const busy = await screen.findByRole('button', { name: 'Ativando…' })
    expect(busy.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(busy)
    expect(enablePushMock).toHaveBeenCalledTimes(1)
    await act(async () => finish(DENIED))
    await screen.findByText('Os avisos não vão chegar')
  })

  it('permitida sem assinatura: avisa que o app perdeu a ligação e oferece Ativar avisos', async () => {
    await renderReady(LOST)
    expect(screen.getByRole('heading', { level: 3, name: 'Os avisos não vão chegar' })).not.toBeNull()
    expect(row('Permissão do iPhone').getByText('Permitida')).not.toBeNull()
    expect(row('Avisos neste iPhone').getByText('Desativados')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Ativar avisos' })).not.toBeNull()
    expect(screen.queryByRole('heading', { level: 3, name: 'Como resolver' })).toBeNull()
  })
})

describe('SettingsScreen: notificação de teste', () => {
  it('a região de resultado existe antes do envio, vazia', async () => {
    await renderReady(OK)
    const region = document.querySelector('.resultado')
    expect(region?.getAttribute('role')).toBe('status')
    expect(region?.textContent).toBe('')
  })

  it('mostra "Enviando…" em aria-busy e depois o resultado na região de status', async () => {
    await renderReady(OK)
    let finish: (value: Awaited<ReturnType<typeof sendTestPush>>) => void = () => {}
    sendTestPushMock.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    fireEvent.click(screen.getByRole('button', { name: 'Enviar notificação de teste' }))
    const busy = await screen.findByRole('button', { name: 'Enviando…' })
    expect(busy.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(busy)
    expect(sendTestPushMock).toHaveBeenCalledTimes(1)
    await act(async () => finish({ ok: true, sent: 1, failed: 0 }))
    const region = document.querySelector('.resultado')
    expect(region?.textContent).toContain('Enviado. Se não chegar em 1 minuto, toque em Verificar de novo.')
    expect(region?.getAttribute('role')).toBe('status')
    expect(screen.getByRole('button', { name: 'Enviar notificação de teste' })).not.toBeNull()
  })

  it('depois do envio, oferece Verificar de novo, que sincroniza e relê o estado', async () => {
    await renderReady(OK)
    expect(screen.queryByRole('button', { name: 'Verificar de novo' })).toBeNull()
    sendTestPushMock.mockResolvedValue({ ok: true, sent: 1, failed: 0 })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar notificação de teste' }))
    const recheck = await screen.findByRole('button', { name: 'Verificar de novo' })
    expect(document.querySelector('.resultado')?.contains(recheck)).toBe(false)
    syncMock.mockClear()
    getPushStateMock.mockClear()
    fireEvent.click(recheck)
    await waitFor(() => expect(getPushStateMock).toHaveBeenCalledTimes(1))
    expect(syncMock).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['negada', DENIED],
    ['assinatura perdida', LOST],
  ] as const)('Verificar de novo que cai em %s limpa o "Enviado" e deixa um único botão', async (_name, next) => {
    await renderReady(OK)
    sendTestPushMock.mockResolvedValue({ ok: true, sent: 1, failed: 0 })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar notificação de teste' }))
    const recheck = await screen.findByRole('button', { name: 'Verificar de novo' })
    getPushStateMock.mockResolvedValue(next)
    fireEvent.click(recheck)
    await waitFor(() => expect(screen.queryByText('Os avisos não vão chegar', { exact: false })).not.toBeNull())
    expect(screen.queryAllByRole('button', { name: 'Verificar de novo' }).length).toBe(next === DENIED ? 1 : 0)
    expect(document.body.textContent).not.toContain('Enviado.')
  })

  it('a página voltando a ficar visível com o estado mudado também não deixa o "Enviado" nem o segundo botão', async () => {
    await renderReady(OK)
    sendTestPushMock.mockResolvedValue({ ok: true, sent: 1, failed: 0 })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar notificação de teste' }))
    await screen.findByRole('button', { name: 'Verificar de novo' })
    getPushStateMock.mockResolvedValue(DENIED)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(() => expect(screen.queryByText('Os avisos não vão chegar', { exact: false })).not.toBeNull())
    expect(screen.getAllByRole('button', { name: 'Verificar de novo' }).length).toBe(1)
    expect(document.body.textContent).not.toContain('Enviado.')
  })

  it('não oferece Verificar de novo quando o envio falha', async () => {
    await renderReady(OK)
    sendTestPushMock.mockResolvedValue({ ok: true, sent: 0, failed: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar notificação de teste' }))
    await waitFor(() => expect(document.querySelector('.resultado')?.textContent).toContain('O envio falhou.'))
    expect(screen.queryByRole('button', { name: 'Verificar de novo' })).toBeNull()
  })

  it.each([
    [{ ok: false, reason: 'offline' }, 'Sem conexão. Tente de novo quando estiver on-line.'],
    [{ ok: false, reason: 'unauthorized' }, 'O app não reconheceu a chave de acesso. Troque a chave aqui embaixo.'],
    [{ ok: false, reason: 'error' }, 'Não deu para enviar agora. Tente de novo em instantes.'],
    [{ ok: true, sent: 0, failed: 0 }, 'Nenhum aparelho está cadastrado para receber avisos. Feche e abra o app e tente de novo.'],
    [{ ok: true, sent: 0, failed: 1 }, 'O envio falhou. Tente de novo em instantes.'],
  ] as const)('resultado %j', async (result, message) => {
    await renderReady(OK)
    sendTestPushMock.mockResolvedValue(result)
    fireEvent.click(screen.getByRole('button', { name: 'Enviar notificação de teste' }))
    await waitFor(() => expect(document.querySelector('.resultado')?.textContent).toContain(message))
  })
})

describe('SettingsScreen: voltar ao app', () => {
  it('reconfere a permissão quando a página volta a ficar visível', async () => {
    await renderReady(DENIED)
    syncMock.mockClear()
    getPushStateMock.mockResolvedValue(OK)
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await screen.findByText('Tudo certo para receber avisos')
    expect(syncMock).toHaveBeenCalledTimes(1)
    expect(enablePushMock).not.toHaveBeenCalled()
  })

  it('não reconfere com a página escondida', async () => {
    await renderReady(OK)
    syncMock.mockClear()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(syncMock).not.toHaveBeenCalled()
  })

  it('o espião de visibilityState não vaza para o teste seguinte', () => {
    expect(document.visibilityState).toBe('visible')
  })
})

describe('SettingsScreen: foco depois de uma ação', () => {
  it('Verificar de novo que resolve em tudo certo deixa o foco num botão da tela', async () => {
    await renderReady(DENIED)
    getPushStateMock.mockResolvedValue(OK)
    const button = screen.getByRole('button', { name: 'Verificar de novo' })
    button.focus()
    fireEvent.click(button)
    await screen.findByText('Tudo certo para receber avisos')
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement?.closest('.acoes')).not.toBeNull()
  })

  it('Ativar avisos que resolve em tudo certo deixa o foco num botão da tela', async () => {
    getPushStateMock.mockResolvedValue(ASK)
    enablePushMock.mockResolvedValue(OK)
    render(<SettingsScreen />)
    const button = await screen.findByRole('button', { name: 'Ativar avisos' })
    button.focus()
    fireEvent.click(button)
    await screen.findByText('Tudo certo para receber avisos')
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement?.closest('.acoes')).not.toBeNull()
  })
})

describe('SettingsScreen: leituras fora de ordem', () => {
  it('uma resposta antiga não sobrescreve a mais nova', async () => {
    let finishFirst: (state: PushState) => void = () => {}
    let finishSecond: (state: PushState) => void = () => {}
    getPushStateMock
      .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
      .mockReturnValueOnce(new Promise((resolve) => (finishSecond = resolve)))
    render(<SettingsScreen />)
    await waitFor(() => expect(getPushStateMock).toHaveBeenCalledTimes(1))
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(() => expect(getPushStateMock).toHaveBeenCalledTimes(2))
    await act(async () => finishSecond(OK))
    await screen.findByText('Tudo certo para receber avisos')
    await act(async () => finishFirst(DENIED))
    expect(screen.getByText('Tudo certo para receber avisos')).not.toBeNull()
    expect(screen.queryByText('Os avisos não vão chegar')).toBeNull()
  })
})
