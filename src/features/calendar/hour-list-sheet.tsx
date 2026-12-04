import { Check } from 'lucide-react'
import { Sheet } from '@/components/sheet'
import type { Task } from '@/domain/note'
import type { ISODate } from '@/lib/dates'
import { plural } from '@/lib/text'
import { formatDayTitle } from '@/features/note/day-labels'
import { clock, taskEndTime } from './week-days'

type Props = {
  day: ISODate
  from: string
  to: string
  tasks: Task[]
  onOpenTask: (task: Task) => void
  onClose: () => void
}

function timeRange(task: Task): string {
  return `${clock(task.start_time ?? '')} às ${taskEndTime(task.start_time ?? '', task.end_time)}`
}

export function HourListSheet({ day, from, to, tasks, onOpenTask, onClose }: Props) {
  return (
    <Sheet title={formatDayTitle(day)} onClose={onClose}>
      <div className="janela-corpo">
        <p className="legenda">
          Das {from} às {to} · {plural(tasks.length, 'tarefa', 'tarefas')}
        </p>
        <p className="legenda">Toque numa tarefa para abrir.</p>
        <ul className="lista-horario" aria-label={`Tarefas das ${from} às ${to}`}>
          {tasks.map((task) => {
            const isDone = task.done_on !== null
            return (
              <li key={task.id}>
                <button className={`item-hora c-${task.color}${isDone ? ' feita' : ''}`} type="button" onClick={() => onOpenTask(task)}>
                  <span className="faixa" aria-hidden="true" />
                  <span className="corpo">
                    <span className="nome">{task.title}</span>
                    <span className="meta">
                      {isDone && <Check aria-hidden="true" />}
                      {timeRange(task)} · {isDone ? 'Concluída' : 'Aberta'}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </Sheet>
  )
}
