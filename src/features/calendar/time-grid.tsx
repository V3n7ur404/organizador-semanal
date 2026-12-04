import { Check } from 'lucide-react'
import { useState } from 'react'
import { layoutBlocks, MAX_BLOCK_COLUMNS } from '@/domain/block-layout'
import type { PlacedBlock } from '@/domain/block-layout'
import type { Task } from '@/domain/note'
import { cssVars } from '@/lib/css-vars'
import { plural } from '@/lib/text'
import type { ISODate } from '@/lib/dates'
import { HourListSheet } from './hour-list-sheet'
import { NowLine } from './now-line'
import { useNow } from './use-now'
import { clock, dayNumber, fullDayLabel, shortWeekday, slotRange, slotTime, SLOT_COUNT, taskEndTime } from './week-days'

type Props = {
  days: ISODate[]
  today: ISODate
  tasks: Task[]
  onEmptySlot: (day: ISODate, time: string) => void
  onTaskTap: (task: Task) => void
}

type Item = { task: Task; startSlot: number; endSlot: number; start: string; end: string }
type OpenList = { day: ISODate; from: string; to: string; items: Item[] }

const HOURS = Array.from({ length: SLOT_COUNT / 2 + 1 }, (_, index) => index * 2)

function toItems(tasks: Task[], day: ISODate): Item[] {
  return tasks
    .filter((task) => task.date === day && task.start_time !== null)
    .map((task) => {
      const start = clock(task.start_time ?? '')
      const end = taskEndTime(task.start_time ?? '', task.end_time)
      return { task, start, end, ...slotRange(start, end) }
    })
}

function blockLabel(item: Item, day: ISODate, hiddenCount: number): string {
  const parts = [item.task.title, fullDayLabel(day), `das ${item.start} às ${item.end}`]
  if (item.task.done_on !== null) parts.push('concluída')
  const label = parts.join(', ')
  if (hiddenCount === 0) return label
  return `${label}, mais ${plural(hiddenCount, 'tarefa', 'tarefas')} no mesmo horário. Abre a lista do horário`
}

function overlapping(items: Item[], block: Item): Item[] {
  return items
    .filter((item) => item.startSlot < block.endSlot && item.endSlot > block.startSlot)
    .sort((a, b) => a.startSlot - b.startSlot || a.task.title.localeCompare(b.task.title))
}

type BlockProps = { item: Item; placed: PlacedBlock; day: ISODate; onOpen: () => void }

function Block({ item, placed, day, onOpen }: BlockProps) {
  const rows = item.endSlot - item.startSlot
  const isDone = item.task.done_on !== null
  const classes = ['bloco', `c-${item.task.color}`, isDone && 'feita', placed.columns > 1 && 'par', placed.hiddenCount > 0 && 'com-mais']
  return (
    <li>
      <button
        className={classes.filter(Boolean).join(' ')}
        type="button"
        style={cssVars({ '--i': item.startSlot, '--n': rows, '--l': rows * 2, '--k': placed.column, '--m': placed.columns })}
        aria-label={blockLabel(item, day, placed.hiddenCount)}
        aria-haspopup={placed.hiddenCount > 0 ? 'dialog' : undefined}
        onClick={onOpen}
      >
        <span className="tit">
          {isDone && <Check className="ok" aria-hidden="true" />}
          {item.task.title}
        </span>
        {placed.hiddenCount > 0 && <span className="mais-n">+{placed.hiddenCount}</span>}
      </button>
    </li>
  )
}

type ColumnProps = {
  day: ISODate
  isToday: boolean
  now: Date
  items: Item[]
  onEmptySlot: Props['onEmptySlot']
  onTaskTap: Props['onTaskTap']
  onOpenList: (list: OpenList) => void
}

function DayColumn({ day, isToday, now, items, onEmptySlot, onTaskTap, onOpenList }: ColumnProps) {
  const headingId = `dia-${day}`
  const placed = layoutBlocks(
    items.map((item) => ({ id: item.task.id, start: slotTime(item.startSlot), end: slotTime(item.endSlot) })),
    MAX_BLOCK_COLUMNS,
  )
  const covered = new Set<number>()
  for (const item of items) for (let slot = item.startSlot; slot < item.endSlot; slot += 1) covered.add(slot)
  const emptySlots = Array.from({ length: SLOT_COUNT }, (_, slot) => slot).filter((slot) => !covered.has(slot))
  const clockText = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  function openBlock(item: Item, hiddenCount: number) {
    if (hiddenCount === 0) return onTaskTap(item.task)
    onOpenList({ day, from: slotTime(item.startSlot), to: slotTime(item.endSlot), items: overlapping(items, item) })
  }

  return (
    <section className={isToday ? 'col hoje' : 'col'} aria-labelledby={headingId}>
      <h2 className="so-leitor" id={headingId} aria-current={isToday ? 'date' : undefined}>
        {isToday ? `${fullDayLabel(day)}, hoje` : fullDayLabel(day)}
      </h2>
      {isToday && <p className="so-leitor">Agora são {clockText}.</p>}
      <ul>
        {placed.map((block) => {
          const item = items.find((candidate) => candidate.task.id === block.id)
          if (!item) return null
          return <Block key={item.task.id} item={item} placed={block} day={day} onOpen={() => openBlock(item, block.hiddenCount)} />
        })}
        {emptySlots.map((slot) => (
          <li key={slot}>
            <button
              className="cel"
              type="button"
              style={cssVars({ '--i': slot })}
              aria-label={`Nova tarefa, ${fullDayLabel(day)}, ${slotTime(slot)}`}
              onClick={() => onEmptySlot(day, slotTime(slot))}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function TimeGrid({ days, today, tasks, onEmptySlot, onTaskTap }: Props) {
  const now = useNow()
  const [openList, setOpenList] = useState<OpenList | null>(null)
  const todayIndex = days.indexOf(today)

  function handleListTask(task: Task) {
    setOpenList(null)
    onTaskTap(task)
  }

  return (
    <div className="grade-tudo" style={cssVars({ '--dias': days.length, '--hoje-pos': Math.max(todayIndex, 0) })}>
      <div className="cab-semana" aria-hidden="true">
        <span className="cab-hora" />
        {days.map((day) => (
          <div key={day} className={day === today ? 'cab-dia hoje' : 'cab-dia'}>
            <span className="sem">{shortWeekday(day)}</span>
            <span className="num">{dayNumber(day)}</span>
          </div>
        ))}
      </div>
      <div className="grade">
        <div className="horas" aria-hidden="true">
          {HOURS.map((slot) => (
            <span key={slot} className="hora" style={cssVars({ '--i': slot })}>
              {slotTime(slot)}
            </span>
          ))}
        </div>
        {days.map((day) => (
          <DayColumn
            key={day}
            day={day}
            isToday={day === today}
            now={now}
            items={toItems(tasks, day)}
            onEmptySlot={onEmptySlot}
            onTaskTap={onTaskTap}
            onOpenList={setOpenList}
          />
        ))}
        {todayIndex >= 0 && <NowLine now={now} />}
      </div>
      {openList && (
        <HourListSheet
          day={openList.day}
          from={openList.from}
          to={openList.to}
          tasks={openList.items.map((item) => item.task)}
          onOpenTask={handleListTask}
          onClose={() => setOpenList(null)}
        />
      )}
    </div>
  )
}
