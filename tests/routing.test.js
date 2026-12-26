import { test } from 'node:test'
import assert from 'node:assert/strict'
import { endpoint, plan } from '../src/routing.js'

const options = { cols: 12, rows: 12, pitch: 5, limit: 10, maxLength: 600, tail: 40 }
const edge = (x, y, d = 0, c = 0) => ({ x, y, d, c })
const calculate = (edges, p) => plan({ ...options, ...p, edges })
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' ≠ ' + b)

test('empty and diagonal drawings retain grid and millimetre semantics', () => {
  const empty = { runs: [], count: 0, frontMm: 0, backMm: 0, longest: 0, totalMm: 0, cuts: [] }
  assert.deepEqual(calculate([]), empty)
  assert.deepEqual(calculate([], { join: true }), empty)
  assert.deepEqual(endpoint(edge(2, 3, 3)), { x: 1, y: 4 })
  const p = calculate([edge(2, 2, 3), edge(4, 0, 3), edge(2, 2, 2), edge(0, 0, 2)])
  assert.deepEqual(p.runs.map(r => r.d), [2, 3])
  close(p.frontMm, 20 * Math.SQRT2)
  close(p.backMm, 10 * Math.SQRT2)
  close(p.longest, 5 * Math.SQRT2)
  close(p.totalMm, 160 + 30 * Math.SQRT2)
})

test('serpentine uses exactly one return between successive face stitches', () => {
  const edges = [0, 1, 2].flatMap(y => [edge(0, y), edge(2, y)])
  const separate = calculate(edges)
  const joined = calculate(edges, { join: true })
  assert.equal(separate.runs.length, 3)
  assert.equal(separate.totalMm, 285)
  assert.equal(joined.runs.length, 1)
  assert.equal(joined.totalMm, 135)
  assert.equal(joined.longest, 5)
  assert.deepEqual(joined.runs[0].stitches.map(s => [s.x, s.y, s.x2, s.y2]), [
    [0, 0, 1, 0], [2, 0, 3, 0], [3, 1, 2, 1], [1, 1, 0, 1], [0, 2, 1, 2], [2, 2, 3, 2]
  ])
  assert.ok(calculate(edges, { join: true, tail: 0 }).totalMm > calculate(edges, { tail: 0 }).totalMm)
})

test('split at a zero gap or above the float limit, allow equality', () => {
  const p = calculate([edge(0, 0), edge(1, 0), edge(4, 0), edge(8, 0)])
  assert.deepEqual(p.runs.map(r => r.stitches.length), [1, 2, 1])
  assert.equal(p.backMm, 10)
  const q = calculate([edge(0, 0), edge(2, 0), edge(0, 1)], { join: true, limit: 3 })
  assert.equal(q.runs.length, 3)
})

test('thread budget includes both tails and diagonal or cross-lane return', () => {
  const settings = { pitch: 4, tail: 100, maxLength: 300, cols: 28 }
  const row = (y, n) => Array.from({ length: n }, (_, i) => edge(i * 2, y))
  const straight = calculate(row(0, 14), settings)
  assert.deepEqual(straight.runs.map(r => r.totalMm), [300, 204])
  const p = calculate([...row(0, 7), ...row(1, 6), edge(10, 2)], { ...settings, join: true })
  assert.deepEqual(p.runs.map(r => r.totalMm), [300, 204])
  assert.equal(p.runs[0].stitches[0].x, 13)
  const diagonal = calculate(row(0, 10).map(s => edge(s.x, s.x, 2)), { ...settings, rows: 28 })
  assert.deepEqual(diagonal.runs.map(r => r.stitches.length), [9, 1])
})

test('different colours, directions and skipped lanes are never joined', () => {
  const p = calculate([edge(0, 0), edge(0, 1, 0, 1), edge(0, 2), edge(0, 3, 1)],
    { join: true, limit: 60 })
  assert.equal(p.runs.length, 4)
  assert.equal(p.longest, 0)
})

test('a return in another direction can rule out one side or both', () => {
  const e = [edge(0, 1), edge(0, 2), edge(1, 0, 1), edge(1, 2, 1)]
  const p = calculate(e, { join: true })
  assert.equal(p.runs[0].stitches.length, 2)
  assert.equal(p.runs[0].stitches[0].x2, 0)
  const q = calculate([...e, edge(0, 0, 1), edge(0, 2, 1)], { join: true })
  assert.equal(q.runs.filter(r => r.d === 0).length, 2)
})

