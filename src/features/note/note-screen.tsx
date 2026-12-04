import { Plus } from 'lucide-react'
import { useState } from 'react'
import type { NoteRow, Task } from '@/domain/note'
import type { ISODate } from '@/lib/dates'
import { plural } from '@/lib/text'
import { DayHeader } from './day-header'
import { DayText } from './day-text'
import { HabitStrip } from './habit-strip'
import { TaskRow } from './task-row'
import { TaskSheet } from './task-sheet'
import { UndoToast } from './undo-toast'
import { useDayNote } from './use-day-note'
import type { LoadState } from './use-day-note'

type Props = {
  day: ISODate
  today: ISODate
  onNewTask?: () => void
  onOpenTask?: (task: Task) => void
}

function countLegend(rows: NoteRow[]): string {
  const total = (state: NoteRow['state']) => rows.filter((row) => row.state === state).length
  const parts = [
    [total('open'), 'aberta', 'abertas'],
    [total('done'), 'concluída', 'concluídas'],
    [total('moved'), 'remarcada', 'remarcadas'],
  ] as const
  return parts
    .filter(([count]) => count > 0)
    .map(([count, singular, pluralForm]) => plural(count, singular, pluralForm))
    .join(' · ')
}

function emptyTitle(day: ISODate, today: ISODate): string {
  if (day === today) return 'Nada para hoje ainda'
  return day > today ? 'Nada para este dia ainda' : 'Nada neste dia'
}

function EmptyCard({ day, today, onNewTask }: { day: ISODate; today: ISODate; onNewTask?: () => void }) {
  return (
    <div className="card vazio">
      <h3>{emptyTitle(day, today)}</h3>
      {day >= today && <p>Quando surgir algo para fazer, anote aqui.</p>}
      <button className="botao sec" type="button" onClick={onNewTask}>
        <Plus aria-hidden="true" />
        Nova tarefa
      </button>
    </div>
  )
}

function LoadingCard() {
  return (
    <div className="card vazio carregando" role="status" aria-busy="true">
      <p>Carregando…</p>
    </div>
  )
}

function ErrorCard({ load, onRetry }: { load: Extract<LoadState, { status: 'error' }>; onRetry: () => void }) {
  return (
    <div className="card vazio" role="alert">
      <p>{load.message}</p>
      <button className="botao sec" type="button" onClick={onRetry}>
        Tentar de novo
      </button>
    </div>
  )
}

type SheetState = { mode: 'new' } | { mode: 'edit'; task: Task } | null

export function NoteScreen({ day, today, onNewTask, onOpenTask }: Props) {
  const note = useDayNote(day, today)
  const [sheet, setSheet] = useState<SheetState>(null)
  const [revealedId, setRevealedId] = useState<string | null>(null)
  const openNew = onNewTask ?? (() => setSheet({ mode: 'new' }))
  const openTask = onOpenTask ?? ((task: Task) => setSheet({ mode: 'edit', task }))
  const isReady = note.load.status === 'ready'
  const hasRows = isReady && note.rows.length > 0

  return (
    <div className="area-flutuante tela-dia">
      <main>
        <DayHeader day={day} today={today} />
        <HabitStrip day={day} />
        <section aria-labelledby="h-tarefas">
          <div className="secao-cab">
            <h2 id="h-tarefas">Tarefas</h2>
            {hasRows && (
              <span className="legenda" role="status">
                {countLegend(note.rows)}
              </span>
            )}
          </div>
          {note.load.status === 'loading' && <LoadingCard />}
          {note.load.status === 'error' && <ErrorCard load={note.load} onRetry={note.retry} />}
          {isReady && !hasRows && <EmptyCard day={day} today={today} onNewTask={openNew} />}
          {hasRows && (
            <ul className="card tarefas">
              {note.rows.map((row) => (
                <TaskRow
                  key={row.task.id}
                  row={row}
                  day={day}
                  onToggleDone={note.toggleDone}
                  onOpen={openTask}
                  isRevealed={revealedId === row.task.id}
                  onReveal={(isRevealed) => setRevealedId(isRevealed ? row.task.id : null)}
                  onDelete={(deleted) => {
                    setRevealedId(null)
                    note.removeTask(deleted)
                  }}
                />
              ))}
            </ul>
          )}
          <p className="estado-tarefas problema" role="status">
            {note.taskError ?? ''}
          </p>
        </section>
        <DayText body={note.body} isLocked={!isReady} save={note.save} onChange={note.changeBody} onBlur={note.flush} />
      </main>
      {note.removed && <UndoToast title={note.removed.task.title} onUndo={note.undoRemove} />}
      <button className="flutuante" type="button" aria-label="Nova tarefa" onClick={openNew}>
        <Plus aria-hidden="true" />
      </button>
      {sheet && (
        <TaskSheet
          mode={sheet.mode}
          task={sheet.mode === 'edit' ? sheet.task : undefined}
          initial={{ date: day }}
          today={today}
          onClose={() => setSheet(null)}
          onChanged={note.retry}
        />
      )}
    </div>
  )
}
