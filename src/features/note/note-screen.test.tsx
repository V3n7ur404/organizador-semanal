import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NoteRow, Task } from '@/domain/note'
import type { ISODate } from '@/lib/dates'
import { deleteTask, fetchDayNote, saveDayNote, setTaskDone } from './note-api'
import type { DayNote } from './note-api'
import { NoteScreen } from './note-screen'

vi.mock('./note-api', () => ({
  fetchDayNote: vi.fn(),
  saveDayNote: vi.fn(),
  setTaskDone: vi.fn(),
  deleteTask: vi.fn(),
}))

const fetchMock = vi.mocked(fetchDayNote)
const saveMock = vi.mocked(saveDayNote)
const setDoneMock = vi.mocked(setTaskDone)
const deleteMock = vi.mocked(deleteTask)

const TODAY: ISODate = '2026-11-06'
const EMPTY: DayNote = { rows: [], body: '' }
const OFFLINE = new TypeError('Failed to fetch')
const LONG_NAME = 'a'.repeat(200)

let sequence = 0

function buildTask(overrides: Partial<Task> = {}): Task {
  sequence += 1
  return {
    id: `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
    title: `Tarefa ${sequence}`,
    date: TODAY,
    done_on: null,
    start_time: null,
    end_time: null,
    notify_minutes: null,
    color: 'rosa',
    created_at: `2026-11-01T10:${String(sequence % 60).padStart(2, '0')}:00Z`,
    notify_at: null,
    notified_at: null,
    ...overrides,
  }
}

function open(task: Task, originDate: ISODate | null = null): NoteRow {
  return { task, state: 'open', originDate, movedTo: null }
}

function done(task: Task, doneOn: ISODate = TODAY): NoteRow {
  return { task: { ...task, done_on: doneOn }, state: 'done', originDate: null, movedTo: null }
}

function moved(task: Task, movedTo: ISODate): NoteRow {
  return { task, state: 'moved', originDate: null, movedTo }
}

function textbox() {
  return screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Anotações do dia' })
}

function clickLink(link: HTMLElement) {
  const click = new MouseEvent('click', { bubbles: true, cancelable: true })
  link.dispatchEvent(click)
  return click
}

type Props = Partial<Parameters<typeof NoteScreen>[0]>

async function renderReady(day: ISODate, note: DayNote = EMPTY, props: Props = {}) {
  fetchMock.mockResolvedValue(note)
  const view = render(<NoteScreen day={day} today={TODAY} {...props} />)
  await waitFor(() => expect(textbox().hasAttribute('disabled')).toBe(false))
  return view
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  fetchMock.mockResolvedValue(EMPTY)
  saveMock.mockResolvedValue(undefined)
  setDoneMock.mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.resetAllMocks()
  window.history.replaceState(null, '', '/')
})

describe('NoteScreen: cabeçalho', () => {
  it('hoje: rótulo Hoje, data por extenso, setas com o dia de destino e sem Voltar para hoje', async () => {
    await renderReady(TODAY)
    expect(screen.getByText('Hoje')).not.toBeNull()
    const title = screen.getByRole('heading', { level: 1, name: 'Sexta, 6 de novembro' })
    expect(title.getAttribute('tabindex')).toBe('-1')
    const previous = screen.getByRole('link', { name: 'Dia anterior, quinta, 5 de novembro' })
    const next = screen.getByRole('link', { name: 'Próximo dia, sábado, 7 de novembro' })
    expect(previous.getAttribute('href')).toBe('/dia/2026-11-05')
    expect(next.getAttribute('href')).toBe('/dia/2026-11-07')
    expect(screen.queryByRole('link', { name: 'Voltar para hoje' })).toBeNull()
  })

  it('a seta avança a rota para o dia seguinte pelo roteador, sem recarregar', async () => {
    await renderReady(TODAY)
    const click = clickLink(screen.getByRole('link', { name: 'Próximo dia, sábado, 7 de novembro' }))
    expect(click.defaultPrevented).toBe(true)
    expect(window.location.pathname).toBe('/dia/2026-11-07')
  })

  it('a seta volta para o dia anterior', async () => {
    await renderReady(TODAY)
    clickLink(screen.getByRole('link', { name: 'Dia anterior, quinta, 5 de novembro' }))
    expect(window.location.pathname).toBe('/dia/2026-11-05')
  })

  it('dia passado: Há 3 dias e Voltar para hoje, que leva à nota de hoje', async () => {
    window.history.replaceState(null, '', '/dia/2026-11-03')
    await renderReady('2026-11-03')
    expect(screen.getByRole('heading', { level: 1, name: 'Terça, 3 de novembro' })).not.toBeNull()
    expect(screen.getByText('Há 3 dias')).not.toBeNull()
    const back = screen.getByRole('link', { name: 'Voltar para hoje' })
    expect(back.getAttribute('href')).toBe('/')
    const click = clickLink(back)
    expect(click.defaultPrevented).toBe(true)
    expect(window.location.pathname).toBe('/')
  })

  it.each([
    ['2026-11-05', 'Ontem', 'Quinta, 5 de novembro'],
    ['2026-11-07', 'Amanhã', 'Sábado, 7 de novembro'],
    ['2026-11-18', 'Em 12 dias', 'Quarta, 18 de novembro'],
  ])('em %s o rótulo é %s', async (day, label, title) => {
    await renderReady(day)
    expect(screen.getByText(label)).not.toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: title })).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Voltar para hoje' })).not.toBeNull()
  })
})

describe('NoteScreen: lista de tarefas', () => {
  it('mostra as tarefas na ordem recebida, com contagem, horário, aviso e concluída riscada', async () => {
    const rows = [
      open(buildTask({ title: 'Dentista', start_time: '10:30:00', end_time: '11:30:00', notify_minutes: 15 })),
      open(buildTask({ title: 'Ligar para o salão' })),
      open(buildTask({ title: 'Pagar a conta de luz', date: '2026-11-03' }), '2026-11-03'),
      open(buildTask({ title: 'Buscar encomenda nos Correios', date: '2026-11-05' }), '2026-11-05'),
      done(buildTask({ title: 'Separar roupa da academia' })),
    ]
    await renderReady(TODAY, { rows, body: '' })
    const items = screen.getAllByRole('listitem')
    expect(items.map((item) => item.querySelector('.nome')?.textContent)).toEqual([
      'Dentista',
      'Ligar para o salão',
      'Pagar a conta de luz',
      'Buscar encomenda nos Correios',
      'Separar roupa da academia',
    ])
    const counts = screen.getByText('4 abertas · 1 concluída')
    expect(counts.getAttribute('role')).toBe('status')
    expect(items[0].querySelector('.hora')?.textContent).toBe('das 10:30 –  às 11:30')
    expect(items[0].querySelector('.aviso')?.textContent).toBe('Aviso 15 min antes')
    expect(items[1].querySelector('.meta')).toBeNull()
    expect(items[4].classList.contains('feita')).toBe(true)
    const doneBox = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Separar roupa da academia' })
    expect(doneBox.checked).toBe(true)
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Dentista' }).checked).toBe(false)
  })

  it('indica a origem de quem veio de outro dia: de ontem e de terça, 3 nov', async () => {
    const rows = [
      open(buildTask({ title: 'Pagar a conta de luz', date: '2026-11-03' }), '2026-11-03'),
      open(buildTask({ title: 'Buscar encomenda', date: '2026-11-05' }), '2026-11-05'),
      open(buildTask({ title: 'Do próprio dia' })),
    ]
    await renderReady(TODAY, { rows, body: '' })
    const items = screen.getAllByRole('listitem')
    expect(items[0].querySelector('.origem')?.textContent).toBe('Vinda de terça, 3\u00a0nov')
    expect(items[1].querySelector('.origem')?.textContent).toBe('Vinda de ontem')
    expect(items[2].querySelector('.origem')).toBeNull()
  })

  it('escreve a antecedência do aviso em minutos, horas ou dias', async () => {
    const rows = [
      open(buildTask({ title: 'Uma hora', start_time: '09:00:00', end_time: '10:00:00', notify_minutes: 60 })),
      open(buildTask({ title: 'Um dia', start_time: '09:00:00', end_time: '10:00:00', notify_minutes: 1440 })),
      open(buildTask({ title: 'Duas horas', start_time: '09:00:00', end_time: '10:00:00', notify_minutes: 120 })),
      open(buildTask({ title: 'Sem aviso', start_time: '09:00:00', end_time: '10:00:00' })),
    ]
    await renderReady(TODAY, { rows, body: '' })
    const items = screen.getAllByRole('listitem')
    expect(items[0].querySelector('.aviso')?.textContent).toBe('Aviso 1 hora antes')
    expect(items[1].querySelector('.aviso')?.textContent).toBe('Aviso 1 dia antes')
    expect(items[2].querySelector('.aviso')?.textContent).toBe('Aviso 2 horas antes')
    expect(items[3].querySelector('.aviso')).toBeNull()
    expect(items[3].querySelector('.hora')).not.toBeNull()
  })

  it('tarefa remarcada mostra o destino, não tem caixa de concluir nem abre a janela', async () => {
    const rows = [
      open(buildTask({ title: 'Pagar a conta de luz' })),
      moved(buildTask({ title: 'Revisar orçamento', date: '2026-11-07' }), '2026-11-07'),
    ]
    await renderReady('2026-11-03', { rows, body: '' })
    const item = screen.getByText('Revisar orçamento').closest('li')
    if (!item) throw new Error('linha sem li')
    expect(item.classList.contains('remarcada')).toBe(true)
    expect(within(item).getByText('Remarcada para sábado, 7 nov')).not.toBeNull()
    expect(within(item).queryByRole('checkbox')).toBeNull()
    expect(within(item).queryByRole('button')).toBeNull()
    expect(screen.getByText('1 aberta · 1 remarcada')).not.toBeNull()
  })

  it('concluir em um dia aberto diferente de hoje grava done_on com o dia aberto', async () => {
    const task = buildTask({ title: 'Pagar a conta de luz', date: '2026-11-03' })
    await renderReady('2026-11-03', { rows: [open(task)], body: '' })
    const checkbox = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Pagar a conta de luz' })
    fireEvent.click(checkbox)
    expect(setDoneMock).toHaveBeenCalledTimes(1)
    expect(setDoneMock).toHaveBeenCalledWith(task.id, '2026-11-03')
    expect(checkbox.checked).toBe(true)
    expect(checkbox.closest('li')?.classList.contains('feita')).toBe(true)
    expect(screen.getByText('1 concluída')).not.toBeNull()
  })

  it('desmarcar reabre a tarefa com done_on nulo', async () => {
    const task = buildTask({ title: 'Separar roupa da academia' })
    await renderReady(TODAY, { rows: [done(task)], body: '' })
    const checkbox = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Separar roupa da academia' })
    fireEvent.click(checkbox)
    expect(setDoneMock).toHaveBeenCalledWith(task.id, null)
    expect(checkbox.checked).toBe(false)
    expect(screen.getByText('1 aberta')).not.toBeNull()
  })

  it('se concluir falha, a caixa volta ao que era e a tela avisa', async () => {
    setDoneMock.mockRejectedValue(OFFLINE)
    await renderReady(TODAY, { rows: [open(buildTask({ title: 'Dentista' }))], body: '' })
    const checkbox = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Dentista' })
    fireEvent.click(checkbox)
    expect(checkbox.checked).toBe(true)
    const warning = await screen.findByText('Não salvou. Sem conexão.')
    expect(warning.getAttribute('role')).toBe('status')
    expect(checkbox.checked).toBe(false)
    expect(checkbox.closest('li')?.classList.contains('feita')).toBe(false)
  })

  it('tocar no corpo da tarefa chama onOpenTask com a tarefa', async () => {
    const task = buildTask({ title: 'Ligar para o salão' })
    const onOpenTask = vi.fn()
    await renderReady(TODAY, { rows: [open(task)], body: '' }, { onOpenTask })
    fireEvent.click(screen.getByRole('button', { name: 'Ligar para o salão' }))
    expect(onOpenTask).toHaveBeenCalledWith(task)
    expect(setDoneMock).not.toHaveBeenCalled()
  })

  it('aceita um nome de 200 caracteres sem espaço', async () => {
    await renderReady(TODAY, { rows: [open(buildTask({ title: LONG_NAME }))], body: '' })
    expect(screen.getByRole('checkbox', { name: LONG_NAME })).not.toBeNull()
  })
})

describe('NoteScreen: estados da lista', () => {
  it('dia vazio hoje é igual ao mockup e o botão do card chama onNewTask', async () => {
    const onNewTask = vi.fn()
    await renderReady(TODAY, EMPTY, { onNewTask })
    expect(screen.getByRole('heading', { level: 3, name: 'Nada para hoje ainda' })).not.toBeNull()
    expect(screen.getByText('Quando surgir algo para fazer, anote aqui.')).not.toBeNull()
    expect(document.querySelector('.secao-cab .legenda')).toBeNull()
    const card = screen.getByRole('heading', { level: 3, name: 'Nada para hoje ainda' }).closest('.card')
    if (!card) throw new Error('card do estado vazio')
    fireEvent.click(within(card as HTMLElement).getByRole('button', { name: 'Nova tarefa' }))
    expect(onNewTask).toHaveBeenCalledTimes(1)
  })

  it('dia futuro vazio: Nada para este dia ainda', async () => {
    await renderReady('2026-11-18')
    expect(screen.getByRole('heading', { level: 3, name: 'Nada para este dia ainda' })).not.toBeNull()
    expect(screen.getByText('Quando surgir algo para fazer, anote aqui.')).not.toBeNull()
  })

  it('dia passado vazio não promete nada que ainda vem', async () => {
    await renderReady('2026-11-03')
    expect(screen.getByRole('heading', { level: 3, name: 'Nada neste dia' })).not.toBeNull()
    expect(screen.queryByText(/ainda/)).toBeNull()
  })

  it('enquanto carrega, diz Carregando…, não parece dia vazio e o campo fica desativado', () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    render(<NoteScreen day={TODAY} today={TODAY} />)
    const loading = screen.getByText('Carregando…').closest('[role="status"]')
    expect(loading?.getAttribute('aria-busy')).toBe('true')
    expect(screen.queryByText('Nada para hoje ainda')).toBeNull()
    expect(textbox().hasAttribute('disabled')).toBe(true)
  })

  it('sem rede ao abrir: a casca aparece, a lista diz Sem conexão. Tente de novo. e o campo não salva', async () => {
    fetchMock.mockRejectedValue(OFFLINE)
    render(<NoteScreen day={TODAY} today={TODAY} />)
    const message = await screen.findByText('Sem conexão. Tente de novo.')
    expect(message.closest('[role="alert"]')).not.toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Sexta, 6 de novembro' })).not.toBeNull()
    expect(screen.queryByText('Nada para hoje ainda')).toBeNull()
    expect(screen.queryByText('Carregando…')).toBeNull()
    const field = textbox()
    expect(field.hasAttribute('disabled')).toBe(true)
    vi.useFakeTimers()
    fireEvent.focus(field)
    fireEvent.blur(field)
    act(() => {
      vi.advanceTimersByTime(800)
    })
    expect(saveMock).not.toHaveBeenCalled()
  })

  it('Tentar de novo repete a mesma busca e, ao resolver, libera o campo com o texto carregado', async () => {
    fetchMock.mockRejectedValueOnce(OFFLINE).mockResolvedValueOnce({ rows: [], body: 'Texto que estava salvo' })
    render(<NoteScreen day={TODAY} today={TODAY} />)
    await screen.findByText('Sem conexão. Tente de novo.')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenLastCalledWith(TODAY, TODAY)
    expect(screen.getByText('Carregando…')).not.toBeNull()
    await waitFor(() => expect(textbox().hasAttribute('disabled')).toBe(false))
    expect(textbox().value).toBe('Texto que estava salvo')
    expect(screen.queryByText('Sem conexão. Tente de novo.')).toBeNull()
  })

  it('busca a nota do dia aberto com o hoje recebido', async () => {
    await renderReady('2026-11-03')
    expect(fetchMock).toHaveBeenCalledWith('2026-11-03', TODAY)
  })

  it('o botão flutuante Nova tarefa chama onNewTask', async () => {
    const onNewTask = vi.fn()
    await renderReady(TODAY, EMPTY, { onNewTask })
    const floating = document.querySelector<HTMLButtonElement>('button.flutuante')
    expect(floating?.getAttribute('aria-label')).toBe('Nova tarefa')
    if (!floating) throw new Error('botão flutuante')
    fireEvent.click(floating)
    expect(onNewTask).toHaveBeenCalledTimes(1)
  })

  it('a seção de hábitos ainda não desenha nada', async () => {
    await renderReady(TODAY)
    expect(screen.queryByRole('heading', { name: 'Hábitos' })).toBeNull()
    expect(document.querySelector('.faixa')).toBeNull()
  })
})

describe('NoteScreen: anotação do dia', () => {
  it('mostra a anotação carregada no campo rotulado', async () => {
    await renderReady(TODAY, { rows: [], body: 'Acordei cedo e o pilates rendeu.' })
    expect(screen.getByLabelText('Anotações do dia', { selector: 'textarea' })).toBe(textbox())
    expect(textbox().value).toBe('Acordei cedo e o pilates rendeu.')
    expect(textbox().getAttribute('placeholder')).toBe('Como foi o dia? Escreva o que quiser.')
  })

  it('sair do campo sem mudar o texto não salva', async () => {
    await renderReady(TODAY, { rows: [], body: 'Como estava' })
    const field = textbox()
    fireEvent.focus(field)
    fireEvent.blur(field)
    expect(saveMock).not.toHaveBeenCalled()
  })

  it('mudar e sair salva uma vez, com o texto novo, e mostra Salvo', async () => {
    await renderReady(TODAY, { rows: [], body: 'Como estava' })
    vi.useFakeTimers()
    const field = textbox()
    fireEvent.change(field, { target: { value: 'Como ficou' } })
    fireEvent.blur(field)
    expect(saveMock).toHaveBeenCalledTimes(1)
    expect(saveMock).toHaveBeenCalledWith(TODAY, 'Como ficou')
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(saveMock).toHaveBeenCalledTimes(1)
    await act(async () => {})
    const state = screen.getByText('Salvo')
    expect(state.getAttribute('role')).toBe('status')
  })

  it('salva 800 ms depois de parar de digitar, uma vez só', async () => {
    await renderReady(TODAY, { rows: [], body: '' })
    vi.useFakeTimers()
    const field = textbox()
    fireEvent.change(field, { target: { value: 'a' } })
    act(() => {
      vi.advanceTimersByTime(500)
    })
    fireEvent.change(field, { target: { value: 'ab' } })
    act(() => {
      vi.advanceTimersByTime(799)
    })
    expect(saveMock).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(saveMock).toHaveBeenCalledTimes(1)
    expect(saveMock).toHaveBeenCalledWith(TODAY, 'ab')
  })

  it('mostra Salvando… enquanto a gravação não termina', async () => {
    let finish: () => void = () => {}
    saveMock.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    await renderReady(TODAY, { rows: [], body: '' })
    const field = textbox()
    fireEvent.change(field, { target: { value: 'Texto' } })
    fireEvent.blur(field)
    expect(screen.getByText('Salvando…')).not.toBeNull()
    await act(async () => finish())
    expect(screen.getByText('Salvo')).not.toBeNull()
  })

  it('se salvar falha, o texto fica no campo e a tela diz Não salvou. Sem conexão.', async () => {
    saveMock.mockRejectedValue(OFFLINE)
    await renderReady(TODAY, { rows: [], body: 'Como estava' })
    const field = textbox()
    fireEvent.change(field, { target: { value: 'Texto novo' } })
    fireEvent.blur(field)
    const warning = await screen.findByText('Não salvou. Sem conexão.')
    expect(warning.getAttribute('role')).toBe('status')
    expect(textbox().value).toBe('Texto novo')
    expect(textbox().hasAttribute('disabled')).toBe(false)
  })

  it('depois da falha, sair do campo de novo tenta salvar outra vez', async () => {
    saveMock.mockRejectedValueOnce(OFFLINE)
    await renderReady(TODAY, { rows: [], body: 'Como estava' })
    const field = textbox()
    fireEvent.change(field, { target: { value: 'Texto novo' } })
    fireEvent.blur(field)
    await screen.findByText('Não salvou. Sem conexão.')
    fireEvent.focus(field)
    fireEvent.blur(field)
    expect(saveMock).toHaveBeenCalledTimes(2)
    await screen.findByText('Salvo')
  })

  it('não grava por cima enquanto uma gravação está em andamento; grava o texto final depois', async () => {
    let finishFirst: () => void = () => {}
    saveMock.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
    await renderReady(TODAY, { rows: [], body: '' })
    const field = textbox()
    fireEvent.change(field, { target: { value: 'primeiro' } })
    fireEvent.blur(field)
    expect(saveMock).toHaveBeenCalledTimes(1)
    fireEvent.change(field, { target: { value: 'primeiro e segundo' } })
    fireEvent.blur(field)
    expect(saveMock).toHaveBeenCalledTimes(1)
    await act(async () => finishFirst())
    expect(saveMock).toHaveBeenCalledTimes(2)
    expect(saveMock).toHaveBeenLastCalledWith(TODAY, 'primeiro e segundo')
    await screen.findByText('Salvo')
  })

  it('ao sair da tela com texto ainda não gravado, grava antes de desmontar', async () => {
    const { unmount } = await renderReady(TODAY, { rows: [], body: '' })
    vi.useFakeTimers()
    fireEvent.change(textbox(), { target: { value: 'Escrevi e troquei de dia' } })
    unmount()
    expect(saveMock).toHaveBeenCalledTimes(1)
    expect(saveMock).toHaveBeenCalledWith(TODAY, 'Escrevi e troquei de dia')
  })
})

describe('NoteScreen: anotação ao sair do app e falha fora da tela', () => {
  it('grava o texto pendente quando a página fica escondida ou descarrega', async () => {
    await renderReady(TODAY, { rows: [], body: '' })
    vi.useFakeTimers()
    fireEvent.change(textbox(), { target: { value: 'Saí do app no meio' } })
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(saveMock).toHaveBeenCalledTimes(1)
    expect(saveMock).toHaveBeenCalledWith(TODAY, 'Saí do app no meio')
    await act(async () => {})
    fireEvent.change(textbox(), { target: { value: 'Saí do app no meio e voltei' } })
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    expect(saveMock).toHaveBeenCalledTimes(2)
    expect(saveMock).toHaveBeenLastCalledWith(TODAY, 'Saí do app no meio e voltei')
  })

  it('se a gravação de desmontagem falha, o texto volta ao campo na próxima abertura do mesmo dia e é gravado de novo', async () => {
    saveMock.mockRejectedValueOnce({ message: 'TypeError: Failed to fetch' })
    const first = await renderReady('2026-11-02', { rows: [], body: 'Antigo' })
    fireEvent.change(textbox(), { target: { value: 'Texto que não subiu' } })
    first.unmount()
    expect(saveMock).toHaveBeenCalledTimes(1)
    await act(async () => {})
    await renderReady('2026-11-02', { rows: [], body: 'Antigo' })
    expect(textbox().value).toBe('Texto que não subiu')
    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(2), { timeout: 2000 })
    expect(saveMock).toHaveBeenLastCalledWith('2026-11-02', 'Texto que não subiu')
  })

  it('trata o erro simples do postgrest sem rede como falta de conexão', async () => {
    fetchMock.mockRejectedValue({ message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' })
    render(<NoteScreen day={TODAY} today={TODAY} />)
    expect(await screen.findByText('Sem conexão. Tente de novo.')).not.toBeNull()
  })
})

describe('NoteScreen: apagar arrastando, com desfazer', () => {
  function swipeDelete(title: string) {
    const layer = screen.getByRole('checkbox', { name: title }).closest('.tarefa-fio') as HTMLElement
    Object.defineProperty(layer, 'offsetWidth', { value: 300 })
    const point = (x: number) => ({ clientX: x, clientY: 0, pointerId: 1, pointerType: 'touch', button: 0 })
    fireEvent.pointerDown(layer, point(280))
    fireEvent.pointerMove(layer, point(150))
    fireEvent.pointerMove(layer, point(40))
    fireEvent.pointerUp(layer, point(40))
    act(() => void vi.advanceTimersByTime(250))
  }

  beforeEach(() => {
    deleteMock.mockReset()
    deleteMock.mockResolvedValue(undefined)
  })
  afterEach(() => vi.useRealTimers())

  it('mostra o aviso e o Desfazer devolve a tarefa sem apagar no banco', async () => {
    const task = buildTask({ title: 'Pagar conta' })
    await renderReady(TODAY, { rows: [open(task)], body: '' })
    vi.useFakeTimers()
    swipeDelete('Pagar conta')
    expect(screen.queryByRole('checkbox', { name: 'Pagar conta' })).toBeNull()
    expect(screen.getByText('Tarefa apagada')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Desfazer/ }))
    expect(screen.getByRole('checkbox', { name: 'Pagar conta' })).not.toBeNull()
    act(() => void vi.advanceTimersByTime(7000))
    expect(deleteMock).not.toHaveBeenCalled()
  })

  it('sem desfazer, apaga no banco depois de 6 segundos e o aviso some', async () => {
    const task = buildTask({ title: 'Pagar conta' })
    await renderReady(TODAY, { rows: [open(task)], body: '' })
    vi.useFakeTimers()
    swipeDelete('Pagar conta')
    act(() => void vi.advanceTimersByTime(5000))
    expect(deleteMock).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1500))
    expect(deleteMock).toHaveBeenCalledWith(task.id)
    expect(screen.queryByText('Tarefa apagada')).toBeNull()
  })

  it('sair da tela com o aviso aberto apaga na hora', async () => {
    const task = buildTask({ title: 'Pagar conta' })
    const view = await renderReady(TODAY, { rows: [open(task)], body: '' })
    vi.useFakeTimers()
    swipeDelete('Pagar conta')
    view.unmount()
    expect(deleteMock).toHaveBeenCalledWith(task.id)
  })

  it('se o banco falhar, a tarefa volta com aviso de erro', async () => {
    deleteMock.mockRejectedValue(OFFLINE)
    const task = buildTask({ title: 'Pagar conta' })
    await renderReady(TODAY, { rows: [open(task)], body: '' })
    vi.useFakeTimers()
    swipeDelete('Pagar conta')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6500)
    })
    expect(screen.getByRole('checkbox', { name: 'Pagar conta' })).not.toBeNull()
    expect(screen.getByText('Não apagou. Sem conexão.')).not.toBeNull()
  })
})
