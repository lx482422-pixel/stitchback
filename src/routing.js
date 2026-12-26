// Coordinates count grid intervals. All lengths exposed by plan() are millimetres.
import { vectors as STEPS, keyOf } from './patterns.js'
const EPS = 1e-9

export function endpoint({ x, y, d }) {
  const [dx, dy] = STEPS[d]
  return { x: x + dx, y: y + dy }
}

function lane({ x, y, d }) {
  return d === 0 ? y : d === 1 ? x : d === 2 ? y - x : y + x
}

function compare(a, b) {
  return a.d - b.d || a.c - b.c || lane(a) - lane(b) ||
    (a.d === 0 ? a.x - b.x : a.y - b.y)
}

// A new connector goes exactly one lane across. It cannot contain another
// lattice point, so undirected primitive segments suffice to detect overlaps.
function occupiedBack({ cols, rows }) {
  const stride = cols + 1
  const size = stride * (rows + 1)
  const used = new Set()
  function key(x, y, u, v) {
    const a = y * stride + x
    const b = v * stride + u
    return a < b ? a * size + b : b * size + a
  }
  function cover(x, y, edge) {
    const [dx, dy] = STEPS[edge.d]
    const steps = edge.d === 0 ? edge.x - x : edge.y - y
    for (let i = 0; i < steps; i++) {
      used.add(key(x, y, x + dx, y + dy))
      x += dx
      y += dy
    }
  }
  return { used, key, cover }
}

function separate({ edges, pitch, limit, tail, maxLength }, occupied) {
  const lines = []
  let line, run
  for (const edge of [...edges].sort(compare)) {
    const { x, y, c, d } = edge
    const id = lane(edge)
    if (!line || line.id !== id || line.c !== c || line.d !== d) {
      line = { c, d, id, parts: [] }
      lines.push(line)
      run = null
    }
    const front = d < 2 ? pitch : pitch * Math.SQRT2
    const prev = run?.stitches.at(-1)
    const gap = prev ? Math.hypot(x - prev.x2, y - prev.y2) * pitch : 0
    if (!gap || gap > limit + EPS || run.totalMm + gap + front > maxLength + EPS) {
      run = { c, d, stitches: [], frontMm: 0, backMm: 0, longest: 0, totalMm: 0 }
      // An isolated part (dir = 0) may still be flipped as a whole.
      line.parts.push({ run, dir: 0 })
    } else {
      run.backMm += gap
      run.longest = Math.max(run.longest, gap)
      occupied?.cover(prev.x2, prev.y2, edge)
    }
    const end = endpoint(edge)
    run.stitches.push({ x, y, x2: end.x, y2: end.y })
    run.frontMm += front
    run.totalMm = run.frontMm + run.backMm + 2 * tail
  }
  return lines
}

function connector(a, b, low, p, occupied) {
  // Meet at the same side of each part so the next pass runs the other way.
  const flip = !a.dir && low
  const s = flip ? a.run.stitches[0] : a.run.stitches.at(-1)
  const t = low ? b.run.stitches[0] : b.run.stitches.at(-1)
  const x = flip ? s.x : s.x2
  const y = flip ? s.y : s.y2
  const u = low ? t.x : t.x2
  const v = low ? t.y : t.y2
  const mm = Math.sqrt((x - u) ** 2 + (y - v) ** 2) * p.pitch
  if (!mm || mm > p.limit + EPS ||
      a.run.totalMm + b.run.totalMm + mm - 2 * p.tail > p.maxLength + EPS) return null
  const key = occupied.key(x, y, u, v)
  return occupied.used.has(key) ? null : { key, mm, low }
}

function bestLink(a, b, p, occupied) {
  const high = a.dir >= 0 && connector(a, b, false, p, occupied)
  const low = a.dir <= 0 && connector(a, b, true, p, occupied)
  return !high || (low && low.mm < high.mm) ? low : high
}

// Ordered matching between two adjacent lanes. One extra join outweighs
// the entire possible distance saving, then shorter connectors win.
function match(upper, lower, link, limit) {
  const width = lower.length + 1
  const reward = (Math.min(upper.length, lower.length) + 1) * limit
  const score = new Float64Array((upper.length + 1) * width)
  const trace = new Uint8Array(score.length)
  for (let i = 1; i <= upper.length; i++) {
    for (let j = 1; j <= lower.length; j++) {
      const k = i * width + j
      const left = score[k - 1] > score[k - width]
      score[k] = left ? score[k - 1] : score[k - width]
      trace[k] = left ? 1 : 0
      const bridge = link(upper[i - 1], lower[j - 1])
      if (!bridge) continue
      const candidate = score[k - width - 1] + reward - bridge.mm
      if (candidate > score[k] + EPS) {
        score[k] = candidate
        trace[k] = 2
      }
    }
  }
  const pairs = []
  let i = upper.length, j = lower.length
  while (i && j) {
    const step = trace[i * width + j]
    if (step === 2) pairs.push([--i, --j])
    else if (step === 1) j--
    else i--
  }
  return pairs.reverse()
}

