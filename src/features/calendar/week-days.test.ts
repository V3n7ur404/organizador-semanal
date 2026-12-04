import { describe, expect, it } from 'vitest'
import { formatWindowTitle, nowSlots, shortWeekday, slotRange, slotTime, stripDays, taskEndTime, windowDays } from './week-days'

describe('week-days', () => {
  it('a janela mostra o dia anterior, o dia e o seguinte', () => {
    expect(windowDays('2026-11-06')).toEqual(['2026-11-05', '2026-11-06', '2026-11-07'])
  })

  it('a tira vai de domingo a sábado e contém o dia do meio', () => {
    const strip = stripDays('2026-11-06')
    expect(strip[0]).toBe('2026-11-01')
    expect(strip[6]).toBe('2026-11-07')
    expect(stripDays('2026-11-01')[0]).toBe('2026-11-01')
    expect(stripDays('2026-11-07')[0]).toBe('2026-11-01')
    expect(stripDays('2026-11-09')[0]).toBe('2026-11-08')
    expect(stripDays('2026-11-09')[6]).toBe('2026-11-14')
  })

  it('o título da janela junta o mês quando é o mesmo e repete quando muda', () => {
    expect(formatWindowTitle(windowDays('2026-11-06'))).toBe('5 a 7 de novembro')
    expect(formatWindowTitle(windowDays('2026-10-31'))).toBe('30 de outubro a 1 de novembro')
  })

  it('nome curto do dia', () => {
    expect(shortWeekday('2026-11-06')).toBe('sex')
    expect(shortWeekday('2026-11-07')).toBe('sáb')
  })

  it('converte horário em linha de meia hora, com mínimo de uma e limites da grade', () => {
    expect(slotRange('10:30', '11:30')).toEqual({ startSlot: 5, endSlot: 7 })
    expect(slotRange('09:00', '09:05')).toEqual({ startSlot: 2, endSlot: 3 })
    expect(slotRange('09:10', '09:40')).toEqual({ startSlot: 2, endSlot: 4 })
    expect(slotRange('06:00', '07:00')).toEqual({ startSlot: 0, endSlot: 1 })
    expect(slotRange('22:45', '23:59')).toEqual({ startSlot: 29, endSlot: 30 })
  })

  it('rótulo de linha e fim padrão', () => {
    expect(slotTime(0)).toBe('08:00')
    expect(slotTime(29)).toBe('22:30')
    expect(slotTime(30)).toBe('23:00')
    expect(taskEndTime('10:30:00', null)).toBe('11:30')
    expect(taskEndTime('23:30:00', null)).toBe('23:59')
    expect(taskEndTime('10:30:00', '11:00:00')).toBe('11:00')
  })

  it('posição da linha de agora em meias horas desde as 08:00', () => {
    expect(nowSlots(new Date(2026, 10, 6, 9, 40))).toBeCloseTo(3.333, 2)
  })
})
