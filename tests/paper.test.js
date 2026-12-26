import test from 'node:test'
import assert from 'node:assert/strict'
import { paperLayout } from '../src/paper.js'

test('A4 chooses landscape for a wide sample and keeps the colour guide separate', () => {
  const p = Object.freeze({ cols: 36, rows: 20, pitch: 6 })
  const { width, height, pages, totalPages } = paperLayout(p)
  assert.deepEqual([width,height,pages.length,totalPages], [297,210,1,2])
  assert.deepEqual(pages[0], {
    id:'A1', row:0, col:0, x0:0, x1:36, y0:0, y1:20, left:40.5, top:45
  })
})

test('a single page can use space otherwise reserved for join marks', () => {
  assert.equal(paperLayout({ cols:47, rows:47, pitch:4 }).pages.length, 1)
  assert.equal(paperLayout({ cols:48, rows:48, pitch:4 }).pages.length, 2)
})

test('maximum pattern uses six ordered sheets, then the summary', () => {
  const layout = paperLayout({ cols:48, rows:48, pitch:8 })
  assert.deepEqual(layout.pages.map(t => t.id), ['A1','A2','A3','B1','B2','B3'])
  assert.equal(layout.totalPages, 7)
  assert.equal(layout.pad, 1)
})

test('every supported grid and pitch fits, overlaps and registers without gaps', () => {
  for (let cols = 4; cols <= 48; cols++) {
    for (let rows = 4; rows <= 48; rows++) {
      for (let pitch = 2; pitch <= 8; pitch += .5) {
        const { width, height, pages, pad, across, down } = paperLayout({ cols, rows, pitch })
        assert.ok(pad * pitch >= 4)
        assert.equal(pages.length, across * down)
        for (const [i,t] of pages.entries()) {
          assert.ok(t.x0 >= 0 && t.x0 < t.x1 && t.x1 <= cols)
          assert.ok(t.y0 >= 0 && t.y0 < t.y1 && t.y1 <= rows)
          assert.equal(t.left * 2 + (t.x1 - t.x0) * pitch, width)
          assert.equal(t.top * 2 + (t.y1 - t.y0) * pitch, height)
          assert.ok(t.left >= (down > 1 ? 15 : 11))
          assert.ok(t.top >= (across > 1 ? 33 : 30))
          if (t.col === 0) assert.equal(t.x0, 0)
          if (t.row === 0) assert.equal(t.y0, 0)
          if (t.col === across - 1) assert.equal(t.x1, cols)
          if (t.row === down - 1) assert.equal(t.y1, rows)
          if (t.col > 0) {
            const left = pages[i - 1]
            assert.equal(left.x1 - pad, t.x0 + pad)
            assert.equal(left.y0, t.y0)
            assert.equal(left.y1, t.y1)
          }
          if (t.row > 0) {
            const above = pages[i - across]
            assert.equal(above.y1 - pad, t.y0 + pad)
            assert.equal(above.x0, t.x0)
            assert.equal(above.x1, t.x1)
          }
        }
      }
    }
  }
})

test('reject invalid inputs before allocating pages', () => {
  for (const invalid of [{cols:3},{rows:49},{rows:5.5},{pitch:2.25},{pitch:'4'},{pitch:Infinity}]) {
    assert.throws(() => paperLayout({ cols:8, rows:8, pitch:4, ...invalid }), RangeError)
  }
})
