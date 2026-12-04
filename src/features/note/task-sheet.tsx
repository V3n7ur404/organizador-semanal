import { Bell, Check, Trash2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent, ReactNode } from 'react'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { Sheet } from '@/components/sheet'
import { colorName } from '@/domain/color-names'
import type { Task } from '@/domain/note'
import type { ISODate } from '@/lib/dates'
import { createTask, deleteTask, rescheduleTask, TASK_COLORS, updateTask } from './note-api'
import { saveFailureMessage } from './note-saver'
import { describeDay } from './day-labels'
import { DeleteConfirm } from './delete-confirm'
import { NotifyToggle } from './notify-toggle'
import {
  defaultEndTime,
  describeNotice,
  emptyTaskForm,
  isSameTaskForm,
  NOTICE_LABELS,
  NOTICE_PRESETS,
  taskFormFromTask,
  taskInputFrom,
  TITLE_MAX_LENGTH,
  UNIT_LABELS,
  validateTask,
} from './task-form'
import type { CustomUnit, NoticePreset, TaskFormError, TaskFormField, TaskFormValues } from './task-form'

type Props = {
  mode: 'new' | 'edit'
  task?: Task
  initial?: { date: ISODate; startTime?: string | null }
  today: ISODate
  onClose: () => void
  onChanged: () => void
}

type Confirm = 'discard' | 'delete' | null

const UNITS: CustomUnit[] = ['min', 'h', 'd']

function Chip({ name, value, checked, label, onChange, field }: {
  name: string
  value: string
  checked: boolean
  label: string
  onChange: () => void
  field?: string
}) {
  return (
    <label className="ficha">
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} data-field={field} />
      <Check aria-hidden="true" />
      <span>{label}</span>
    </label>
  )
}

function FieldError({ id, error }: { id: string; error?: TaskFormError }) {
  if (!error) return null
  return (
    <p className="msg-erro" id={id}>
      <strong>{error.message}</strong>
    </p>
  )
}

function initialValues({ mode, task, initial }: Pick<Props, 'mode' | 'task' | 'initial'>, today: ISODate): TaskFormValues {
  if (mode === 'edit' && task) return taskFormFromTask(task)
  return emptyTaskForm(initial?.date ?? today, initial?.startTime ?? null)
}

