/**
 * Shared helpers over the battle state. The state is plain data, so it can be saved, cloned and replayed.
 * `g` is a working handle: { state, board, t (terrain), events }. Rules emit events; nothing here draws.
 */
import { PROFILES, UNITS } from '../data/units.js'
import { LEGIONS } from '../data/legions.js'
import { BOARDS } from '../data/boards.js'
import { terrain, canSee, areaAt, COVER } from './terrain.js'
import { dist } from './geometry.js'
import { d6 } from './rng.js'

export const STATUSES = ['pinned', 'suppressed', 'stunned', 'routed']
export const STATUS_NAMES = { pinned: 'Pinned', suppressed: 'Suppressed', stunned: 'Stunned', routed: 'Routed', disgraced: 'Disgraced' }

export function open(state) {
  const board = BOARDS[state.board]
  return { state, board, t: terrain(board), events: [] }
}
export const emit = (g, event) => { g.events.push(event); return event }
/** A line in the combat log. `rolls` keeps the dice so any result can be checked later. */
export function log(g, text, extra = {}) {
  const { turn, active, phase } = g.state
  const line = { n: (g.state.logCount = (g.state.logCount || 0) + 1), turn, active, phase, text, ...extra }
  g.state.log.push(line)
  if (g.state.log.length > 600) g.state.log.splice(0, 100)
  emit(g, { t: 'log', line })
}

export const unitOf = (g, id) => g.state.units[id]
export const modelOf = (g, id) => g.state.models[id]
export const profile = model => PROFILES[model.profile]
export const other = side => 1 - side
export const legionOf = (g, side) => LEGIONS[g.state.sides[side].legion]
/** A unit may fight for a side without belonging to its Legion (the drop site has several). */
export const tacticaOf = (g, unit) => LEGIONS[unit.legion || g.state.sides[unit.side].legion].tactica.id

/** Models of a unit still on the table. Models at 0 wounds stay until casualties are removed. */
export const alive = (g, unit) => unit.models.map(id => g.state.models[id]).filter(m => m.alive)
export const standing = (g, unit) => alive(g, unit).filter(m => m.w > 0)
/** Units on the table, optionally for one side. Characters inside a squad count as part of it. */
export const fielded = (g, side) => Object.values(g.state.units).filter(u => !u.gone && !u.reserve && !u.joinedTo && u.placed && (side === undefined || u.side === side))
export const name = unit => unit.name

export function stat(g, model, key) {
  const base = profile(model)[key] ?? 0
  const honours = g.state.units[model.home]?.honours || {}
  let value = base + (model.mods?.[key] || 0)
  if (honours.veterans && ['LD', 'CL', 'WP', 'IN'].includes(key)) value = Math.min(Math.max(10, base), value + 1)
  if (honours.master && has(model, 'Sergeant') && ['A', 'WS', 'LD'].includes(key)) value += 1
  if (honours.paragon && has(model, 'Command') && ['A', 'WS', 'BS'].includes(key)) value += 1
  if (model.disgraced && ['WS', 'LD'].includes(key)) value = Math.floor(value / 2)
  return value
}
export const has = (model, sub) => (profile(model).sub || []).includes(sub)
export const rule = (g, model, key) => model.rules?.[key] ?? profile(model).rules?.[key] ?? 0
export const unitRule = (g, unit, key) => UNITS[unit.type].rules?.[key] || 0
export const isVehicle = (g, unit) => Boolean(profile(g.state.models[unit.models[0]]).vehicle)
export const isWalker = (g, unit) => Boolean(profile(g.state.models[unit.models[0]]).walker)
export const allHeavy = (g, unit) => alive(g, unit).every(m => has(m, 'Heavy'))
export const anyHeavy = (g, unit) => alive(g, unit).some(m => has(m, 'Heavy'))
export const isChampion = (g, model) => has(model, 'Command') || Boolean(g.state.units[model.home]?.honours?.master && has(model, 'Sergeant'))
export const hasStatus = unit => STATUSES.some(s => unit.status[s])

