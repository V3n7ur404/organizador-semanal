import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'

export const REVEAL_PX = 88
const SLOP_PX = 8
const COMMIT_RATIO = 0.6
const COMMIT_DELAY_MS = 200

type Gesture = { x: number; y: number; from: number; width: number; isLocked: boolean }
type Options = { isOpen: boolean; onOpenChange: (isOpen: boolean) => void; onCommit: () => void }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function useSwipeDelete({ isOpen, onOpenChange, onCommit }: Options) {
  const [dragOffset, setDragOffset] = useState<number | null>(null)
  const [isCommitted, setIsCommitted] = useState(false)
  const gesture = useRef<Gesture | null>(null)
  const latestOffset = useRef(0)
  const didDrag = useRef(false)
  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const restingOffset = isOpen ? -REVEAL_PX : 0
  const offset = dragOffset ?? restingOffset

  useEffect(
    () => () => {
      if (commitTimer.current !== null) clearTimeout(commitTimer.current)
    },
    [],
  )

  function commit(width: number) {
    setDragOffset(-width)
    setIsCommitted(true)
    commitTimer.current = setTimeout(onCommit, COMMIT_DELAY_MS)
  }

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    if (isCommitted || (event.pointerType === 'mouse' && event.button !== 0)) return
    gesture.current = { x: event.clientX, y: event.clientY, from: offset, width: event.currentTarget.offsetWidth, isLocked: false }
    didDrag.current = false
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    const current = gesture.current
    if (!current) return
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y
    if (!current.isLocked) {
      if (Math.abs(dy) > SLOP_PX && Math.abs(dy) > Math.abs(dx)) {
        gesture.current = null
        return
      }
      if (Math.abs(dx) <= SLOP_PX || Math.abs(dx) <= Math.abs(dy)) return
      current.isLocked = true
      event.currentTarget.setPointerCapture?.(event.pointerId)
    }
    didDrag.current = true
    latestOffset.current = clamp(current.from + dx, -current.width, 0)
    setDragOffset(latestOffset.current)
  }

  function handlePointerUp() {
    const current = gesture.current
    gesture.current = null
    if (!current?.isLocked) return
    const final = latestOffset.current
    if (final <= -current.width * COMMIT_RATIO) {
      commit(current.width)
      return
    }
    setDragOffset(null)
    onOpenChange(final < -REVEAL_PX / 2)
  }

  function handlePointerCancel() {
    gesture.current = null
    setDragOffset(null)
  }

  function handleClickCapture(event: MouseEvent<HTMLElement>) {
    if (didDrag.current) {
      didDrag.current = false
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (!isOpen) return
    event.preventDefault()
    event.stopPropagation()
    onOpenChange(false)
  }

  const isDragging = dragOffset !== null && !isCommitted
  const handlers = {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: handlePointerCancel,
    onClickCapture: handleClickCapture,
  }
  return { offset, isDragging, isCommitted, handlers, deleteNow: () => commit(window.innerWidth) }
}
