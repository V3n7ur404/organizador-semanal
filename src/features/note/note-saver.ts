import { isOfflineError } from '@/lib/offline'
import type { ISODate } from '@/lib/dates'
import { saveDayNote } from './note-api'

export type SaveState = { status: 'idle' | 'saving' | 'saved' } | { status: 'error'; message: string }

const SAVE_DELAY_MS = 800
const pendingByDay = new Map<ISODate, string>()

export function saveFailureMessage(error: unknown): string {
  return isOfflineError(error) ? 'Não salvou. Sem conexão.' : 'Não salvou. Tente de novo.'
}

export function createNoteSaver(onState: (state: SaveState) => void) {
  let day: ISODate | null = null
  let text = ''
  let savedText: string | null = null
  let isSaving = false
  let isAttached = true
  let timer: ReturnType<typeof setTimeout> | null = null

  function report(state: SaveState) {
    if (isAttached) onState(state)
  }

  function clearTimer() {
    if (timer === null) return
    clearTimeout(timer)
    timer = null
  }

  function hasUnsavedText() {
    return savedText !== null && text !== savedText
  }

  function flush() {
    clearTimer()
    if (day === null || !hasUnsavedText() || isSaving) return
    const target = day
    const pending = text
    isSaving = true
    report({ status: 'saving' })
    saveDayNote(target, pending)
      .then(() => {
        if (day === target) savedText = pending
        pendingByDay.delete(target)
        isSaving = false
        report({ status: 'saved' })
        if (hasUnsavedText()) flush()
      })
      .catch((error: unknown) => {
        isSaving = false
        if (!isAttached || day !== target) pendingByDay.set(target, pending)
        report({ status: 'error', message: saveFailureMessage(error) })
      })
  }

  return {
    seed(nextDay: ISODate, serverBody: string, typed: string) {
      day = nextDay
      savedText = serverBody
      const pending = pendingByDay.get(nextDay)
      text = pending !== undefined && pending !== serverBody ? pending : typed
      return text
    },
    resume() {
      if (hasUnsavedText() && timer === null) timer = setTimeout(flush, SAVE_DELAY_MS)
    },
    loaded(nextDay: ISODate, body: string) {
      if (day !== nextDay) {
        if (day !== null && hasUnsavedText()) flush()
        day = nextDay
        text = body
        savedText = body
        const pending = pendingByDay.get(nextDay)
        if (pending !== undefined && pending !== body) {
          text = pending
          timer = setTimeout(flush, SAVE_DELAY_MS)
        }
        return text
      }
      if (!hasUnsavedText()) text = body
      savedText = body
      return text
    },
    change(next: string) {
      text = next
      report({ status: 'idle' })
      clearTimer()
      timer = setTimeout(flush, SAVE_DELAY_MS)
    },
    flush,
    attach() {
      isAttached = true
    },
    detach() {
      isAttached = false
      flush()
    },
  }
}

export type NoteSaver = ReturnType<typeof createNoteSaver>
