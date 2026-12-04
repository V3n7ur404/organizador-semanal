import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useSwipe } from './use-swipe'

afterEach(cleanup)

function Surface({ onLeft, onRight }: { onLeft: () => void; onRight: () => void }) {
  const swipe = useSwipe({ onLeft, onRight })
  return (
    <div data-testid="area" {...swipe}>
      <dialog open data-testid="janela" />
    </div>
  )
}

function swipeFrom(target: Element, dx: number, dy: number) {
  fireEvent.touchStart(target, { touches: [{ clientX: 200, clientY: 300 }] })
  fireEvent.touchEnd(target, { changedTouches: [{ clientX: 200 + dx, clientY: 300 + dy }] })
}

function setup() {
  const onLeft = vi.fn()
  const onRight = vi.fn()
  render(<Surface onLeft={onLeft} onRight={onRight} />)
  return { onLeft, onRight, area: screen.getByTestId('area') }
}

describe('useSwipe', () => {
  it('horizontal 80 e vertical 10 dispara, para o lado do deslize', () => {
    const { onLeft, onRight, area } = setup()
    swipeFrom(area, -80, 10)
    expect(onLeft).toHaveBeenCalledTimes(1)
    swipeFrom(area, 80, -10)
    expect(onRight).toHaveBeenCalledTimes(1)
  })

  it('horizontal 80 e vertical 60 não dispara', () => {
    const { onLeft, onRight, area } = setup()
    swipeFrom(area, 80, 60)
    swipeFrom(area, -80, 60)
    expect(onLeft).not.toHaveBeenCalled()
    expect(onRight).not.toHaveBeenCalled()
  })

  it('horizontal 40 não dispara, nem exatamente 60', () => {
    const { onLeft, onRight, area } = setup()
    swipeFrom(area, 40, 0)
    swipeFrom(area, -60, 0)
    expect(onLeft).not.toHaveBeenCalled()
    expect(onRight).not.toHaveBeenCalled()
  })

  it('deslize dentro de uma janela não troca de semana', () => {
    const { onLeft, onRight } = setup()
    swipeFrom(screen.getByTestId('janela'), -120, 0)
    expect(onLeft).not.toHaveBeenCalled()
    expect(onRight).not.toHaveBeenCalled()
  })

  it('toque cancelado não dispara no fim seguinte', () => {
    const { onLeft, area } = setup()
    fireEvent.touchStart(area, { touches: [{ clientX: 200, clientY: 300 }] })
    fireEvent.touchCancel(area)
    fireEvent.touchEnd(area, { changedTouches: [{ clientX: 50, clientY: 300 }] })
    expect(onLeft).not.toHaveBeenCalled()
  })
})
