/** Flat geometry on the table, in inches. Polygons are convex point lists unless noted. */
import { cos, hypot, sin } from './exact.js'
export const TAU = Math.PI * 2
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value))
export const dist = (ax, ay, bx, by) => hypot(ax - bx, ay - by)
export const smooth = t => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c) }

/** Corners of a rotated box given by centre, width (along its own x), depth and rotation in degrees. */
export function boxPoly({ x, y, w, d, rot = 0 }) {
  const a = rot * Math.PI / 180, c = cos(a), s = sin(a)
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c])
}
export function ringPoly(x, y, r, sides = 12, ry = r, rot = 0) {
  const a = rot * Math.PI / 180, c = cos(a), s = sin(a)
  return Array.from({ length: sides }, (_, i) => {
    const t = i / sides * TAU, u = cos(t) * r, v = sin(t) * ry
    return [x + u * c - v * s, y + u * s + v * c]
  })
}
export function bounds(poly) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}
/** Works for any simple polygon. */
export function inPoly(poly, x, y) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [ax, ay] = poly[i], [bx, by] = poly[j]
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside
  }
  return inside
}
export function pointSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy
  const t = len ? clamp(((px - ax) * dx + (py - ay) * dy) / len, 0, 1) : 0
  return hypot(px - ax - t * dx, py - ay - t * dy)
}
export function pointPoly(poly, x, y) {
  if (inPoly(poly, x, y)) return 0
  let best = Infinity
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) best = Math.min(best, pointSegment(x, y, poly[j][0], poly[j][1], poly[i][0], poly[i][1]))
  return best
}
function crosses(ax, ay, bx, by, cx, cy, dx, dy) {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx)
  if (Math.abs(d) < 1e-9) return -1
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1
}
/** Shortest distance from a segment to a polygon; 0 when they touch. */
export function segmentPoly(poly, ax, ay, bx, by) {
  if (inPoly(poly, ax, ay) || inPoly(poly, bx, by)) return 0
  let best = Infinity
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [cx, cy] = poly[j], [dx, dy] = poly[i]
    if (crosses(ax, ay, bx, by, cx, cy, dx, dy) >= 0) return 0
    best = Math.min(best, pointSegment(cx, cy, ax, ay, bx, by), pointSegment(ax, ay, cx, cy, dx, dy), pointSegment(bx, by, cx, cy, dx, dy))
  }
  return best
}
/** Where a segment runs inside a simple polygon, as sorted [from, to] fractions of its length. */
export function insideSpans(poly, ax, ay, bx, by) {
  const cuts = [0, 1]
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const t = crosses(ax, ay, bx, by, poly[j][0], poly[j][1], poly[i][0], poly[i][1])
    if (t >= 0) cuts.push(t)
  }
  cuts.sort((a, b) => a - b)
  const spans = []
  for (let i = 1; i < cuts.length; i += 1) {
    const from = cuts[i - 1], to = cuts[i]
    if (to - from < 1e-6) continue
    const mid = (from + to) / 2
    if (!inPoly(poly, ax + (bx - ax) * mid, ay + (by - ay) * mid)) continue
    const last = spans[spans.length - 1]
    if (last && from - last[1] < 1e-6) last[1] = to
    else spans.push([from, to])
  }
  return spans
}
export function pathLength(path) {
  let total = 0
  for (let i = 1; i < path.length; i += 1) total += dist(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1])
  return total
}
/** The first part of a path, up to `length` inches. */
export function trimPath(path, length) {
  const out = [path[0]]
  let left = length
  for (let i = 1; i < path.length; i += 1) {
    const step = dist(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1])
    if (step <= left) { out.push(path[i]); left -= step; continue }
    if (left > 1e-4) { const t = left / step; out.push([path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t]) }
    break
  }
  return out
}
export const centroid = points => {
  const sum = points.reduce((total, p) => [total[0] + p.x, total[1] + p.y], [0, 0])
  return { x: sum[0] / points.length, y: sum[1] / points.length }
}
