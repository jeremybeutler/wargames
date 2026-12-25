/** Building a battle: units and models from army entries, and sensible starting positions. */
import { BOARDS } from '../data/boards.js'
import { UNITS, PROFILES, modelsFor, pointsFor } from '../data/units.js'
import { LEGIONS } from '../data/legions.js'
import { seedFrom } from './rng.js'
import { alive, coherent, fielded, open, profile, unitRule } from './core.js'
import { slots } from './moves.js'
import { areaAt, canSee, fits, COVER } from './terrain.js'
import { blockedBy, nearestFree } from './path.js'
import { bounds, centroid, dist, inPoly, pointSegment } from './geometry.js'
import { atan2, cos, sin } from './exact.js'

export const RULES = 'aod3-1.3'
export const NAMES = {
  salamanders: ['Vael Dakar', 'Nomus Ryth', 'Atok Heshar', 'Tarvek Ur', 'Osko Benn', 'Ishran Vol', 'Kesare Dun', 'Haldor Obek', 'Rhy\'tan Sol', 'Zandu Mor'],
  ironWarriors: ['Kordan Vhent', 'Garrock Stahl', 'Orvas Threnn', 'Dargo Hesk', 'Lorn Vraskel', 'Tolmar Ghul', 'Berrec Toll', 'Haskor Dray', 'Rhun Sarrik', 'Velk Obrand'],
  sonsOfHorus: ['Marek Ikari', 'Goshen Vhar', 'Tybalt Korr', 'Ruvan Sekk', 'Hestor Abidan', 'Jorak Lune', 'Zeph Kaldan', 'Varn Torgul', 'Sejan Orrik', 'Caldor Rhee'],
  ironHands: ['Autek Morr', 'Shadrak Voss', 'Castor Meduun', 'Ferrin Aldus', 'Gorgan Thane', 'Ulrach Dren', 'Haron Kall', 'Iasson Brand', 'Vermana Syl', 'Durun Atticus'],
  ravenGuard: ['Alvar Nex', 'Kaedes Vorr', 'Navar Solari', 'Agapet Lien', 'Branne Tevik', 'Corvin Hale', 'Marcus Vey', 'Sixx Orlan', 'Gherith Aren', 'Balsar Kess'],
}

export function createBattle({ mission, armies, seed = 'isstvan', reactions = 2 }) {
  const state = {
    v: 1, rules: RULES, seed: String(seed), rng: seedFrom(seed), board: mission.board, mission: JSON.parse(JSON.stringify(mission)), turn: 1, playerTurn: 0,
    active: 0, phase: 'deploy', sub: '', units: {}, models: {}, combats: [], queue: [], pending: null, morale: {}, strikes: [], log: [], actions: [], result: null,
    objectives: mission.objectives.map((o, i) => ({ id: o.id || `o${i + 1}`, kind: 'hold', ...o, vp: Array.isArray(o.vp) ? o.vp : [o.vp, o.vp], held: null, done: false })),
    sides: armies.map((army, side) => ({ legion: army.legion, control: army.control || 'human', difficulty: army.difficulty || 'veteran', name: army.name || LEGIONS[army.legion].name,
      vp: 0, scored: [], kills: [], reactions: 0, most: army.reactions ?? reactions, legionUsed: false, mute: army.mute || {}, ready: false })),
  }
  armies.forEach((army, side) => {
    const count = {}, pools = {}, keys = {}, pool = legion => (pools[legion] ||= [...NAMES[legion]])
    army.entries.forEach((entry, index) => {
      const type = UNITS[entry.unit], names = pool(entry.legion || army.legion), id = `${side ? 'b' : 'a'}${index + 1}`
      count[entry.unit] = (count[entry.unit] || 0) + 1
      const unit = {
        id, side, type: entry.unit, key: entry.key || null, name: entry.name || (type.character ? names[0] : type.vehicle ? `${type.name} ${['I', 'II', 'III', 'IV', 'V', 'VI'][count[entry.unit] - 1]}` : `${type.short || type.name} ${names[0].split(' ').pop()}`), leader: entry.leader || null,
        tag: entry.tag || null, honours: entry.honours || {}, legion: entry.legion || null, models: [], status: {}, turn: {}, combat: null, joinedTo: null, reserve: entry.reserve ? { ...entry.reserve } : null,
        placed: false, gone: null, record: {}, lost: 0, reacted: -1, attach: entry.attach || null, at: entry.at || null,
      }
      keys[entry.key || id] = id
      modelsFor(entry).forEach((spec, i) => {
        const p = PROFILES[spec.profile], mid = `${id}m${i + 1}`, named = p.sub?.includes('Command') || p.sub?.includes('Sergeant') || p.walker
        const normal = modelsFor({ ...entry })[entry.size > 2 || type.min > 2 ? 1 : 0].arms.join()
        state.models[mid] = { id: mid, unit: id, home: id, side, profile: spec.profile, name: type.character ? unit.name : named && !p.vehicle ? (unit.leader ||= names.shift() || p.name) : p.name, arms: spec.arms, rules: spec.rules,
          special: i > 0 && spec.arms.join() !== normal, x: -99, y: -99, f: side ? Math.PI / 2 : -Math.PI / 2, w: p.W, alive: true }
        unit.models.push(mid)
      })
      if (type.character && !entry.name) names.splice(names.indexOf(unit.name), 1)
      unit.points = pointsFor(entry); unit.wounds = unit.models.reduce((n, mid) => n + state.models[mid].w, 0)
      if (entry.strength) unit.models.slice(entry.strength).forEach(mid => { state.models[mid].alive = false; state.models[mid].w = 0 })
      state.units[id] = unit
    })
    for (const unit of Object.values(state.units)) if (unit.side === side && unit.attach) unit.attach = keys[unit.attach] || null
  })
  const g = open(state)
  for (const unit of Object.values(state.units)) if (unit.attach) attach(g, unit, state.units[unit.attach])
  for (const side of [0, 1]) autoDeploy(g, side)
  state.active = mission.deploys ?? 0
  for (const side of [0, 1]) if (state.sides[side].control === 'ai') state.sides[side].ready = true
  if (state.sides[state.active].ready && !state.sides[1 - state.active].ready) state.active = 1 - state.active
  return state
}

