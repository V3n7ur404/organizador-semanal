import { describe, expect, it } from 'vitest'
import type { ISODate } from '@/lib/dates'
import { habitDayState, monthStats, streaks } from './habit-stats'

const TODAY: ISODate = '2026-11-06'

function entriesOf(...dates: ISODate[]): Set<ISODate> {
  return new Set(dates)
}

describe('habitDayState', () => {
  const startDate: ISODate = '2026-11-03'
  const entries = entriesOf('2026-11-05')

  it('dia anterior ao início é before-start', () => {
    expect(habitDayState('2026-11-02', startDate, TODAY, entries)).toBe('before-start')
  })

  it('dia depois de hoje é future', () => {
    expect(habitDayState('2026-11-07', startDate, TODAY, entries)).toBe('future')
  })

  it('dia com entrada é marked', () => {
    expect(habitDayState('2026-11-05', startDate, TODAY, entries)).toBe('marked')
  })

  it('dia ativo sem entrada é empty, inclusive o dia de início e hoje', () => {
    expect(habitDayState('2026-11-04', startDate, TODAY, entries)).toBe('empty')
    expect(habitDayState('2026-11-03', startDate, TODAY, entries)).toBe('empty')
    expect(habitDayState(TODAY, startDate, TODAY, entries)).toBe('empty')
  })
})

describe('monthStats', () => {
  it('hábito criado hoje, sem entrada: 0 de 1', () => {
    expect(monthStats(entriesOf(), TODAY, '2026-11', TODAY)).toEqual({ marked: 0, active: 1 })
  })

  it('conta só os dias ativos de cada mês', () => {
    const startDate: ISODate = '2026-10-20'
    expect(monthStats(entriesOf(), startDate, '2026-11', TODAY).active).toBe(6)
    expect(monthStats(entriesOf(), startDate, '2026-10', TODAY).active).toBe(12)
    expect(monthStats(entriesOf(), startDate, '2026-09', TODAY).active).toBe(0)
  })

  it('ignora entrada anterior a start_date', () => {
    const entries = entriesOf('2026-10-19', '2026-10-20', '2026-10-25')
    expect(monthStats(entries, '2026-10-20', '2026-10', TODAY)).toEqual({ marked: 2, active: 12 })
  })
})

describe('streaks', () => {
  const startDate: ISODate = '2026-10-20'

  it('conta a sequência que termina hoje', () => {
    const entries = entriesOf('2026-11-04', '2026-11-05', '2026-11-06')
    expect(streaks(entries, startDate, TODAY).current).toBe(3)
  })

  it('hoje ainda vazio não zera a sequência', () => {
    expect(streaks(entriesOf('2026-11-04', '2026-11-05'), startDate, TODAY).current).toBe(2)
  })

  it('dia perdido antes de ontem corta a sequência', () => {
    expect(streaks(entriesOf('2026-11-03', '2026-11-05'), startDate, TODAY).current).toBe(1)
  })

  it('ontem e hoje vazios zeram a sequência atual', () => {
    expect(streaks(entriesOf('2026-11-02', '2026-11-03'), startDate, TODAY).current).toBe(0)
  })

  it('a sequência atravessa a virada de mês e de ano', () => {
    const entries = entriesOf('2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02')
    expect(streaks(entries, startDate, '2027-01-02').current).toBe(4)
  })

  it('best guarda a maior sequência já vista, mesmo com current menor', () => {
    const entries = entriesOf('2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-06')
    expect(streaks(entries, startDate, TODAY)).toEqual({ current: 1, best: 4 })
  })

  it('best acompanha current quando a sequência atual é a maior', () => {
    const entries = entriesOf('2026-11-04', '2026-11-05', '2026-11-06')
    expect(streaks(entries, startDate, TODAY)).toEqual({ current: 3, best: 3 })
  })

  it('ignora entrada anterior a start_date', () => {
    const entries = entriesOf('2026-10-18', '2026-10-19', '2026-10-20', '2026-10-21')
    expect(streaks(entries, startDate, TODAY)).toEqual({ current: 0, best: 2 })
  })

  it('sem entrada: zero', () => {
    expect(streaks(entriesOf(), startDate, TODAY)).toEqual({ current: 0, best: 0 })
  })
})