export function TaskSheet({ mode, task, initial, today, onClose, onChanged }: Props) {
  const ids = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const [start] = useState(() => initialValues({ mode, task, initial }, today))
  const [values, setValues] = useState<TaskFormValues>(start)
  const [showErrors, setShowErrors] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<Confirm>(null)

  const isDone = mode === 'edit' && task?.done_on !== null && task?.done_on !== undefined
  const isDirty = !isSameTaskForm(values, start)
  const errors = showErrors ? currentErrors() : []
  const errorOf = (field: TaskFormField) => errors.find((error) => error.field === field)

  function currentErrors(): TaskFormError[] {
    const found = validateTask(values)
    if (mode !== 'edit') return found
    const before = taskInputFrom(start)
    const now = taskInputFrom(values)
    const noticeUnchanged =
      before.date === now.date && before.startTime === now.startTime && before.notifyMinutes === now.notifyMinutes
    return noticeUnchanged ? found.filter((error) => error.field !== 'notify') : found
  }

  function patch(change: Partial<TaskFormValues>) {
    setValues((current) => ({ ...current, ...change }))
  }

  function handleStart(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.value
    setValues((current) => {
      const followsDefault = current.end === defaultEndTime(current.start)
      return { ...current, start: next, end: followsDefault && next ? defaultEndTime(next) : current.end }
    })
  }

  function focusField(field: TaskFormField) {
    const target = formRef.current?.querySelector<HTMLElement>(`[data-field="${field}"]`)
    target?.focus()
  }

  async function handleSave() {
    if (isBusy) return
    const found = currentErrors()
    setShowErrors(true)
    if (found.length > 0) {
      focusField(found[0].field)
      return
    }
    setIsBusy(true)
    setApiError(null)
    try {
      const input = taskInputFrom(values)
      if (mode === 'edit' && task) {
        await updateTask(task.id, {
          title: input.title,
          color: input.color,
          startTime: input.startTime,
          endTime: input.endTime,
          notifyMinutes: input.notifyMinutes,
        })
        if (!isDone && input.date !== task.date) await rescheduleTask(task.id, input.date, today)
      } else {
        await createTask(input)
      }
      onChanged()
      onClose()
    } catch (error: unknown) {
      setApiError(saveFailureMessage(error))
      setIsBusy(false)
    }
  }

  async function handleDelete() {
    if (isBusy || !task) return
    setIsBusy(true)
    setApiError(null)
    try {
      await deleteTask(task.id)
      onChanged()
      onClose()
    } catch (error: unknown) {
      setApiError(saveFailureMessage(error).replace('Não salvou', 'Não apagou'))
      setIsBusy(false)
    }
  }

  function handleRequestClose() {
    if (isDirty) setConfirm('discard')
    else onClose()
  }

  function handleTitleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') event.preventDefault()
  }

  const titleError = errorOf('title')
  const endError = errorOf('end')
  const noticeError = errorOf('notify')
  const noticeText = values.hasNotice ? describeNotice(values, today) : null
  const dayId = `${ids}-dia`
  const dayNote = isDone ? 'Tarefa concluída não muda de dia. Desfaça a conclusão para remarcar.' : describeDay(values.date, today)
  const customId = `${ids}-qtd`

  const footer: ReactNode =
    mode === 'edit' ? (
      <div className="janela-rodape duas">
        <button className="botao apagar" type="button" onClick={() => setConfirm('delete')}>
          <Trash2 aria-hidden="true" />
          Apagar
        </button>
        <button className="botao primario" type="button" onClick={handleSave} aria-busy={isBusy || undefined}>
          Salvar
        </button>
      </div>
    ) : (
      <div className="janela-rodape">
        <button className="botao primario" type="button" onClick={handleSave} aria-busy={isBusy || undefined}>
          Salvar
        </button>
      </div>
    )

  return (
    <>
      <Sheet title={mode === 'edit' ? 'Editar tarefa' : 'Nova tarefa'} onClose={handleRequestClose} className="janela-tarefa">
        <form className="janela-form" ref={formRef} noValidate onSubmit={(event) => event.preventDefault()}>
          <div className="janela-corpo">
            <div className="par">
              <label className="rotulo" htmlFor={`${ids}-nome`}>
                Nome
              </label>
              <input
                className="entrada"
                type="text"
                id={`${ids}-nome`}
                data-field="title"
                value={values.title}
                maxLength={TITLE_MAX_LENGTH}
                placeholder="O que precisa ser feito?"
                autoComplete="off"
                enterKeyHint="done"
                aria-invalid={titleError ? true : undefined}
                aria-describedby={titleError ? `${ids}-nome-erro` : undefined}
                onKeyDown={handleTitleKey}
                onChange={(event) => patch({ title: event.target.value })}
              />
              <FieldError id={`${ids}-nome-erro`} error={titleError} />
            </div>
            <div className="par">
              <label className="rotulo" htmlFor={dayId}>
                Dia
              </label>
              <input
                className="entrada"
                type="date"
                id={dayId}
                value={values.date}
                disabled={isDone}
                aria-describedby={`${dayId}-apoio`}
                onChange={(event) => event.target.value && patch({ date: event.target.value })}
              />
              <p className="apoio" id={`${dayId}-apoio`}>
                {dayNote}
              </p>
            </div>
            <fieldset className="grupo">
              <legend className="so-leitor">Horário e aviso</legend>
              <div className="linha-interruptor">
                <div className="txt">
                  <label htmlFor={`${ids}-usa-hora`}>Horário</label>
                  <span className="apoio" id={`${ids}-apoio-hora`}>
                    {values.hasTime ? 'Defina quando começa e quando termina.' : 'Sem horário, a tarefa vale o dia todo.'}
                  </span>
                </div>
                <input
                  className="interruptor"
                  type="checkbox"
                  role="switch"
                  id={`${ids}-usa-hora`}
                  checked={values.hasTime}
                  aria-describedby={`${ids}-apoio-hora`}
                  onChange={(event) => patch({ hasTime: event.target.checked })}
                />
              </div>
              {values.hasTime && (
                <>
                  <div className="horas">
                    <div className="par">
                      <label className="rotulo" htmlFor={`${ids}-inicio`}>
                        Começa às
                      </label>
                      <input className="entrada" type="time" id={`${ids}-inicio`} value={values.start} onChange={handleStart} />
                    </div>
                    <div className="par">
                      <label className="rotulo" htmlFor={`${ids}-fim`}>
                        Termina às
                      </label>
                      <input
                        className="entrada"
                        type="time"
                        id={`${ids}-fim`}
                        data-field="end"
                        value={values.end}
                        aria-invalid={endError ? true : undefined}
                        aria-describedby={endError ? `${ids}-fim-erro` : undefined}
                        onChange={(event) => patch({ end: event.target.value })}
                      />
                      <FieldError id={`${ids}-fim-erro`} error={endError} />
                    </div>
                  </div>
                  <div className="corte" aria-hidden="true" />
                  <div className="bloco-aviso">
                    <NotifyToggle id={`${ids}-usa-aviso`} checked={values.hasNotice} onChange={(hasNotice) => patch({ hasNotice })} />
                    {values.hasNotice && (
                      <>
                        <fieldset className="par">
                          <legend className="rotulo">Quanto tempo antes</legend>
                          <div className="opcoes">
                            {NOTICE_PRESETS.map((preset, index) => (
                              <Chip
                                key={preset}
                                name={`${ids}-antes`}
                                value={preset}
                                label={NOTICE_LABELS[preset]}
                                checked={values.noticePreset === preset}
                                field={index === 0 && values.noticePreset !== 'outro' ? 'notify' : undefined}
                                onChange={() => patch({ noticePreset: preset })}
                              />
                            ))}
                            <Chip
                              name={`${ids}-antes`}
                              value="outro"
                              label="Outro"
                              checked={values.noticePreset === 'outro'}
                              onChange={() => patch({ noticePreset: 'outro' as NoticePreset })}
                            />
                          </div>
                        </fieldset>
                        {values.noticePreset === 'outro' && (
                          <div className="sub">
                            <div className="par">
                              <label className="rotulo" htmlFor={customId}>
                                Quantidade
                              </label>
                              <input
                                className="entrada"
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={999}
                                id={customId}
                                data-field="notify"
                                value={values.customAmount}
                                aria-invalid={noticeError ? true : undefined}
                                aria-describedby={noticeError ? `${ids}-aviso-erro` : undefined}
                                onChange={(event) => patch({ customAmount: event.target.value })}
                              />
                            </div>
                            <fieldset className="par">
                              <legend className="rotulo">Unidade</legend>
                              <div className="opcoes">
                                {UNITS.map((unit) => (
                                  <Chip
                                    key={unit}
                                    name={`${ids}-unidade`}
                                    value={unit}
                                    label={UNIT_LABELS[unit]}
                                    checked={values.customUnit === unit}
                                    onChange={() => patch({ customUnit: unit })}
                                  />
                                ))}
                              </div>
                            </fieldset>
                          </div>
                        )}
                        <FieldError id={`${ids}-aviso-erro`} error={noticeError} />
                        <p className="apoio aviso-quando" role="status">
                          {noticeText && (
                            <>
                              <Bell aria-hidden="true" />
                              <span>{noticeText}</span>
                            </>
                          )}
                        </p>
                      </>
                    )}
                  </div>
                </>
              )}
            </fieldset>
            <fieldset className="cores" aria-describedby={`${ids}-apoio-cor`}>
              <legend className="rotulo">Cor</legend>
              <p className="apoio" id={`${ids}-apoio-cor`}>
                É a cor do bloco no calendário da semana.
              </p>
              <div className="cores-grade">
                {TASK_COLORS.map((color) => (
                  <label key={color} className={`cor c-${color}`}>
                    <input
                      type="radio"
                      name={`${ids}-cor`}
                      value={color}
                      checked={values.color === color}
                      onChange={() => patch({ color })}
                    />
                    <span className="amostra">
                      <Check aria-hidden="true" />
                    </span>
                    <span className="nome">{colorName(color)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {apiError && confirm === null && (
              <p className="msg-erro" role="alert">
                <strong>{apiError}</strong>
              </p>
            )}
          </div>
          {footer}
        </form>
      </Sheet>
      {confirm === 'discard' && (
        <ConfirmSheet
          title="Descartar alterações?"
          description="O que você mudou não será salvo."
          confirmLabel="Descartar"
          keepLabel="Continuar editando"
          isDanger
          onConfirm={onClose}
          onKeep={() => setConfirm(null)}
        />
      )}
      {confirm === 'delete' && task && (
        <DeleteConfirm title={task.title} isBusy={isBusy} error={apiError} onConfirm={handleDelete} onKeep={() => setConfirm(null)} />
      )}
    </>
  )
}