/** Put a character into a squad. */
export function attach(g, unit, host) {
  if (!host || host.joinedTo || unit.joinedTo) return
  unit.joinedTo = host.id
  for (const id of unit.models) { g.state.models[id].unit = host.id; host.models.push(id) }
  unit.placed = host.placed
}
export function detach(g, unit) {
  const host = g.state.units[unit.joinedTo]
  unit.joinedTo = null
  if (host) host.models = host.models.filter(id => g.state.models[id].home !== unit.id)
  for (const id of unit.models) g.state.models[id].unit = unit.id
  if (host) { unit.status = { ...host.status }; unit.turn = { ...host.turn }; unit.reacted = host.reacted; unit.placed = true }
}

/**
 * Lay a unit out around a point. Returns [{ id, x, y }] or null. `allowed(x, y, r)` limits where bases may go.
 */
export function arrange(g, unit, dest, { formation = 'block', angle, allowed = () => true, clearance = 1, reachOut = 3 } = {}) {
  const models = alive(g, unit), facing = angle ?? (unit.side ? Math.PI / 2 : -Math.PI / 2)
  const offsets = slots(models, formation === 'keep' && models[0].x < 0 ? 'block' : formation, facing), placed = []
  const others = fielded(g).filter(u => u.id !== unit.id && u.id !== unit.joinedTo).flatMap(u => alive(g, u).map(m => ({ x: m.x, y: m.y, r: profile(m).base + (u.side === unit.side ? 0.03 : clearance) })))
  for (let i = 0; i < models.length; i += 1) {
    const m = models[i], r = profile(m).base, x = dest.x + offsets[i][0], y = dest.y + offsets[i][1]
    const circles = [...others.map(o => ({ ...o, r: o.r + r })), ...placed.map(p => ({ x: p.x, y: p.y, r: p.r + r + 0.02 })), ...g.state.objectives.map(o => ({ x: o.x, y: o.y, r: 0.35 + r * 0.2 }))]
    const free = (px, py) => fits(g.t, px, py, r) && !blockedBy(circles, px, py) && allowed(px, py, r)
    let spot = free(x, y) ? [x, y] : null
    for (let ring = 0.4; !spot && ring <= reachOut; ring += 0.4) for (let k = 0, n = Math.max(8, Math.round(ring * 8)); k < n; k += 1) {
      const a = k / n * Math.PI * 2, px = x + cos(a) * ring, py = y + sin(a) * ring
      if (free(px, py)) { spot = [px, py]; break }
    }
    if (!spot) return null
    placed.push({ id: m.id, x: spot[0], y: spot[1], r })
  }
  return coherent(g, placed) ? placed : null
}
/** A base sits wholly inside a zone. */
export const inZone = (zone, x, y, r) => inPoly(zone, x, y) && zone.every((p, i) => pointSegment(x, y, ...p, ...zone[(i + 1) % zone.length]) >= r - 0.02)
export function place(g, unit, spots, f) {
  for (const { id, x, y } of spots) Object.assign(g.state.models[id], { x, y, f })
  unit.placed = true
  for (const u of Object.values(g.state.units)) if (u.joinedTo === unit.id) u.placed = true
}
export const zoneOf = (g, unit) => (unit.tag && g.state.mission.tagZones?.[unit.tag]) || g.state.mission.zones[unit.side]

