import { ArrowRight, Check } from 'lucide-react'
import { useCallback } from 'react'
import { RouteLink } from '@/components/route-link'
import { Sheet } from '@/components/sheet'
import type { NoteRow, NoteRowState } from '@/domain/note'
import { formatDayTitle, relativeDayLabel } from '@/features/note/day-labels'
import { formatDayLong, formatDayShort } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'
import { plural } from '@/lib/text'
import { fetchDaySummary } from './month-api'
import type { SummaryHabit } from './month-api'
import { useLoad } from './use-load'

type Props = { day: ISODate; today: ISODate; onClose: () => void }

const STATE_LABEL: Record<NoteRowState, string> = { open: 'Aberta', done: 'Concluída', moved: 'Remarcada' }

function stateText(row: NoteRow): string {
  if (row.state !== 'moved' || row.movedTo === null) return STATE_LABEL[row.state]
  return `Remarcada para ${formatDayLong(row.movedTo).toLowerCase()}, ${formatDayShort(row.movedTo)}`
}

function StateIcon({ state }: { state: NoteRowState }) {
  if (state === 'done') return <Check className="pequeno" aria-hidden="true" />
  if (state === 'moved') return <ArrowRight className="pequeno" aria-hidden="true" />
  return null
}

function countsText(rows: NoteRow[]): string {
  const count = (state: NoteRowState) => rows.filter((row) => row.state === state).length
  const open = count('open')
  const done = count('done')
  const moved = count('moved')
  return [
    open > 0 && plural(open, 'aberta', 'abertas'),
    done > 0 && plural(done, 'concluída', 'concluídas'),
    moved > 0 && plural(moved, 'remarcada', 'remarcadas'),
  ]
    .filter(Boolean)
    .join(' · ')
}

function SummaryTasks({ rows }: { rows: NoteRow[] }) {
  return (
    <section aria-labelledby="resumo-tarefas">
      <div className="secao-cab">
        <h3 id="resumo-tarefas">Tarefas</h3>
        <span className="legenda">{countsText(rows)}</span>
      </div>
      <ul className="card tarefas leitura">
        {rows.map((row) => (
          <li key={row.task.id} className={`tarefa${row.state === 'done' ? ' feita' : ''}${row.state === 'moved' ? ' remarcada' : ''}`}>
            <div className="corpo">
              <span className="nome">{row.task.title}</span>
              <span className="estado">
                <StateIcon state={row.state} />
                {stateText(row)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function SummaryHabits({ habits }: { habits: SummaryHabit[] }) {
  return (
    <section aria-labelledby="resumo-habitos">
      <div className="secao-cab">
        <h3 id="resumo-habitos">Hábitos</h3>
        <span className="legenda">{plural(habits.length, 'marcado', 'marcados')}</span>
      </div>
      <ul className="habitos-dia">
        {habits.map((habit) => (
          <li key={habit.id} className={`chip-habito c-${habit.color}`}>
            <i>
              <Check aria-hidden="true" />
            </i>
            {habit.levelName ? `${habit.name}: ${habit.levelName}` : habit.name}
            {!habit.levelName && <span className="so-leitor">, feito</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function DaySummarySheet({ day, today, onClose }: Props) {
  const fetcher = useCallback(() => fetchDaySummary(day, today), [day, today])
  const { load, reload } = useLoad(fetcher)
  const noteRoute = { name: 'day', date: day === today ? null : day } as const
  const isEmpty = load.status === 'ready' && load.data.rows.length === 0 && load.data.habits.length === 0 && load.data.body.trim() === ''

  return (
    <Sheet
      title={formatDayTitle(day)}
      className="janela-resumo"
      onClose={onClose}
      footer={
        <div className="janela-rodape">
          <RouteLink route={noteRoute} className="botao primario">
            Abrir a nota do dia
            <ArrowRight aria-hidden="true" />
          </RouteLink>
        </div>
      }
    >
      <div className="janela-corpo">
        <p className="legenda">{relativeDayLabel(day, today)}</p>
        {load.status === 'loading' && (
          <div className="card vazio carregando" role="status" aria-busy="true">
            <p>Carregando…</p>
          </div>
        )}
        {load.status === 'error' && (
          <div className="card vazio" role="alert">
            <p>{load.message}</p>
            <button className="botao sec" type="button" onClick={reload}>
              Tentar de novo
            </button>
          </div>
        )}
        {isEmpty && (
          <div className="card vazio">
            <h3>Nada marcado neste dia</h3>
            <p>Abra a nota para criar uma tarefa ou escrever uma anotação.</p>
          </div>
        )}
        {load.status === 'ready' && !isEmpty && (
          <>
            {load.data.rows.length > 0 && <SummaryTasks rows={load.data.rows} />}
            {load.data.habits.length > 0 && <SummaryHabits habits={load.data.habits} />}
            {load.data.body.trim() !== '' && (
              <section aria-labelledby="resumo-anotacao">
                <div className="secao-cab">
                  <h3 id="resumo-anotacao">Anotações do dia</h3>
                </div>
                <p className="card texto-dia">{load.data.body}</p>
              </section>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}
