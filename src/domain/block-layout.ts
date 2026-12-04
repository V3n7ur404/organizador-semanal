export type BlockInput = { id: string; start: string; end: string }

export type PlacedBlock = {
  id: string
  startMin: number
  endMin: number
  column: number
  columns: number
  hiddenCount: number
}

/**
 * Column limit of the 3 day weekly grid. A day column is 115.33 px wide at 390 px
 * : 2 simultaneous blocks get 56.17 px, within the 44 px
 * touch target, while 3 would get about 37 px.
 */
export const MAX_BLOCK_COLUMNS = 2

const TIME_PATTERN = /^(\d{2}):(\d{2})(?::\d{2})?$/

function toMinutes(value: string): number {
  const match = TIME_PATTERN.exec(value)
  const hours = match ? Number(match[1]) : NaN
  const minutes = match ? Number(match[2]) : NaN
  if (!match || hours > 23 || minutes > 59) throw new RangeError(`Horário inválido: ${value}`)
  return hours * 60 + minutes
}

function compareBlocks(a: PlacedBlock, b: PlacedBlock): number {
  if (a.startMin !== b.startMin) return a.startMin - b.startMin
  if (a.endMin !== b.endMin) return b.endMin - a.endMin
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/**
 * Lays out the blocks of one day side by side.
 *
 * Blocks that overlap in time form a cluster and share its column count.
 * Beyond `maxColumns` a block is left out of the result and counted in the
 * `hiddenCount` of the visible block it overlaps in the last column. A hidden
 * block takes no space: it does not stretch the cluster, and the column count
 * comes only from the visible blocks. It is marked only where it starts, so a
 * long hidden block does not shrink a visible block that begins after the one
 * carrying its count ends. The height is the real
 * duration: the minimum height belongs to the component. Output is sorted by
 * start, then longest first, then id, so it does not depend on the input order.
 */
export function layoutBlocks(blocks: BlockInput[], maxColumns: number): PlacedBlock[] {
  if (!Number.isInteger(maxColumns) || maxColumns < 1) {
    throw new RangeError(`Limite de colunas inválido: ${maxColumns}`)
  }

  const sorted = blocks
    .map((block) => {
      const startMin = toMinutes(block.start)
      const endMin = Math.max(toMinutes(block.end), startMin)
      return { id: block.id, startMin, endMin, column: 0, columns: 1, hiddenCount: 0 }
    })
    .sort(compareBlocks)

  const result: PlacedBlock[] = []
  let cluster: PlacedBlock[] = []
  let clusterEnd = -1

  function closeCluster() {
    const columns = Math.min(Math.max(...cluster.map((block) => block.column + 1), 1), maxColumns)
    for (const block of cluster) block.columns = columns
    cluster = []
  }

  // Last block placed in each column of the current cluster, tracked for the free test.
  let lastInColumn: PlacedBlock[] = []

  for (const block of sorted) {
    // A block with no duration still occupies one minute, so it can overlap others.
    const effectiveEnd = Math.max(block.endMin, block.startMin + 1)
    if (cluster.length > 0 && block.startMin >= clusterEnd) {
      closeCluster()
      lastInColumn = []
    }

    let column = lastInColumn.findIndex(
      (last) => Math.max(last.endMin, last.startMin + 1) <= block.startMin,
    )
    if (column === -1) column = lastInColumn.length

    if (column >= maxColumns) {
      lastInColumn[maxColumns - 1].hiddenCount += 1
      continue
    }

    clusterEnd = cluster.length === 0 ? effectiveEnd : Math.max(clusterEnd, effectiveEnd)
    block.column = column
    lastInColumn[column] = block
    cluster.push(block)
    result.push(block)
  }
  if (cluster.length > 0) closeCluster()

  return result
}
