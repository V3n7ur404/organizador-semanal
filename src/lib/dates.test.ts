import { afterEach, describe, expect, it, vi } from 'vitest'
import { addDays, daysBetween, formatDayLong, formatDayMonth, formatDayShort, isISODate, todayISO } from './dates'

afterEach(() => {
  vi.useRealTimers()
})

describe('todayISO', () => {
  it('usa o relógio do aparelho, no fuso local', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 6, 23, 59))
    expect(todayISO()).toBe('2026-11-06')
  })
})

describe('addDays', () => {
  it('atravessa mês, ano e fevereiro bissexto', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })
})

describe('isISODate', () => {
  it('recusa datas que não existem', () => {
    expect(isISODate('2026-11-10')).toBe(true)
    expect(isISODate('2026-02-30')).toBe(false)
    expect(isISODate('2026-2-3')).toBe(false)
    expect(isISODate('amanhã')).toBe(false)
  })
})

describe('formatDayLong e formatDayShort', () => {
  it('dá o dia da semana curto e a data com espaço não separável', () => {
    expect(formatDayLong('2026-11-06')).toBe('Sexta')
    expect(formatDayLong('2026-11-08')).toBe('Domingo')
    expect(formatDayShort('2026-11-03')).toBe('3 nov')
    expect(formatDayShort('2026-12-25')).toBe('25 dez')
  })
})

describe('formatDayMonth', () => {
  it('escreve o dia e o mês por extenso, como no título da nota', () => {
    expect(formatDayMonth('2026-11-06')).toBe('6 de novembro')
    expect(formatDayMonth('2026-03-01')).toBe('1 de março')
  })
})

describe('daysBetween', () => {
  it('conta os dias do primeiro ao segundo, com sinal', () => {
    expect(daysBetween('2026-11-06', '2026-11-18')).toBe(12)
    expect(daysBetween('2026-11-06', '2026-11-03')).toBe(-3)
    expect(daysBetween('2026-11-06', '2026-11-06')).toBe(0)
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
  })
})
