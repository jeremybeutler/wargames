/**
 * The battlefield as the rules see it. A board lists:
 *   solids - impassable pieces that block sight up to their height: { x, y, w, d, rot, h } boxes or { x, y, r, h } drums
 *   areas  - area terrain: { poly, cls: 'light'|'medium'|'heavy', h, dangerous? }. Difficult, and gives cover.
 *   hills  - smooth rises (or hollows, with negative h): { x, y, rx, ry, rot, h, edge }
 *   trenches - sunken lines: { path, width, depth }
 * The renderer draws from the same data, so what you see is what the rules use.
 */
import { boxPoly, ringPoly, bounds, inPoly, insideSpans, pointPoly, pointSegment, segmentPoly, smooth, dist } from './geometry.js'
import { cos, hypot, norm5, sin } from './exact.js'

export const COVER = { light: 6, medium: 5, heavy: 4 }
const CELL = 0.5
const cache = new WeakMap()

export function solidPoly(solid) {
  return solid.poly || (solid.r ? ringPoly(solid.x, solid.y, solid.r, 12) : boxPoly(solid))
}

/** Derived lookups for a board. Built once per board object. */
export function terrain(board) {
  let built = cache.get(board)
  if (built) return built
  const solids = (board.solids || []).map((solid, index) => {
    const poly = solidPoly(solid)
    return { ...solid, index, poly, box: bounds(poly) }
  })
  const areas = (board.areas || []).map((area, index) => ({ ...area, index, box: bounds(area.poly) }))
  const cols = Math.round(board.w / CELL) + 1, rows = Math.round(board.h / CELL) + 1
  // Distance from each grid point to the nearest solid, capped, so any base size can reuse one map.
  const clear = new Float32Array(cols * rows).fill(9)
  const rough = new Uint8Array(cols * rows)
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) {
    const x = i * CELL, y = j * CELL
    let best = 9
    for (const s of solids) {
      if (x < s.box.x0 - 3 || x > s.box.x1 + 3 || y < s.box.y0 - 3 || y > s.box.y1 + 3) continue
      best = Math.min(best, pointPoly(s.poly, x, y))
      if (!best) break
    }
    clear[j * cols + i] = best
    for (const a of areas) if (inBox(a.box, x, y) && inPoly(a.poly, x, y)) { rough[j * cols + i] = a.dangerous ? 2 : 1; break }
  }
  built = { board, solids, areas, cols, rows, cell: CELL, clear, rough, ground: (x, y) => groundHeight(board, x, y) }
  cache.set(board, built)
  return built
}
const inBox = (box, x, y, pad = 0) => x >= box.x0 - pad && x <= box.x1 + pad && y >= box.y0 - pad && y <= box.y1 + pad

export function groundHeight(board, x, y) {
  let height = 0
  for (const hill of board.hills || []) {
    const a = -(hill.rot || 0) * Math.PI / 180, dx = x - hill.x, dy = y - hill.y
    const u = (dx * cos(a) - dy * sin(a)) / hill.rx, v = (dx * sin(a) + dy * cos(a)) / hill.ry
    const r = hill.square ? norm5(Math.abs(u), Math.abs(v)) : hypot(u, v)
    const edge = hill.edge ?? 0.45
    if (r >= 1) continue
    const rise = hill.h * smooth((1 - r) / edge)
    height = hill.h < 0 ? height + rise : Math.max(height, rise)
  }
  for (const trench of board.trenches || []) {
    let near = Infinity
    for (let i = 1; i < trench.path.length; i += 1) near = Math.min(near, pointSegment(x, y, ...trench.path[i - 1], ...trench.path[i]))
    const half = trench.width / 2
    if (near < half + 0.5) height -= trench.depth * smooth((half + 0.5 - near) / 0.6)
  }
  return height
}

/** The area terrain a point stands in, strongest cover first, or null. */
export function areaAt(t, x, y) {
  let best = null
  for (const area of t.areas) if (inBox(area.box, x, y) && inPoly(area.poly, x, y) && (!best || COVER[area.cls] < COVER[best.cls])) best = area
  return best
}

/**
 * Can `a` see `b`? Models are { x, y, r, h }. The line runs from a's eyes to b's body (centre and both
 * shoulders). Solids and ground block it only where they stand higher than the line. Area terrain follows its class.
 */