const FRONT = { Troops: 0.8, Elites: 0.62, 'Heavy Assault': 0.86, 'War-Engine': 0.75, Support: 0.25, Command: 0.4, 'High Command': 0.4 }
/** Starting positions: line troops forward, guns back with a view, nobody stacked on anyone else. */
export function autoDeploy(g, side) {
  const { state } = g, foeEdge = state.mission.edges[1 - side], aim = { x: (foeEdge[0][0] + foeEdge[1][0]) / 2, y: (foeEdge[0][1] + foeEdge[1][1]) / 2 }
  const units = Object.values(state.units).filter(u => u.side === side && !u.reserve && !u.joinedTo && !u.gone)
  const order = u => (u.at ? 0 : unitRule(g, u, 'supportUnit') || u.type === 'araknae' ? 1 : UNITS[u.type].role === 'War-Engine' ? 2 : 3)
  units.sort((a, b) => order(a) - order(b))
  const done = []
  for (const unit of units) {
    const zone = zoneOf(g, unit), box = bounds(zone), role = UNITS[unit.type].role, allowed = (x, y, r) => inZone(zone, x, y, r)
    const dx = aim.x - (box.x0 + box.x1) / 2, dy = aim.y - (box.y0 + box.y1) / 2, sideways = Math.abs(foeEdge[0][0] - foeEdge[1][0]) < 1
    const f = sideways ? atan2(0, Math.sign(dx)) : atan2(Math.sign(dy), 0), angle = unit.at?.[2] !== undefined ? unit.at[2] * Math.PI / 180 : f
    let spots = unit.at && arrange(g, unit, { x: unit.at[0], y: unit.at[1] }, { formation: unit.at[3] || 'block', angle, allowed, reachOut: 5 })
    if (!spots) {
      const options = [], depth = p => pointSegment(p.x, p.y, ...foeEdge[0], ...foeEdge[1])
      const nearest = Math.min(...zone.map(([x, y]) => depth({ x, y }))), farthest = Math.max(...zone.map(([x, y]) => depth({ x, y })))
      const gun = role === 'Support' && UNITS[unit.type].id !== 'supportSquad'
      for (let y = box.y0 + 1.5; y <= box.y1 - 1; y += 1.75) for (let x = box.x0 + 2; x <= box.x1 - 1.5; x += 2.25) {
        if (!inPoly(zone, x, y)) continue
        const forward = 1 - (depth({ x, y }) - nearest) / Math.max(1, farthest - nearest), cls = areaAt(g.t, x, y)?.cls
        const goals = state.objectives.map(o => dist(o.x, o.y, x, y)), closest = goals.length ? Math.min(...goals) : 20
        let value = -Math.abs(forward - (gun ? 0.35 : FRONT[role] ?? 0.6)) * 9 + (cls ? (gun ? 7 : 4) * (7 - COVER[cls]) / 2 : 0) - closest * (role === 'Troops' ? 0.22 : 0.08)
        for (const p of done) { const d = dist(p.x, p.y, x, y); value -= Math.max(0, 9 - d) * 1.4 }
        if (gun) {
          let views = 0
          for (const [across, ahead] of [[0.25, 0.5], [0.5, 0.5], [0.75, 0.5], [0.35, 0.72], [0.65, 0.72]]) {
            const far = side ? ahead : 1 - ahead, spot = sideways ? { x: (side ? 1 - ahead : ahead) * g.board.w, y: across * g.board.h } : { x: across * g.board.w, y: far * g.board.h }
            if (canSee(g.t, { x, y, r: 0.63, h: 1.9 }, { ...spot, r: 0.63, h: 1.75 })) views += 1
          }
          value += views * 2.4
        }
        options.push({ x, y, value })
      }
      options.sort((a, b) => b.value - a.value)
      for (const o of options) { spots = arrange(g, unit, o, { formation: gun ? 'line' : 'block', angle, allowed, reachOut: 1.6 }); if (spots) break }
      for (const o of options) { if (spots) break; spots = arrange(g, unit, o, { angle, allowed, reachOut: 6 }) }
    }
    if (!spots) throw new Error(`No room to deploy ${unit.name} on ${g.board.id}`)
    place(g, unit, spots, angle)
    done.push(centroid(spots))
  }
}
export { nearestFree }
