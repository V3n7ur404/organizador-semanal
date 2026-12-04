import { useRef } from 'react'
import type { TouchEvent } from 'react'

const MIN_DISTANCE_PX = 60
const HORIZONTAL_DOMINANCE = 2

type Handlers = { onLeft: () => void; onRight: () => void }
type Point = { x: number; y: number }

function isInsideDialog(target: EventTarget): boolean {
  return target instanceof Element && target.closest('dialog') !== null
}

export function useSwipe({ onLeft, onRight }: Handlers) {
  const start = useRef<Point | null>(null)

  function handleTouchStart(event: TouchEvent) {
    const touch = event.touches[0]
    start.current = touch && !isInsideDialog(event.target) ? { x: touch.clientX, y: touch.clientY } : null
  }

  function handleTouchEnd(event: TouchEvent) {
    const from = start.current
    const touch = event.changedTouches[0]
    start.current = null
    if (!from || !touch) return
    const horizontal = touch.clientX - from.x
    const vertical = touch.clientY - from.y
    if (Math.abs(horizontal) <= MIN_DISTANCE_PX) return
    if (Math.abs(horizontal) <= HORIZONTAL_DOMINANCE * Math.abs(vertical)) return
    if (horizontal < 0) onLeft()
    else onRight()
  }

  function handleTouchCancel() {
    start.current = null
  }

  return { onTouchStart: handleTouchStart, onTouchEnd: handleTouchEnd, onTouchCancel: handleTouchCancel }
}
