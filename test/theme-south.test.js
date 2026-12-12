import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SHELL_OPENINGS, SOUTH_GLASS, SHELL_FACE, shellOpenings } from '../src/theme.js'

const BATHROOM = [0, 5.0, -Infinity, Infinity]
const DOOR_LEAF = [7.21, 8.15, 0.03, 2.32]

function overlapArea(a, b) {
  const w = Math.min(a[1], b[1]) - Math.max(a[0], b[0])
  const h = Math.min(a[3], b[3]) - Math.max(a[2], b[2])
  return w > 0 && h > 0 ? w * h : 0
}

test('SHELL_OPENINGS.south is the two structural openings', () => {
  assert.deepEqual(SHELL_OPENINGS.south, [
    [7.15, 8.55, 0, 2.75],
    [8.95, 11.25, 0.95, 2.75],
  ])
})

test('south light openings sit on the south face, face inward, and match SOUTH_GLASS', () => {
  const south = shellOpenings().filter((o) => o.inward.z === -1)
  assert.equal(south.length, SOUTH_GLASS.length)
  const rects = south.map((o) => {
    assert.deepEqual([o.inward.x, o.inward.y, o.inward.z], [0, 0, -1])
    for (const c of o.corners) assert.equal(c.z, SHELL_FACE.south)
    const xs = o.corners.map((c) => c.x)
    const ys = o.corners.map((c) => c.y)
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  })
  assert.deepEqual(rects, SOUTH_GLASS)
  assert.equal(SHELL_FACE.south, 9.90)
})

test('south glass has no positive-area overlap with the bathroom wall or the walnut door leaf', () => {
  for (const pane of SOUTH_GLASS) {
    assert.equal(overlapArea(pane, BATHROOM), 0)
    assert.equal(overlapArea(pane, DOOR_LEAF), 0)
  }
})
