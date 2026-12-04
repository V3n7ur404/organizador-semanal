import { describe, expect, it } from 'vitest'
import { layoutBlocks, MAX_BLOCK_COLUMNS, type BlockInput } from './block-layout'

const block = (id: string, start: string, end: string): BlockInput => ({ id, start, end })

function byId(blocks: BlockInput[], maxColumns = 3) {
  return new Map(layoutBlocks(blocks, maxColumns).map((placed) => [placed.id, placed]))
}

describe('layoutBlocks', () => {
  it('returns an empty list when there are no blocks', () => {
    expect(layoutBlocks([], 3)).toEqual([])
  })

  it('gives each block one column when nothing overlaps', () => {
    const placed = byId([block('a', '08:00', '09:00'), block('b', '10:00', '11:00')])

    expect(placed.get('a')).toMatchObject({ column: 0, columns: 1, hiddenCount: 0 })
    expect(placed.get('b')).toMatchObject({ column: 0, columns: 1, hiddenCount: 0 })
  })

  it('puts overlapping blocks side by side', () => {
    const placed = byId([block('a', '09:00', '10:00'), block('b', '09:30', '10:30')])

    expect(placed.get('a')).toMatchObject({ column: 0, columns: 2 })
    expect(placed.get('b')).toMatchObject({ column: 1, columns: 2 })
  })

  it('does not treat a block that ends when another starts as an overlap', () => {
    const placed = byId([block('a', '09:00', '10:00'), block('b', '10:00', '11:00')])

    expect(placed.get('a')).toMatchObject({ column: 0, columns: 1 })
    expect(placed.get('b')).toMatchObject({ column: 0, columns: 1 })
  })

  it('shares the column count across a chain of overlaps and reuses free columns', () => {
    const placed = byId([
      block('a', '09:00', '10:00'),
      block('b', '09:30', '10:30'),
      block('c', '10:00', '11:00'),
    ])

    expect(placed.get('a')).toMatchObject({ column: 0, columns: 2 })
    expect(placed.get('b')).toMatchObject({ column: 1, columns: 2 })
    expect(placed.get('c')).toMatchObject({ column: 0, columns: 2 })
  })

  it('keeps separate clusters independent', () => {
    const placed = byId([
      block('a', '09:00', '10:00'),
      block('b', '09:00', '10:00'),
      block('c', '14:00', '15:00'),
    ])

    expect(placed.get('a')?.columns).toBe(2)
    expect(placed.get('b')?.columns).toBe(2)
    expect(placed.get('c')).toMatchObject({ column: 0, columns: 1 })
  })

  it('hides blocks beyond maxColumns and counts them on the last visible block', () => {
    const blocks = ['a', 'b', 'c', 'd', 'e'].map((id) => block(id, '09:00', '10:00'))
    const placed = layoutBlocks(blocks, 3)

    expect(placed).toHaveLength(3)
    expect(placed.map((item) => item.columns)).toEqual([3, 3, 3])
    expect(placed.map((item) => item.column)).toEqual([0, 1, 2])
    expect(placed.map((item) => item.hiddenCount)).toEqual([0, 0, 2])
  })

  it('counts a hidden block on the visible block it overlaps', () => {
    const placed = layoutBlocks(
      [
        block('a', '09:00', '12:00'),
        block('b', '09:00', '10:00'),
        block('c', '10:00', '11:00'),
        block('d', '10:30', '11:30'),
      ],
      2,
    )

    expect(placed.map((item) => item.id)).toEqual(['a', 'b', 'c'])
    expect(placed.map((item) => item.hiddenCount)).toEqual([0, 0, 1])
  })

  it('limits the 3 day grid to 2 columns', () => {
    expect(MAX_BLOCK_COLUMNS).toBe(2)

    const blocks = ['a', 'b', 'c', 'd', 'e'].map((id) => block(id, '09:00', '10:00'))
    const placed = layoutBlocks(blocks, MAX_BLOCK_COLUMNS)

    expect(placed.map((item) => item.id)).toEqual(['a', 'b'])
    expect(placed.map((item) => item.columns)).toEqual([2, 2])
    expect(placed.map((item) => item.hiddenCount)).toEqual([0, 3])
  })

  it('gives a later block the full width after a long hidden block outlasts the count holder', () => {
    const placed = layoutBlocks(
      [
        block('a', '09:00', '10:00'),
        block('b', '09:00', '10:00'),
        block('c', '09:30', '18:00'),
        block('d', '15:00', '16:00'),
      ],
      2,
    )

    expect(placed.map((item) => item.id)).toEqual(['a', 'b', 'd'])
    expect(placed[0]).toMatchObject({ column: 0, columns: 2, hiddenCount: 0 })
    expect(placed[1]).toMatchObject({ column: 1, columns: 2, hiddenCount: 1 })
    expect(placed[2]).toMatchObject({ column: 0, columns: 1, hiddenCount: 0 })
  })

  it('keeps the real duration of a 5 minute block', () => {
    const [placed] = layoutBlocks([block('a', '09:00', '09:05')], 3)

    expect(placed.startMin).toBe(540)
    expect(placed.endMin - placed.startMin).toBe(5)
  })

  it('accepts times with seconds, as the database returns them', () => {
    const [placed] = layoutBlocks([block('a', '09:30:00', '10:15:00')], 3)

    expect(placed).toMatchObject({ startMin: 570, endMin: 615 })
  })

  it('does not depend on the input order', () => {
    const blocks = [
      block('a', '09:00', '10:00'),
      block('b', '09:30', '10:30'),
      block('c', '10:00', '11:00'),
      block('d', '09:00', '10:00'),
      block('e', '13:00', '14:00'),
    ]
    const expected = layoutBlocks(blocks, 3)

    expect(layoutBlocks([...blocks].reverse(), 3)).toEqual(expected)
    expect(layoutBlocks([blocks[3], blocks[0], blocks[4], blocks[2], blocks[1]], 3)).toEqual(expected)
  })

  it('does not change the blocks it receives', () => {
    const blocks = [block('b', '10:00', '11:00'), block('a', '09:00', '10:00')]
    const copy = structuredClone(blocks)

    layoutBlocks(blocks, 3)

    expect(blocks).toEqual(copy)
  })

  it('rejects invalid times and column limits', () => {
    expect(() => layoutBlocks([block('a', '9h', '10:00')], 3)).toThrow(RangeError)
    expect(() => layoutBlocks([block('a', '09:00', '25:00')], 3)).toThrow(RangeError)
    expect(() => layoutBlocks([block('a', '09:00', '10:00')], 0)).toThrow(RangeError)
  })
})