/** The value most models share; ties take the higher. */
export function majority(g, unit, key) {
  const counts = new Map()
  for (const m of standing(g, unit).length ? standing(g, unit) : alive(g, unit)) { const v = stat(g, m, key); counts.set(v, (counts.get(v) || 0) + 1) }
  return [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0
}

// ---------------------------------------------------------------- measuring and sight
export const body = model => ({ x: model.x, y: model.y, r: profile(model).base, h: profile(model).height })
export const gap = (a, b) => Math.max(0, dist(a.x, a.y, b.x, b.y) - profile(a).base - profile(b).base)
export const touching = (a, b) => gap(a, b) <= 0.12
export const sees = (g, a, b, why) => canSee(g.t, body(a), body(b), why)
export function closest(g, from, to) {
  let best = { d: Infinity }
  for (const a of from) for (const b of to) { const d = gap(a, b); if (d < best.d) best = { d, a, b } }
  return best
}
export const unitGap = (g, a, b) => closest(g, alive(g, a), alive(g, b)).d
export const unitSees = (g, a, b) => {
  const from = alive(g, a), to = standing(g, b)
  return from.some(m => to.some(n => sees(g, m, n)))
}
/** Best cover save from terrain for a model, or 0. */
export function coverOf(g, model) {
  const area = areaAt(g.t, model.x, model.y)
  return area ? COVER[area.cls] : 0
}
/** One connected group, each model within 2 inches (6 vertically) of another. */
export function coherent(g, spots) {
  if (spots.length < 2) return true
  const seen = new Set([0]), queue = [0]
  while (queue.length) {
    const a = spots[queue.pop()]
    spots.forEach((b, i) => {
      if (seen.has(i) || dist(a.x, a.y, b.x, b.y) - a.r - b.r > 2.001 || Math.abs(g.t.ground(a.x, a.y) - g.t.ground(b.x, b.y)) > 6) return
      seen.add(i); queue.push(i)
    })
  }
  return seen.size === spots.length
}
export const unitCoherent = (g, unit) => coherent(g, alive(g, unit).map(body))

/** Circles a model must stay out of when moving normally: 1 inch from enemies and from friends in combat. */
export function keepOut(g, model, side, { touch = false, ignore } = {}) {
  const r = profile(model).base, circles = []
  for (const unit of fielded(g)) {
    if (unit.id === ignore) continue
    const foe = unit.side !== side
    if (!foe && !(unit.combat && unit.id !== model.unit)) continue
    for (const m of alive(g, unit)) circles.push({ x: m.x, y: m.y, r: r + profile(m).base + (touch ? 0.02 : 1) })
  }
  return circles
}

// ---------------------------------------------------------------- dice and checks
export function rollEvent(g, event) { return emit(g, { t: 'roll', ...event }) }

/** Value a unit uses for a check: its lowest, or a leader's own value if that is better. */
export function checkValue(g, unit, key) {
  const models = standing(g, unit).length ? standing(g, unit) : alive(g, unit)
  const values = models.map(m => stat(g, m, key))
  const leaders = models.filter(m => has(m, 'Sergeant') || has(m, 'Command')).map(m => stat(g, m, key))
  return Math.max(Math.min(...values), ...leaders)
}
const NAMES = { LD: 'Leadership', CL: 'Cool', IN: 'Intelligence', WP: 'Willpower' }
export function check(g, unit, key, why, { mod = 0, avoid = false, medic = false, value } = {}) {
  let target = (value ?? checkValue(g, unit, key)) + mod
  const mods = []
  if (mod) mods.push(`${mod > 0 ? '+' : ''}${mod} modifier`)
  if (avoid && key === 'CL' && allHeavy(g, unit)) { target += 1; mods.push('+1 Heavy') }
  let ease = 0
  if (medic && !unit.combat && alive(g, unit).some(m => rule(g, m, 'narthecium'))) {
    const die = d6(g.state)
    rollEvent(g, { kind: 'recovery', title: 'Narthecium', side: unit.side, unit: unit.id, dice: [die], need: 4, ok: [die >= 4] })
    if (die >= 4) { ease = 2; mods.push('-2 to the roll, narthecium') }
  }
  const dice = [d6(g.state), d6(g.state)], natural = dice[0] + dice[1], total = natural - ease
  const pass = natural === 2 || (natural !== 12 && total <= target)
  rollEvent(g, { kind: 'check', title: `${NAMES[key]} check`, why, side: unit.side, unit: unit.id, dice, target, total, pass, mods })
  log(g, `${unit.name}: ${why}. ${NAMES[key]} ${target}, rolled ${natural}${ease ? ` (-${ease})` : ''}: ${pass ? 'passed' : 'failed'}.`, { side: unit.side, unit: unit.id, rolls: dice })
  return pass
}

export function giveStatus(g, unit, status, why) {
  if (unit.gone || unit.status[status] || isVehicle(g, unit) && status === 'routed') return false
  if (status === 'routed') for (const s of STATUSES) unit.status[s] = false
  else if (unit.status.routed) return false
  unit.status[status] = true
  unit.record.statuses = (unit.record.statuses || 0) + 1
  emit(g, { t: 'status', unit: unit.id, status, on: true })
  log(g, `${unit.name} is ${STATUS_NAMES[status].toLowerCase()}${why ? ` (${why})` : ''}.`, { side: unit.side, unit: unit.id, mark: 'status' })
  return true
}
export function clearStatus(g, unit, status) {
  if (!unit.status[status]) return
  unit.status[status] = false
  emit(g, { t: 'status', unit: unit.id, status, on: false })
}

// ---------------------------------------------------------------- points
export function score(g, side, points, why) {
  if (!points) return
  const s = g.state.sides[side]
  s.vp += points
  s.scored.push({ turn: g.state.turn, points, why })
  emit(g, { t: 'vp', side, points, why, total: s.vp })
  log(g, `${LEGIONS[s.legion].name} score ${points}: ${why}.`, { side, mark: 'vp' })
}

/** Remove a unit from play. how: destroyed, fled or withdrawn. */
export function removeUnit(g, unit, how) {
  if (unit.gone) return
  unit.gone = how
  const g2 = g.state
  if (unit.combat) { const c = g2.combats.find(item => item.id === unit.combat); if (c) c.units = c.units.filter(id => id !== unit.id); unit.combat = null }
  emit(g, { t: 'gone', unit: unit.id, how })
  if (how === 'withdrawn') return
  log(g, `${unit.name} ${how === 'fled' ? 'fled the field' : 'destroyed'}.`, { side: unit.side, unit: unit.id, mark: 'loss' })
  const foe = other(unit.side), mission = g2.mission
  g2.sides[foe].kills.push({ unit: unit.id, turn: g2.turn })
  if (UNITS[unit.type].rules?.warlord && mission.secondaries?.slay && !g2.sides[foe].slay) { g2.sides[foe].slay = true; score(g, foe, mission.secondaries.slay, 'Slay the Warlord') }
  const firstTurn = g2.turn === 1 && g2.active === foe
  if (firstTurn && mission.secondaries?.first && !g2.sides[foe].firstStrike) { g2.sides[foe].firstStrike = true; score(g, foe, mission.secondaries.first, 'First Strike') }
  if (mission.bounty?.side === foe) score(g, foe, mission.bounty.vp, `${unit.name} destroyed`)
}
