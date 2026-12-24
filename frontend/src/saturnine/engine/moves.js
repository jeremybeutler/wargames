/**
 * Movement. planner() proposes legal positions for a squad; checkMove() judges any proposal on its own,
 * so the interface, the AI and saved replays all pass through the same rules.
 */
import { alive, body, coherent, emit, fielded, hasStatus, keepOut, profile, stat, anyHeavy, other, isVehicle, sees, unitCoherent } from './core.js'
import { fits, roughness, segmentClear } from './terrain.js'
import { blockedBy, nearestFree, pathLength, reach, routeTo, stepClear, trimPath } from './path.js'
import { centroid, dist } from './geometry.js'
import { atan2, cos, hypot, sin } from './exact.js'

export const allowance = (g, model, rush) => stat(g, model, 'M') + (rush ? stat(g, model, 'I') : 0)

/** '' when the unit may move now, otherwise why not. */
export function cannotMove(g, unit, rush = false) {
  if (unit.status.pinned) return 'Pinned units cannot move.'
  if (unit.status.routed) return 'Routed units fall back at the end of the phase.'
  if (unit.combat) return 'Locked in combat.'
  if (unit.turn.moved) return 'Already moved this turn.'
  if (unit.turn.arrived) return 'Arrived from reserve this turn.'
  if (alive(g, unit).every(m => !profile(m).M)) return 'This emplacement cannot move.'
  if (rush && anyHeavy(g, unit)) return 'Heavy models cannot rush.'
  return ''
}

/** Bases of every other model that a finished move may not overlap. */
function parked(g, unit, r) {
  return fielded(g).filter(u => u.id !== unit.id).flatMap(u => alive(g, u).map(m => ({ x: m.x, y: m.y, r: r + profile(m).base + 0.02 })))
}

const FORMATIONS = { line: 'Line', block: 'Block', loose: 'Loose', keep: 'As they stand' }
export { FORMATIONS }

export function slots(models, formation, angle) {
  const n = models.length
  if (formation === 'keep' && n > 1) { const c = centroid(models); return models.map(m => [m.x - c.x, m.y - c.y]) }
  const r = Math.max(...models.map(m => profile(m).base)), pitch = 2 * r + (formation === 'loose' ? 1.75 : formation === 'line' ? 0.95 : 0.55)
  const wide = formation === 'line' ? Math.min(n, Math.max(5, Math.ceil(n / 2))) : formation === 'loose' ? Math.min(n, 5) : Math.max(2, Math.ceil(Math.sqrt(n * 1.2)))
  const rows = Math.ceil(n / wide), c = cos(angle), s = sin(angle), out = []
  for (let i = 0; i < n; i += 1) {
    const row = Math.floor(i / wide), inRow = Math.min(wide, n - row * wide)
    const across = ((i % wide) - (inRow - 1) / 2) * pitch + (row % 2 && inRow === wide ? pitch * 0.25 : 0), back = -(row - (rows - 1) / 2) * pitch * 0.95
    out.push([back * c - across * s, back * s + across * c])
  }
  return out
}