function reverse(run) {
  run.stitches = run.stitches.reverse().map(({ x, y, x2, y2 }) => ({ x: x2, y: y2, x2: x, y2: y }))
}

function joinLines(lines, p, occupied) {
  const runs = []
  const link = (a, b) => bestLink(a, b, p, occupied)
  let prev
  for (const line of lines) {
    if (prev && prev.d === line.d && prev.c === line.c && prev.id + 1 === line.id) {
      for (const [i, j] of match(prev.parts, line.parts, link, p.limit)) {
        const a = prev.parts[i], b = line.parts[j]
        // Touching parts can share endpoints. Recheck after earlier pairs.
        const bridge = link(a, b)
        if (!bridge) continue
        occupied.used.add(bridge.key)
        const run = a.run
        if (!a.dir && bridge.low) reverse(run)
        if (!bridge.low) reverse(b.run)
        run.stitches.push(...b.run.stitches)
        run.frontMm += b.run.frontMm
        run.backMm += b.run.backMm + bridge.mm
        run.longest = Math.max(run.longest, b.run.longest, bridge.mm)
        run.totalMm = run.frontMm + run.backMm + 2 * p.tail
        line.parts[j] = { run, dir: bridge.low ? 1 : -1 }
      }
    }
    for (const part of line.parts) if (!part.dir) runs.push(part.run)
    prev = line
  }
  return runs
}

// Manual cuts refer to the two physical front stitches, independent of how
// many other stitches precede them or which way an adjacent row is sewn.
export function pairKey(a,b,d) {
  const key=s=>s.y>s.y2 || (s.y===s.y2 && s.x>s.x2)?
    keyOf({x:s.x2,y:s.y2,d}):keyOf({x:s.x,y:s.y,d})
  const x=key(a), y=key(b)
  return x<y?x+':'+y:y+':'+x
}

function cutRuns(input,p,cuts) {
  const blocked=new Set(p.cuts)
  const runs=[]
  for (const run of input) {
    const {c,d,stitches:s}=run
    let part
    for (let i=0;i<s.length;i++){
      const prev=s[i-1], current=s[i]
      const id=prev && pairKey(prev,current,d)
      if(!prev||blocked.has(id)){
        if(prev)cuts.push({id,c,x:prev.x2,y:prev.y2,x2:current.x,y2:current.y,at:runs.length})
        part={c,d,stitches:[],frontMm:0,backMm:0,longest:0,totalMm:0}
        runs.push(part)
      } else {
        const mm=Math.hypot(current.x-prev.x2,current.y-prev.y2)*p.pitch
        part.backMm+=mm
        part.longest=Math.max(part.longest,mm)
      }
      part.stitches.push(current)
      part.frontMm+=p.pitch*(d<2?1:Math.SQRT2)
      part.totalMm=part.frontMm+part.backMm+2*p.tail
    }
  }
  return runs
}

export function plan(p) {
  const occupied = p.join ? occupiedBack(p) : null
  const lines = separate(p, occupied)
  const raw = p.join ? joinLines(lines, p, occupied)
    : lines.flatMap(line => line.parts.map(part => part.run))
  const cuts=[]
  const runs = p.cuts?.length ? cutRuns(raw,p,cuts) : raw
  let frontMm = 0, backMm = 0, longest = 0
  for (const run of runs) {
    frontMm += run.frontMm
    backMm += run.backMm
    longest = Math.max(longest, run.longest)
  }
  const totalMm = frontMm + backMm + 2 * p.tail * runs.length
  return { runs, count: p.edges.length, frontMm, backMm, longest, totalMm, cuts }
}

// All colour previews follow the sewing order. An earlier colour must not
// cover a later stitch just because it has a higher thread number.
export function threadLines(p, route, back=false) {
  const lines=[]
  for(const {c,stitches} of route.runs) {
    for (const [i,s] of stitches.entries()) {
      if(!back) lines.push({...s,c})
      else if(i){
        const prev=stitches[i-1]
        lines.push({x:p.cols-prev.x2,y:prev.y2,x2:p.cols-s.x,y2:s.y,c})
      }
    }
  }
  return lines
}
