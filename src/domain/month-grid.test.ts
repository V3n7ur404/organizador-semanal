import { describe, expect, it } from 'vitest'
import { firstDayOf, lastDayOf, monthGrid, monthOf, shiftMonth } from './month-grid'

describe('monthGrid', () => {
  it('novembro de 2026 começa no domingo 1 e termina no sábado 5 de dezembro', () => {
    const weeks = monthGrid('2026-11')
    expect(weeks).toHaveLength(5)
    expect(weeks[0][0]).toBe('2026-11-01')
    expect(weeks[4][6]).toBe('2026-12-05')
    expect(weeks.every((week) => week.length === 7)).toBe(true)
  })

  it('fevereiro de 2027 tem semanas completas, sem repetir dia, e cobre os 28 dias', () => {
    const days = monthGrid('2027-02').flat()
    expect(days[0]).toBe('2027-01-31')
    expect(days.length % 7).toBe(0)
    expect(new Set(days).size).toBe(days.length)
    expect(days.filter((day) => day.startsWith('2027-02'))).toHaveLength(28)
  })

  it('mês que termina no sábado não ganha semana extra', () => {
    const weeks = monthGrid('2026-10')
    expect(weeks[0][0]).toBe('2026-09-27')
    expect(weeks.at(-1)?.[6]).toBe('2026-10-31')
  })
})

describe('helpers de mês', () => {
  it('shiftMonth atravessa o ano nos dois sentidos', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-11', 0)).toBe('2026-11')
  })

  it('primeiro e último dia, inclusive em fevereiro bissexto', () => {
    expect(firstDayOf('2026-11')).toBe('2026-11-01')
    expect(lastDayOf('2026-11')).toBe('2026-11-30')
    expect(lastDayOf('2028-02')).toBe('2028-02-29')
    expect(monthOf('2026-11-06')).toBe('2026-11')
  })
})
