import type { CSSProperties } from 'react'
import { ArrowRight, Bell, Check, Clock, CornerUpLeft, X } from 'lucide-react'
import type { NoteRow, Task } from '@/domain/note'
import { addDays, formatDayLong, formatDayShort } from '@/lib/dates'
import type { ISODate } from '@/lib/dates'
import { plural } from '@/lib/text'
import { useSwipeDelete } from './use-swipe-delete'

type Props = {
  row: NoteRow
  day: ISODate
  onToggleDone: (row: NoteRow, isDone: boolean) => void
  onOpen?: (task: Task) => void
  isRevealed?: boolean
  onReveal?: (isRevealed: boolean) => void
  onDelete?: (row: NoteRow) => void
}

const MINUTES_PER_HOUR = 60
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR

function clock(time: string): string {
  return time.slice(0, 5)
}

export function formatNotice(minutes: number): string {
  if (minutes % MINUTES_PER_DAY === 0) return plural(minutes / MINUTES_PER_DAY, 'dia', 'dias')
  if (minutes % MINUTES_PER_HOUR === 0) return plural(minutes / MINUTES_PER_HOUR, 'hora', 'horas')
  if (minutes < MINUTES_PER_HOUR) return `${minutes} min`
  return `${Math.floor(minutes / MINUTES_PER_HOUR)} h ${minutes % MINUTES_PER_HOUR} min`
}

function dayShort(date: ISODate): string {
  return `${formatDayLong(date).toLowerCase()}, ${formatDayShort(date)}`
}

function originLabel(originDate: ISODate, day: ISODate): string {
  return originDate === addDays(day, -1) ? 'de ontem' : `de ${dayShort(originDate)}`
}

function TimeRange({ start, end }: { start: string; end: string | null }) {
  return (
    <span className="hora">
      <Clock className="pequeno" aria-hidden="true" />
      <span>
        {end === null ? (
          <>
            <span className="so-leitor">às </span>
            {clock(start)}
          </>
        ) : (
          <>
            <span className="so-leitor">das </span>
            {clock(start)}
            <span aria-hidden="true"> – </span>
            <span className="so-leitor"> às </span>
            {clock(end)}
          </>
        )}
      </span>
    </span>
  )
}

function Meta({ row, day }: { row: NoteRow; day: ISODate }) {
  const { task } = row
  const hasTime = task.start_time !== null
  const hasOrigin = row.originDate !== null
  if (!hasTime && !hasOrigin) return null
  return (
    <span className="meta">
      {task.start_time !== null && <TimeRange start={task.start_time} end={task.end_time} />}
      {hasTime && task.notify_minutes !== null && (
        <span className="aviso">
          <Bell className="pequeno" aria-hidden="true" />
          <span className="so-leitor">Aviso </span>
          {formatNotice(task.notify_minutes)} antes
        </span>
      )}
      {row.originDate !== null && (
        <span className="origem">
          <CornerUpLeft className="pequeno" aria-hidden="true" />
          <span className="so-leitor">Vinda </span>
          {originLabel(row.originDate, day)}
        </span>
      )}
    </span>
  )
}

function MovedRow({ row, movedTo }: { row: NoteRow; movedTo: ISODate }) {
  return (
    <li className="tarefa remarcada">
      <span className="anel" aria-hidden="true">
        <i>
          <ArrowRight />
        </i>
      </span>
      <div className="corpo">
        <span className="nome">{row.task.title}</span>
        <span className="meta">
          <span>Remarcada para {dayShort(movedTo)}</span>
        </span>
      </div>
    </li>
  )
}

function SwipeableRow({ row, day, onToggleDone, onOpen, isRevealed = false, onReveal, onDelete }: Props) {
  const nameId = `tn-${row.task.id}`
  const isDone = row.state === 'done'
  const swipe = useSwipeDelete({
    isOpen: isRevealed,
    onOpenChange: (isOpen) => onReveal?.(isOpen),
    onCommit: () => onDelete?.(row),
  })
  const isDisplaced = swipe.offset < 0
  const classes = [isDone ? 'tarefa feita' : 'tarefa', isDisplaced && 'deslocada', swipe.isCommitted && 'saindo'].filter(Boolean).join(' ')
  const layerClasses = ['tarefa-fio', isDisplaced && 'deslocada', swipe.isDragging && 'arrastando'].filter(Boolean).join(' ')
  return (
    <li className={classes}>
      <button
        className={swipe.offset <= -window.innerWidth * 0.5 ? 'apagar-arrasto pronto' : 'apagar-arrasto'}
        type="button"
        aria-label={`Excluir ${row.task.title}`}
        aria-hidden={!isRevealed}
        tabIndex={isRevealed ? 0 : -1}
        onClick={swipe.deleteNow}
      >
        <X aria-hidden="true" />
      </button>
      <div className={layerClasses} style={{ '--arrasto': `${swipe.offset}px` } as CSSProperties} {...swipe.handlers}>
        <span className="cx">
          <input
            type="checkbox"
            aria-labelledby={nameId}
            checked={isDone}
            onChange={(event) => onToggleDone(row, event.target.checked)}
          />
          <span className="marca">
            <Check aria-hidden="true" />
          </span>
        </span>
        <button className="corpo" type="button" onClick={() => onOpen?.(row.task)}>
          <span className="nome" id={nameId}>
            {row.task.title}
          </span>
          <Meta row={row} day={day} />
        </button>
      </div>
    </li>
  )
}

export function TaskRow(props: Props) {
  const { row } = props
  if (row.state === 'moved' && row.movedTo !== null) return <MovedRow row={row} movedTo={row.movedTo} />
  return <SwipeableRow {...props} />
}
