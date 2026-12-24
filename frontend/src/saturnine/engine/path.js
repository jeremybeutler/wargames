/** Routes for one base around solids and enemies, and squad placement on top of them. */
import { dist, pathLength, pointSegment, trimPath } from './geometry.js'
import { fits, roughness, segmentClear, terrain } from './terrain.js'
import { cos, sin } from './exact.js'

const SQ2 = Math.SQRT2
const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2]]

/** Circles a moving base must stay out of: { x, y, r } where r already includes the mover's own radius. */
export const blockedBy = (circles, x, y) => circles.some(c => dist(c.x, c.y, x, y) < c.r - 0.02)
const crossesCircle = (circles, ax, ay, bx, by) => circles.some(c =>
  pointSegment(c.x, c.y, ax, ay, bx, by) < c.r - 0.03 && dist(bx, by, c.x, c.y) <= dist(ax, ay, c.x, c.y) + 1e-6)
export const stepClear = (t, a, b, r, circles) => segmentClear(t, a[0], a[1], b[0], b[1], r) && !crossesCircle(circles, a[0], a[1], b[0], b[1])

/** Everywhere one base can get to within `max` inches. `smoothGround` avoids difficult terrain altogether. */
export function reach(board, from, r, max, circles = [], smoothGround = false) {
  const t = terrain(board), { cols, rows, cell, clear, rough } = t
  const best = new Map(), prev = new Map()
  const si = Math.round(from.x / cell), sj = Math.round(from.y / cell), start = sj * cols + si
  const heap = [[0, start]]
  best.set(start, 0)
  const push = item => {
    heap.push(item)
    let i = heap.length - 1
    while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p }
  }
  const pop = () => {
    const top = heap[0], last = heap.pop()
    if (heap.length) {
      heap[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1, m = l + 1
        let s = i
        if (l < heap.length && heap[l][0] < heap[s][0]) s = l
        if (m < heap.length && heap[m][0] < heap[s][0]) s = m
        if (s === i) break
        ;[heap[s], heap[i]] = [heap[i], heap[s]]; i = s
      }
    }
    return top
  }
  // The grid overstates diagonal routes a little, so search slightly further than allowed.
  const limit = max * 1.09 + cell
  while (heap.length) {
    const [cost, at] = pop()
    if (cost > best.get(at)) continue
    const i = at % cols, j = (at / cols) | 0
    for (const [di, dj, weight] of STEPS) {
      const ni = i + di, nj = j + dj
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue
      const to = nj * cols + ni, total = cost + weight * cell
      if (total > limit || total >= (best.get(to) ?? Infinity) || clear[to] < r - 0.04 || (smoothGround && rough[to])) continue
      const x = ni * cell, y = nj * cell
      if (x < r - 0.05 || y < r - 0.05 || x > board.w - r + 0.05 || y > board.h - r + 0.05) continue
      if (circles.length && blockedBy(circles, x, y)) continue
      best.set(to, total); prev.set(to, at)
      push([total, to])
    }
  }
  return { t, board, from, r, max, circles, best, prev, smoothGround }
}

/** A tight route to (x, y) from a reach map, or null. The end point itself must be free. */
export function routeTo(map, x, y) {
  const { t, from, r, circles, best, prev, smoothGround } = map
  const a = [from.x, from.y], b = [x, y]
  const ok = (p, q) => stepClear(t, p, q, r, circles) && !(smoothGround && roughness(t, [p, q]))
  if (ok(a, b)) return [a, b]
  // Nearest known grid point that can see the destination.
  const ci = Math.round(x / t.cell), cj = Math.round(y / t.cell)
  let goal = -1, goalCost = Infinity
  for (let dj = -2; dj <= 2; dj += 1) for (let di = -2; di <= 2; di += 1) {
    const at = (cj + dj) * t.cols + ci + di, cost = best.get(at)
    if (cost === undefined) continue
    const p = [(ci + di) * t.cell, (cj + dj) * t.cell], total = cost + dist(...p, x, y)
    if (total < goalCost && ok(p, b)) { goal = at; goalCost = total }
  }
  if (goal < 0) return null
  const points = [b]
  for (let at = goal; at !== undefined; at = prev.get(at)) points.push([(at % t.cols) * t.cell, ((at / t.cols) | 0) * t.cell])
  points[points.length - 1] = a
  points.reverse()
  // Pull the string tight.
  const out = [points[0]]
  let i = 0
  while (i < points.length - 1) {
    let j = Math.min(points.length - 1, i + 40)
    while (j > i + 1 && !ok(points[i], points[j])) j -= 1
    out.push(points[j]); i = j
  }
  return out
}

/** Nearest spot to (x, y) where a base fits clear of solids and circles, searched in rings. */
export function nearestFree(t, x, y, r, circles, reachOut = 4) {
  const free = (px, py) => fits(t, px, py, r) && !blockedBy(circles, px, py)
  if (free(x, y)) return [x, y]
  for (let ring = 0.35; ring <= reachOut; ring += 0.35) {
    const count = Math.max(8, Math.round(ring * 9))
    for (let i = 0; i < count; i += 1) {
      const a = i / count * Math.PI * 2, px = x + cos(a) * ring, py = y + sin(a) * ring
      if (free(px, py)) return [px, py]
    }
  }
  return null
}
export { pathLength, trimPath }