/** Works out squad moves for one unit. Reach maps are kept, so hovering is cheap. */
export function planner(g, unit, { rush = false, max, ignoreRough = false, free = false } = {}) {
  const models = alive(g, unit), maps = new Map()
  const enemies = new Map()
  const circlesFor = m => { const key = profile(m).base; if (!enemies.has(key)) enemies.set(key, keepOut(g, m, unit.side)); return enemies.get(key) }
  const limit = m => max ?? allowance(g, m, rush)
  const map = (m, smooth) => {
    const key = `${m.id}:${smooth}`
    if (!maps.has(key)) maps.set(key, reach(g.board, m, profile(m).base, smooth || ignoreRough ? limit(m) : Math.max(0, limit(m) - 2), circlesFor(m), smooth))
    return maps.get(key)
  }
  /** Best legal way for one model toward (x, y): { path, len, rough, full }. */
  function route(m, x, y) {
    const r = profile(m).base, circles = circlesFor(m), lim = limit(m), direct = [[m.x, m.y], [x, y]]
    if (dist(m.x, m.y, x, y) < 0.02) return { path: [[m.x, m.y]], len: 0, rough: 0, full: true }
    const level = roughness(g.t, direct), cap = level && !ignoreRough ? lim - 2 : lim
    if (stepClear(g.t, direct[0], direct[1], r, circles) && dist(m.x, m.y, x, y) <= cap) return { path: direct, len: pathLength(direct), rough: level, full: true }
    let best = null
    for (const smooth of ignoreRough ? [false] : [true, false]) {
      const path = routeTo(map(m, smooth), x, y)
      const cut = smooth || ignoreRough ? lim : lim - 2
      if (!path || cut <= 0) continue
      const len = pathLength(path), kept = len <= cut + 1e-3 ? path : trimPath(path, cut - 0.02), end = kept[kept.length - 1]
      const item = { path: kept, len: Math.min(len, cut), rough: roughness(g.t, kept), full: len <= cut + 1e-3, left: dist(...end, x, y) }
      if (!best || (item.full && !best.full) || (item.full === best.full && (item.full ? item.len < best.len : item.left < best.left))) best = item
    }
    if (best) return best
    // Beyond the reach map: go straight as far as the way is open.
    for (let f = 1; f > 0.1; f -= 0.1) {
      const path = trimPath(direct, Math.max(0, cap - 0.02) * f), end = path[path.length - 1]
      if (path.length > 1 && stepClear(g.t, path[0], end, r, circles)) return { path, len: pathLength(path), rough: roughness(g.t, path), full: false, left: dist(...end, x, y) }
    }
    return { path: [[m.x, m.y]], len: 0, rough: 0, full: false, left: dist(m.x, m.y, x, y) }
  }
  function attempt(dest, { formation = 'keep', angle, overrides = {} }) {
    const c = centroid(models), heading = angle ?? atan2(dest.y - c.y, dest.x - c.x)
    const offsets = slots(models, formation, heading), left = [...models], order = offsets.map((o, i) => i).sort((a, b) => hypot(...offsets[b]) - hypot(...offsets[a]))
    const pairs = []
    if (formation === 'keep') models.forEach((m, i) => pairs.push([m, offsets[i]]))
    else for (const i of order) {
      const x = dest.x + offsets[i][0], y = dest.y + offsets[i][1]
      let pick = 0
      left.forEach((m, k) => { if (dist(m.x, m.y, x, y) < dist(left[pick].x, left[pick].y, x, y)) pick = k })
      pairs.push([left.splice(pick, 1)[0], offsets[i]])
    }
    pairs.sort((a, b) => hypot(...a[1]) - hypot(...b[1]))
    const placed = [], out = []
    for (const [m, offset] of pairs) {
      const r = profile(m).base, want = overrides[m.id] || { x: dest.x + offset[0], y: dest.y + offset[1] }
      const busy = [...parked(g, unit, r), ...placed.map(p => ({ x: p.x, y: p.y, r: r + p.r + 0.02 }))], circles = [...circlesFor(m), ...busy]
      let spot = nearestFree(g.t, want.x, want.y, r, circles, 5), done = null
      for (let tries = 0; spot && tries < 7; tries += 1) {
        const way = route(m, ...spot), end = way.path[way.path.length - 1]
        if (fits(g.t, ...end, r) && !blockedBy(circles, ...end)) { done = way; break }
        // Blocked where the inches ran out: look for a gap a little closer in.
        const f = 0.93 - tries * 0.09
        spot = nearestFree(g.t, m.x + (end[0] - m.x) * f, m.y + (end[1] - m.y) * f, r, circles, 2.5)
      }
      if (!done) {
        const stay = !blockedBy(busy, m.x, m.y)
        done = { path: [[m.x, m.y]], len: 0, rough: 0, full: false, stuck: !stay }
      }
      const [x, y] = done.path[done.path.length - 1]
      placed.push({ x, y, r })
      out.push({ id: m.id, x, y, r, ...done })
    }
    return { models: out, coherent: coherent(g, out), stuck: out.some(m => m.stuck) }
  }
  /** A whole-squad proposal toward `dest`, pulled in until the squad holds together. */
  function plan(dest, options = {}) {
    const c = centroid(models)
    let best = null
    for (let f = 1; f >= 0.1; f -= 0.15) {
      const at = f === 1 ? dest : { x: c.x + (dest.x - c.x) * f, y: c.y + (dest.y - c.y) * f }
      const result = attempt(at, options)
      if (!best || (result.coherent && !result.stuck)) best = result
      if (best.coherent && !best.stuck) break
    }
    const moves = best.models.map(m => ({ id: m.id, path: m.path }))
    const judged = free ? { ok: best.coherent && !best.stuck, reason: best.stuck ? 'No room there.' : '' } : checkMove(g, unit, moves, { rush, max, ignoreRough })
    return { ...best, moves, ...judged, cost: Math.max(...best.models.map(m => m.len)), limit: Math.max(...models.map(limit)), rough: Math.max(...best.models.map(m => m.rough)), short: best.models.some(m => !m.full) }
  }
  /** Grid cells any model can finish in, for drawing the movement area. */
  function area() {
    const cells = new Set()
    for (const m of models) for (const smooth of ignoreRough ? [false] : [true, false]) {
      const found = map(m, smooth), cut = smooth || ignoreRough ? limit(m) : limit(m) - 2
      for (const [at, cost] of found.best) if (cost <= cut * 1.03 + 0.1) cells.add(at)
    }
    return cells
  }
  return { plan, route, area, unit, rush, limit: Math.max(...models.map(limit)) }
}