export function canSee(t, a, b, why) {
  const flat = dist(a.x, a.y, b.x, b.y)
  if (flat <= a.r + b.r + 0.05) return true
  const az = t.ground(a.x, a.y) + a.h * 0.9, bz = t.ground(b.x, b.y)
  const nx = -(b.y - a.y) / flat, ny = (b.x - a.x) / flat, side = b.r * 0.7
  const from = areaAt(t, a.x, a.y), to = areaAt(t, b.x, b.y)
  if ((from?.cls === 'heavy' || to?.cls === 'heavy')) { if (why) why.reason = 'Heavy terrain blocks all sight'; return false }
  for (const [offset, level] of [[0, 0.8], [side, 0.6], [-side, 0.6]]) {
    if (lineClear(t, a.x, a.y, az, b.x + nx * offset, b.y + ny * offset, bz + b.h * level, why)) return true
  }
  return false
}
function lineClear(t, ax, ay, az, bx, by, bz, why) {
  const length = dist(ax, ay, bx, by)
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by)
  const misses = box => box.x1 < x0 || box.x0 > x1 || box.y1 < y0 || box.y0 > y1
  for (const s of t.solids) {
    if (s.low || misses(s.box)) continue
    const top = t.ground(s.x, s.y) + s.h
    if (az >= top && bz >= top) continue
    for (const [from, to] of insideSpans(s.poly, ax, ay, bx, by)) {
      if (Math.min(az + (bz - az) * from, az + (bz - az) * to) < top) { if (why) why.reason = `${s.name || 'Terrain'} blocks the line`; return false }
    }
  }
  for (const area of t.areas) {
    if (area.cls === 'light' || misses(area.box)) continue
    let through = 0
    for (const [from, to] of insideSpans(area.poly, ax, ay, bx, by)) {
      const mid = (from + to) / 2, z = az + (bz - az) * mid
      if (z < t.ground(ax + (bx - ax) * mid, ay + (by - ay) * mid) + (area.h ?? 4)) through += (to - from) * length
    }
    if (through > (area.cls === 'heavy' ? 0.01 : 3)) { if (why) why.reason = `${area.name || 'Area terrain'} is too deep to see through`; return false }
  }
  if (t.board.hills?.length) {
    const steps = Math.ceil(length / 1.25)
    for (let i = 1; i < steps; i += 1) {
      const f = i / steps
      if (t.ground(ax + (bx - ax) * f, ay + (by - ay) * f) > az + (bz - az) * f) { if (why) why.reason = 'The ground rises in the way'; return false }
    }
  }
  return true
}

/** Is a base of radius r clear of solids and on the table? */
export function fits(t, x, y, r) {
  if (x < r || y < r || x > t.board.w - r || y > t.board.h - r) return false
  for (const s of t.solids) if (inBox(s.box, x, y, r) && pointPoly(s.poly, x, y) < r - 0.02) return false
  return true
}
/** Can a base of radius r slide along this segment without touching a solid or leaving the table? */
export function segmentClear(t, ax, ay, bx, by, r) {
  if (Math.min(ax, bx) < r - 0.05 || Math.min(ay, by) < r - 0.05 || Math.max(ax, bx) > t.board.w - r + 0.05 || Math.max(ay, by) > t.board.h - r + 0.05) return false
  const x0 = Math.min(ax, bx) - r, x1 = Math.max(ax, bx) + r, y0 = Math.min(ay, by) - r, y1 = Math.max(ay, by) + r
  for (const s of t.solids) {
    if (s.box.x1 < x0 || s.box.x0 > x1 || s.box.y1 < y0 || s.box.y0 > y1) continue
    if (segmentPoly(s.poly, ax, ay, bx, by) < r - 0.03) return false
  }
  return true
}
/** 0 open, 1 difficult, 2 dangerous: the worst ground a path touches. */
export function roughness(t, path) {
  let worst = 0
  for (const area of t.areas) {
    const level = area.dangerous ? 2 : 1
    if (level <= worst) continue
    if (inPoly(area.poly, ...path[0])) { worst = level; continue }
    for (let i = 1; i < path.length; i += 1) if (insideSpans(area.poly, ...path[i - 1], ...path[i]).length) { worst = level; break }
  }
  return worst
}
