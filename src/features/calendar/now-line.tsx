import { cssVars } from '@/lib/css-vars'
import { nowSlots, SLOT_COUNT } from './week-days'

type Props = { now: Date }

function formatClock(now: Date): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

export function NowLine({ now }: Props) {
  const slots = nowSlots(now)
  if (slots < 0 || slots > SLOT_COUNT) return null
  return (
    <div className="agora" style={cssVars({ '--agora': slots })} aria-hidden="true">
      <span className="agora-pill">{formatClock(now)}</span>
    </div>
  )
}