test('two ordered matches beat one closer match on a crowded pair of rows', () => {
  const e = [edge(0, 0), edge(1, 0), edge(1, 1), edge(2, 1)]
  const p = calculate(e, { join: true, limit: 8 })
  assert.deepEqual(p.runs.map(r => r.stitches.length), [2, 2])
  close(p.backMm, 10 * Math.SQRT2)
})

// Reconstruct the physical route independently from just the returned points.
const vectors = [[1, 0], [0, 1], [1, 1], [-1, 1]]
function verify(p, result) {
  const pending = new Set(p.edges.map(e => [e.c, e.d, e.x, e.y].join()))
  const along = new Set(), bridges = new Set()
  let front = 0, back = 0, longest = 0
  for (const r of result.runs) {
    const [dx, dy] = vectors[r.d]
    const lane = s => r.d === 0 ? s.y : r.d === 1 ? s.x : s.y - dx * s.x
    let f = 0, b = 0, max = 0, last, sign
    assert.ok(r.stitches.length)
    for (const s of r.stitches) {
      const vx = s.x2 - s.x, vy = s.y2 - s.y
      const dir = dx === vx && dy === vy ? 1 : -1
      assert.ok(vx === dir * dx && vy === dir * dy)
      const start = dir === 1 ? [s.x, s.y] : [s.x2, s.y2]
      assert.ok(pending.delete([r.c, r.d, ...start].join()))
      f += Math.hypot(vx, vy) * p.pitch
      if (last) {
        const u = s.x - last.x2, v = s.y - last.y2
        const mm = Math.hypot(u, v) * p.pitch
        assert.ok(mm > 0 && mm <= p.limit + 1e-9)
        b += mm
        max = Math.max(max, mm)
        const cross = lane(s) !== lane(last)
        assert.ok(!cross || (p.join && lane(s) === lane(last) + 1))
        assert.equal(dir, cross ? -sign : sign)
        const parts = cross ? 1 : Math.max(Math.abs(u), Math.abs(v))
        for (let k = 0; k < parts; k++) {
          const point = i => [last.x2 + u * i / parts, last.y2 + v * i / parts].join()
          const segment = [point(k), point(k + 1)].sort().join('|')
          assert.ok(!bridges.has(segment))
          if (cross) {
            assert.ok(!along.has(segment))
            bridges.add(segment)
          } else along.add(segment)
        }
      }
      last = s
      sign = dir
    }
    close(f, r.frontMm)
    close(b, r.backMm)
    close(max, r.longest)
    close(f + b + p.tail * 2, r.totalMm)
    assert.ok(r.totalMm <= p.maxLength + 1e-9)
    front += f
    back += b
    longest = Math.max(longest, max)
  }
  assert.equal(pending.size, 0)
  assert.equal(result.count, p.edges.length)
  close(result.frontMm, front)
  close(result.backMm, back)
  close(result.longest, longest)
  close(result.totalMm, front + back + 2 * p.tail * result.runs.length)
}

test('all edges of the largest grid including both diagonal boundaries', () => {
  const edges = []
  vectors.forEach(([dx, dy], d) => {
    for (let x = 0; x <= 48; x++) for (let y = 0; y <= 48; y++) {
      if (x + dx >= 0 && x + dx <= 48 && y + dy <= 48) edges.push(edge(x, y, d))
    }
  })
  const p = { cols: 48, rows: 48, pitch: 2, maxLength: 1600, tail: 0, limit: 60, edges, join: true }
  assert.equal(edges.length, 9312)
  verify(p, plan(p))
})

test('seeded drawings preserve every stitch, reverse input order and physical limits', () => {
  let seed = 271828
  const random = n => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32 * n) | 0
  for (let i = 0; i < 56; i++) {
    const cols = 4 + random(12), rows = 4 + random(12), edges = []
    const density = random(101), colours = 1 + random(3)
    vectors.forEach(([dx, dy], d) => {
      for (let x = 0; x <= cols; x++) for (let y = 0; y <= rows; y++) {
        if (x + dx >= 0 && x + dx <= cols && y + dy <= rows && random(100) < density)
          edges.push(Object.freeze(edge(x, y, d, random(colours))))
      }
    })
    const p = { edges: Object.freeze(edges), cols, rows, pitch: 2 + random(61) / 10,
      limit: 3 + random(58), tail: random(101), maxLength: 300 + random(1301) }
    const independent = plan(p)
    verify(p, independent)
    const q = { ...p, join: true }
    const joined = plan(q)
    verify(q, joined)
    assert.ok(joined.runs.length <= independent.runs.length)
    assert.deepEqual(joined, plan({ ...q, edges: [...edges].reverse() }))
  }
})