/** The authority on movement: { ok, reason }. Paths start where models stand. */
export function checkMove(g, unit, moves, { rush = false, max, ignoreRough = false } = {}) {
  const models = alive(g, unit), byId = new Map(moves.map(m => [m.id, m.path])), final = []
  for (const m of models) {
    const path = byId.get(m.id) || [[m.x, m.y]], r = profile(m).base, end = path[path.length - 1]
    if (dist(...path[0], m.x, m.y) > 0.05) return { ok: false, reason: 'The path does not start at the model.' }
    if (path.some(p => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return { ok: false, reason: 'Broken path.' }
    const level = roughness(g.t, path), limit = (max ?? allowance(g, m, rush)) - (level && !ignoreRough && path.length > 1 ? 2 : 0)
    if (path.length > 1) {
      if (pathLength(path) > limit + 0.05) return { ok: false, reason: `Too far: ${pathLength(path).toFixed(1)} of ${limit} inches${level ? ' (difficult ground costs 2)' : ''}.`, model: m.id }
      const circles = keepOut(g, m, unit.side)
      for (let i = 1; i < path.length; i += 1) {
        if (!segmentClear(g.t, ...path[i - 1], ...path[i], r)) return { ok: false, reason: 'The way is blocked by terrain.', model: m.id }
        if (!stepClear(g.t, path[i - 1], path[i], r, circles)) return { ok: false, reason: 'Cannot pass within 1 inch of an enemy.', model: m.id }
      }
      if (blockedBy(circles, ...end)) return { ok: false, reason: 'Cannot end within 1 inch of an enemy.', model: m.id }
    }
    if (g.state.objectives.some(o => !o.done && dist(o.x, o.y, ...end) < 0.3 && path.length > 1)) return { ok: false, reason: 'Cannot stand on the objective itself.', model: m.id }
    final.push({ x: end[0], y: end[1], r, id: m.id })
  }
  for (let i = 0; i < final.length; i += 1) {
    const m = final[i]
    for (let j = i + 1; j < final.length; j += 1) if (dist(m.x, m.y, final[j].x, final[j].y) < m.r + final[j].r - 0.02) return { ok: false, reason: 'Two models would overlap.', model: m.id }
    if (byId.get(m.id)?.length > 1 && blockedBy(parked(g, unit, m.r), m.x, m.y)) return { ok: false, reason: 'Another model is in the way.', model: m.id }
  }
  if (!coherent(g, final) && unitCoherent(g, unit)) return { ok: false, reason: 'The squad would lose coherency (2 inches between models).' }
  return { ok: true, reason: '', coherent: coherent(g, final) }
}

/** Put models where the paths end and tell the renderer. */
export function applyMove(g, unit, moves, kind, faceTo) {
  const paths = {}
  for (const { id, path } of moves) {
    const m = g.state.models[id], end = path[path.length - 1]
    if (path.length > 1) { const from = path[path.length - 2]; m.f = atan2(end[1] - from[1], end[0] - from[0]); paths[id] = path }
    m.x = end[0]; m.y = end[1]
  }
  if (faceTo) for (const m of alive(g, unit)) m.f = atan2(faceTo.y - m.y, faceTo.x - m.x)
  if (Object.keys(paths).length) emit(g, { t: 'move', unit: unit.id, kind, paths, faces: Object.fromEntries(alive(g, unit).map(m => [m.id, m.f])) })
}

/** Turn a unit to face the nearest visible enemy after it stops. */
export function facing(g, unit) {
  const c = centroid(alive(g, unit)), foes = fielded(g, other(unit.side)).flatMap(u => alive(g, u))
  if (!foes.length) return null
  return foes.reduce((best, m) => (dist(m.x, m.y, c.x, c.y) < dist(best.x, best.y, c.x, c.y) ? m : best))
}

/**
 * Close with the enemy: every mover goes to base contact if its inches allow, otherwise as near as it can
 * while staying with its squad. Used for set-up moves, charges, pile-ins and pursuit.
 */
export function closeIn(g, movers, foes, inches, kind) {
  const unit = g.state.units[movers[0].unit], placed = alive(g, unit).filter(m => !movers.includes(m)).map(body), moves = []
  const near = m => Math.min(...foes.map(f => dist(m.x, m.y, f.x, f.y) - profile(f).base))
  const queue = [...movers].sort((a, b) => near(a) - near(b))
  const others = fielded(g).filter(u => u.id !== unit.id).flatMap(u => alive(g, u))
  for (const m of queue) {
    const r = profile(m).base, lim = typeof inches === 'function' ? inches(m) : inches
    const solidFoes = fielded(g, other(unit.side)).flatMap(u => alive(g, u)).map(f => ({ x: f.x, y: f.y, r: r + profile(f).base - 0.01 }))
    const busy = [...others.map(o => ({ x: o.x, y: o.y, r: r + profile(o).base - 0.01 })), ...placed.map(p => ({ x: p.x, y: p.y, r: r + p.r + 0.02 }))]
    const ok = (x, y) => fits(g.t, x, y, r) && !blockedBy(busy, x, y)
    let best = null, map = null
    const way = (x, y) => {
      const d = dist(m.x, m.y, x, y)
      if (d > lim + 0.02) return null
      if (d < 0.02) return [[m.x, m.y]]
      if (stepClear(g.t, [m.x, m.y], [x, y], r, solidFoes)) return [[m.x, m.y], [x, y]]
      map ||= reach(g.board, m, r, lim, solidFoes)
      const path = routeTo(map, x, y)
      return path && pathLength(path) <= lim + 0.05 ? path : null
    }
    const spots = []
    for (const f of foes) {
      const R = r + profile(f).base + 0.03
      if (dist(m.x, m.y, f.x, f.y) - R > lim + 0.05) continue
      const a0 = atan2(m.y - f.y, m.x - f.x)
      for (let k = 0; k < 24; k += 1) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 12; spots.push([f.x + cos(a) * R, f.y + sin(a) * R]) }
    }
    spots.sort((a, b) => dist(m.x, m.y, ...a) - dist(m.x, m.y, ...b))
    for (const s of spots) { if (!ok(...s)) continue; const path = way(...s); if (path) { best = path; break } }
    if (!best) {
      // No room in contact: end beside a squadmate, as close to the enemy as possible.
      const options = []
      for (const p of placed) for (let k = 0; k < 12; k += 1) for (const extra of [0.1, 1.1]) {
        const a = k / 12 * Math.PI * 2, R = r + p.r + extra, x = p.x + cos(a) * R, y = p.y + sin(a) * R
        if (dist(m.x, m.y, x, y) <= lim) options.push([x, y])
      }
      const aim = (x, y) => Math.min(...foes.map(f => dist(x, y, f.x, f.y)))
      options.sort((a, b) => aim(...a) - aim(...b))
      const now = aim(m.x, m.y)
      for (const s of options.slice(0, 40)) { if (aim(...s) > now + 0.5 && coherent(g, [...placed, body(m)])) break; if (!ok(...s)) continue; const path = way(...s); if (path) { best = path; break } }
      if (!best) {
        const f = foes.reduce((a, b) => (dist(m.x, m.y, a.x, a.y) < dist(m.x, m.y, b.x, b.y) ? a : b)), full = dist(m.x, m.y, f.x, f.y)
        for (let part = 1; part > 0.15 && !best; part -= 0.12) {
          const go = Math.min(lim, full - r - profile(f).base - 0.05) * part, x = m.x + (f.x - m.x) / full * go, y = m.y + (f.y - m.y) / full * go
          if (go > 0.1 && ok(x, y)) best = way(x, y)
        }
      }
    }
    const path = best || [[m.x, m.y]], end = path[path.length - 1]
    placed.push({ x: end[0], y: end[1], r })
    moves.push({ id: m.id, path })
  }
  const target = foes[0]
  applyMove(g, unit, moves, kind)
  for (const m of movers) { const f = foes.reduce((a, b) => (dist(m.x, m.y, a.x, a.y) < dist(m.x, m.y, b.x, b.y) ? a : b), target); m.f = atan2(f.y - m.y, f.x - m.x) }
  return moves
}

/** Move each model straight for a point as far as `inches` allow, then settle clear of others. */
export function driveTo(g, unit, goal, inches, kind, { clearance = 1, through = true } = {}) {
  const placed = [], moves = [], models = alive(g, unit)
  const foes = fielded(g, other(unit.side)).flatMap(u => alive(g, u))
  for (const m of [...models].sort((a, b) => dist(a.x, a.y, goal(a).x, goal(a).y) - dist(b.x, b.y, goal(b).x, goal(b).y))) {
    const r = profile(m).base, to = goal(m), circles = [...foes.map(f => ({ x: f.x, y: f.y, r: r + profile(f).base + clearance })), ...parked(g, unit, r), ...placed.map(p => ({ x: p.x, y: p.y, r: r + p.r + 0.02 }))]
    const solidFoes = through ? [] : foes.map(f => ({ x: f.x, y: f.y, r: r + profile(f).base }))
    const d = dist(m.x, m.y, to.x, to.y), f = Math.min(1, inches / Math.max(d, 0.01))
    const map = reach(g.board, m, r, inches + 2, solidFoes)
    const ahead = d < 0.05 ? null : nearestFree(g.t, m.x + (to.x - m.x) * f, m.y + (to.y - m.y) * f, r, circles, 4.5)
    let path = ahead && routeTo(map, ...ahead)
    if (path && pathLength(path) > inches + 1.2) path = trimPath(path, inches)
    let end = path?.[path.length - 1]
    if (path && (!fits(g.t, ...end, r) || blockedBy(circles, ...end))) { const spot = nearestFree(g.t, ...end, r, circles, 3); path = spot && routeTo(map, ...spot); end = path?.[path.length - 1] }
    if (!path) { path = [[m.x, m.y]]; end = path[0] }
    placed.push({ x: end[0], y: end[1], r })
    moves.push({ id: m.id, path })
  }
  applyMove(g, unit, moves, kind)
  return moves
}

/** Enemy units that could answer a move ending here with Reposition. */
export function repositioners(g, unit) {
  return fielded(g, other(unit.side)).filter(u => !u.combat && !u.status.stunned && !u.status.routed && !u.status.pinned && u.reacted !== g.state.playerTurn && !isVehicle(g, u)
    && alive(g, u).some(a => alive(g, unit).some(b => dist(a.x, a.y, b.x, b.y) - profile(a).base - profile(b).base <= 12 && sees(g, a, b))))
}
export const freshStatus = hasStatus
