/**
 * The opposing commander. decide(state) returns the next legal action for whoever must act; it sees only what a
 * player sees and never touches the dice. Every number below is an estimate of points won or lost.
 */
import { LEGIONS } from '../data/legions.js'
import { STATUSES, alive, body, fielded, gap, has, hasStatus, isVehicle, majority, open, other, profile, rule, sees, standing, stat, unitOf, unitRule } from '../engine/core.js'
import { act, bestWeapons, cannotNuncio, cannotShoot, cannotTarget, cannotWithdraw, chargeInfo, control, entryZone, forecast, meleeForecast, planner } from '../engine/game.js'
import { arrange, inZone } from '../engine/setup.js'
import { bestBlade, expectStrike, bladesOf } from '../engine/assault.js'
import { cannotMove, FORMATIONS } from '../engine/moves.js'
import { areaAt, canSee, COVER } from '../engine/terrain.js'
import { bounds, centroid, clamp, dist, inPoly } from '../engine/geometry.js'
import { chargeChance } from '../engine/tables.js'
import { rangeOf, profileOf } from '../data/weapons.js'
import { next } from '../engine/rng.js'

const SKILL = {
  recruit: { noise: 0.45, focus: 0.3, look: 5, threat: 0.35, react: 0.6, duel: 4 },
  veteran: { noise: 0.1, focus: 1, look: 9, threat: 0.8, react: 1, duel: 10 },
  praetor: { noise: 0, focus: 1.3, look: 14, threat: 1, react: 1.15, duel: 18 },
}
const copy = value => (typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value)))

export function decide(original) {
  const state = copy(original), side = state.pending ? state.pending.side : state.active
  const g = open(state), me = state.sides[side], skill = SKILL[me.difficulty] || SKILL.veteran
  const dice = { rng: (state.rng ^ 0x5bd1e995 ^ (state.log.length * 7919)) >>> 0 }
  const ctx = { g, state, side, foe: other(side), skill, mood: LEGIONS[me.legion].ai, jitter: v => v * (1 + (next(dice) - 0.5) * 2 * skill.noise), dice, memo: new Map() }
  if (state.pending) return { type: 'respond', side, choice: answer(ctx, state.pending, original) }
  if (state.phase === 'deploy') return { type: 'ready' }
  if (state.phase === 'move') return movePhase(ctx) || { type: 'endPhase' }
  if (state.phase === 'shoot') return shootPhase(ctx) || { type: 'endPhase' }
  return chargePhase(ctx) || { type: 'endPhase' }
}

// ---------------------------------------------------------------- estimates
const worth = unit => (unit.points || 100) / Math.max(1, unit.wounds || 10)
const memo = (ctx, key, make) => { if (!ctx.memo.has(key)) ctx.memo.set(key, make()); return ctx.memo.get(key) }
const left = (g, unit) => standing(g, unit).reduce((n, m) => n + m.w, 0)

/** Damage a unit could do by shooting in the open at a comfortable range, ignoring where it stands. */
function firepower(ctx, unit, target) {
  return memo(ctx, `f${unit.id}:${target.id}`, () => {
    const { g } = ctx
    if (unit.combat || unit.status.routed) return { damage: 0, range: 0 }
    const models = alive(g, unit), foes = alive(g, target), saved = [...models, ...foes].map(m => [m, m.x, m.y])
    let range = 0
    for (const m of models) for (const id of m.arms) { const p = profileOf(id); if (p.kind === 'ranged') range = Math.max(range, rangeOf(p)) }
    if (!range) return { damage: 0, range: 0 }
    // Face them off on a bare table 10 inches apart (or closer for short weapons).
    const bare = { ...g, board: { w: 200, h: 200 }, t: { ...g.t, board: { w: 200, h: 200 }, solids: [], areas: [], ground: () => 0 } }, d = Math.min(10, range * 0.6)
    models.forEach((m, i) => { m.x = 100 + (i % 5) * 1.6; m.y = 100 - Math.floor(i / 5) * 1.6 }); foes.forEach((m, i) => { m.x = 100 + (i % 5) * 1.6; m.y = 101.5 + d + Math.floor(i / 5) * 1.6 })
    const attack = { from: unit.id, to: target.id, kind: 'shoot', noCover: true }, f = forecast(bare, attack)
    for (const [m, x, y] of saved) { m.x = x; m.y = y }
    return { damage: Math.min(f.damage, left(g, target)), range }
  })
}
const brawl = (ctx, unit, target) => memo(ctx, `m${unit.id}:${target.id}`, () => {
  const { g } = ctx, f = meleeForecast(g, unit, target), a = worth(target), b = worth(unit)
  const net = Math.min(f.deal.damage, left(g, target)) * a - Math.min(f.take.damage, left(g, unit)) * b
  const swing = f.deal.kills - f.take.kills + (standing(g, unit).length > standing(g, target).length ? 1 : -1)
  // Winning by a margin usually breaks the loser, and a broken squad is worth most of its points.
  const rout = isVehicle(g, target) ? 0 : clamp(swing / 5, -0.8, 0.8) * (swing > 0 ? left(g, target) * a : left(g, unit) * b) * 0.5
  return { ...f, net: net + rout, swing }
})

/** What each side still stands to gain from objectives, for one unit standing at a point. */
function goals(ctx) {
  return memo(ctx, 'goals', () => {
    const { state, side, foe, g } = ctx, m = state.mission, turns = Math.max(1, m.turns - state.turn + 1), list = [], held = control(g)
    for (const o of state.objectives) {
      if (o.done) continue
      const mine = o.only === undefined || o.only === side ? o.vp[side] : (m.enemyHold?.[o.id] && side === 1 ? m.enemyHold[o.id] : 0), theirs = o.only === undefined || o.only === foe ? o.vp[foe] : 0
      const often = o.kind === 'once' ? 1 : Math.min(3, turns)
      const value = (mine * (o.kind === 'once' && o.only !== side && o.only !== undefined ? Math.min(3, turns) : often) + theirs * (o.kind === 'once' ? 1.1 : often * 0.8)) * 14
      if (value) list.push({ id: o.id, x: o.x, y: o.y, value, holder: held.get(o.id) })
    }
    if (m.exit?.side === side) { const c = centroid(m.exit.poly.map(([x, y]) => ({ x, y }))); list.push({ id: 'exit', x: c.x, y: c.y, exit: true, value: state.turn >= (m.exit.from || 1) - 2 ? 90 : 10 }) }
    return list
  })
}
/** Share the goals out: each unit gets the one where it adds most, so squads do not all pile onto one. */
function orders(ctx) {
  return memo(ctx, 'orders', () => {
    const { g, side } = ctx, units = fielded(g, side).filter(u => !u.combat && !isVehicle(g, u)), list = goals(ctx), taken = new Map(), out = new Map(), pairs = []
    for (const u of units) {
      const c = centroid(alive(g, u)), speed = majority(g, u, 'M'), gun = unitRule(g, u, 'supportUnit')
      for (const o of list) {
        const turns = Math.max(0, dist(c.x, c.y, o.x, o.y) - 3) / Math.max(1, speed), line = unitRule(g, u, 'line')
        pairs.push({ u, o, value: o.value * (o.exit ? 1.4 : gun ? 0.35 : 1 + line * 0.15) / (1 + turns * 0.55) })
      }
    }
    pairs.sort((a, b) => b.value - a.value)
    for (const p of pairs) {
      if (out.has(p.u.id)) continue
      const already = taken.get(p.o.id) || 0
      if (!p.o.exit && already >= (p.o.value > 60 ? 2 : 1) && taken.size < list.length) continue
      out.set(p.u.id, p.o); taken.set(p.o.id, already + 1)
    }
    for (const u of units) if (!out.has(u.id) && list.length) out.set(u.id, pairs.find(p => p.u === u)?.o)
    return out
  })
}

/** Points value of a unit standing where its models now are. */
function standingValue(ctx, unit, { rush = false, still = false } = {}) {
  const { g, state, side, foe, skill, mood } = ctx, models = alive(g, unit), c = centroid(models), mine = worth(unit), enemies = fielded(g, foe)
  let value = 0
  // Objective.
  const order = orders(ctx).get(unit.id)
  for (const o of goals(ctx)) {
    if (o.exit) {
      if (order !== o) continue
      const inside = models.filter(m => inPoly(state.mission.exit.poly, m.x, m.y)).length / models.length
      value += o.value * (inside * 0.8 + 0.7 / (1 + dist(c.x, c.y, o.x, o.y) / 9)); continue
    }
    const on = models.filter(m => dist(m.x, m.y, o.x, o.y) - profile(m).base <= 3).length
    if (on && !hasStatus(unit)) {
      const against = o.holder?.strength[foe] || 0, us = on * (1 + unitRule(g, unit, 'line')) + (o.holder?.units[side].includes(unit.id) ? 0 : o.holder?.strength[side] || 0)
      const share = us > against ? 1 : us === against ? 0.45 : 0.25
      const crowd = o.holder?.units[side].some(id => id !== unit.id) && (o.holder.strength[side] > against) ? 0.25 : 1
      value += o.value * share * crowd * (0.5 + mood.objective * 0.7) * (order === o ? 1.1 : 0.7)
    } else if (order === o) value += o.value * (0.5 + mood.objective * 0.7) * 0.75 / (1 + Math.max(0, dist(c.x, c.y, o.x, o.y) - 3) / 6)
  }
  // Fire from here.
  let shot = 0
  if (!rush && !unit.combat) {
    const was = unit.turn.moved
    unit.turn.moved = !still
    for (const e of enemies) {
      if (e.combat || gapTo(g, models, e) > firepower(ctx, unit, e).range + 0.5) continue
      if (!firepower(ctx, unit, e).damage) continue
      const f = forecast(g, { from: unit.id, to: e.id, kind: 'shoot' })
      shot = Math.max(shot, Math.min(f.damage, left(g, e)) * worth(e) * (holding(ctx, e) ? 1.25 : 1) - f.self * mine)
    }
    unit.turn.moved = was
    value += shot * 1.1
  }
  // Charges from here.
  if (!rush && !unit.status.pinned && !isVehicle(g, unit)) {
    let best = 0
    for (const e of enemies) {
      const d = gapTo(g, models, e)
      if (d > 12) continue
      const setup = hasStatus(unit) ? 0 : 3, net = brawl(ctx, unit, e).net
      if (net > 0) best = Math.max(best, net * chargeChance(Math.ceil(d - setup)) * (0.5 + mood.aggression))
    }
    value += best * 0.8
    // Assault troops drift toward the fight even when it is out of reach this turn.
    if (!best && mood.aggression > 0.3) for (const e of enemies) { const net = brawl(ctx, unit, e).net; if (net > 15) value += net * mood.aggression * 0.5 / (1 + gapTo(g, models, e) / 7) / enemies.length * 2 }
  }
  // What comes back.
  const cover = models.reduce((n, m) => { const a = areaAt(g.t, m.x, m.y); return n + (a ? (7 - COVER[a.cls]) / 6 : 0) }, 0) / models.length
  let danger = 0
  const spread = [models[0], models[models.length >> 1], models[models.length - 1]].map(body)
  for (const e of enemies) {
    if (e.combat) continue
    const f = firepower(ctx, e, unit), d = gapTo(g, models, e), walk = majority(g, e, 'M')
    if (f.damage && d <= f.range + walk) {
      const eyes = alive(g, e), look = body(eyes[eyes.length >> 1])
      const seen = spread.filter(s => canSee(g.t, look, s)).length / spread.length
      const reach = d <= f.range ? 1 : 0.6
      danger += f.damage * mine * reach * (seen ? 0.35 + seen * 0.65 : 0.22) * (1 - cover * (profile(models[0]).INV ? 0.4 : 0.85))
    }
    const hit = brawl(ctx, e, unit).net
    if (hit > 0 && !isVehicle(g, e) && d < walk + 9) danger += hit * (d < 9 ? 0.55 : 0.28)
  }
  value -= danger * 0.42 * skill.threat * (0.55 + mood.caution)
  // Shells already on their way.
  if (state.mission.strikes && state.mission.strikes.side !== side) for (const s of state.strikes) value -= models.filter(m => dist(m.x, m.y, s.x, s.y) < s.size / 2 + 0.7).length * mine * 1.1 * skill.threat
  if (unit.combat) value -= 5
  return { value, shot, danger, cover }
}
const gapTo = (g, models, e) => { let best = Infinity; for (const m of models) for (const n of alive(g, e)) { const d = gap(m, n); if (d < best) best = d } return best }
const holding = (ctx, unit) => goals(ctx).some(o => o.holder?.units[unit.side]?.includes(unit.id))
/** Try something with models standing elsewhere, then put them back. */
function pretend(g, spots, run) {
  const saved = spots.map(s => { const m = g.state.models[s.id]; return [m, m.x, m.y] })
  for (const s of spots) { g.state.models[s.id].x = s.x; g.state.models[s.id].y = s.y }
  const out = run()
  for (const [m, x, y] of saved) { m.x = x; m.y = y }
  return out
}

// ---------------------------------------------------------------- movement
function movePhase(ctx) {
  const { g, state, side } = ctx
  const mine = Object.values(state.units).filter(u => u.side === side && !u.gone && !u.joinedTo)
  const shaken = mine.filter(u => u.placed && !cannotNuncio(g, u)).sort((a, b) => (b.points || 0) - (a.points || 0))[0]
  if (shaken) return { type: 'nuncio', unit: shaken.id }
  for (const u of mine) if (u.placed && !cannotWithdraw(g, u) && shouldLeave(ctx, u)) return { type: 'withdraw', unit: u.id }
  for (const u of mine) if (u.reserve?.ready) { const a = arrival(ctx, u); if (a) return a }
  const waiting = mine.filter(u => u.placed && !u.reserve && !cannotMove(g, u) && !u.turn.held)
  // Fighters lead, guns follow, so nobody blocks a charge lane.
  const eager = u => { const c = centroid(alive(g, u)); return Math.min(...fielded(g, ctx.foe).map(e => gapTo(g, alive(g, u), e)), 60) + (unitRule(g, u, 'supportUnit') ? 40 : 0) + c.x * 0.001 }
  waiting.sort((a, b) => eager(a) - eager(b))
  for (const unit of waiting) { const a = bestMove(ctx, unit); if (a) return a }
  return null
}
/** Units that decided to stay are skipped by asking again only when something else has moved. */
function bestMove(ctx, unit) {
  const { g, state, foe, skill, mood } = ctx, c = centroid(alive(g, unit)), plans = {}, options = []
  const plan = rush => (plans[rush] ||= planner(g, unit, { rush })), M = majority(g, unit, 'M')
  const order = orders(ctx).get(unit.id), stay = standingValue(ctx, unit, { still: true })
  const spots = []
  const add = (x, y, bias = 0, rush = false) => { if (x > 0.5 && y > 0.5 && x < g.board.w - 0.5 && y < g.board.h - 0.5) spots.push({ x, y, bias, rush }) }
  if (order) {
    add(order.x, order.y, 5)
    const d = dist(c.x, c.y, order.x, order.y)
    if (d > M + 2 && !cannotMove(g, unit, true)) add(order.x, order.y, 0, true)
  }
  for (const a of g.t.areas) { const p = centroid(a.poly.map(([x, y]) => ({ x, y }))); if (dist(p.x, p.y, c.x, c.y) < M + 4) add(p.x, p.y, COVER[a.cls] < 6 ? 3 : 1) }
  const near = fielded(g, foe).filter(e => !e.combat).sort((a, b) => gapTo(g, alive(g, unit), a) - gapTo(g, alive(g, unit), b)).slice(0, 3)
  for (const e of near) { const p = centroid(alive(g, e)), d = dist(p.x, p.y, c.x, c.y), net = brawl(ctx, unit, e).net; const want = net > 10 ? 4 : Math.min(20, firepower(ctx, unit, e).range * 0.8); const go = clamp(d - want, -M, M); add(c.x + (p.x - c.x) / d * go, c.y + (p.y - c.y) / d * go, 1) }
  for (let k = 0; k < 8; k += 1) { const a = k * Math.PI / 4; add(c.x + Math.cos(a) * M * 0.95, c.y + Math.sin(a) * M * 0.95) }
  // Rough look from the middle of the squad, then a full look at the best few.
  const quick = spots.map(s => {
    const d = dist(c.x, c.y, s.x, s.y), f = Math.min(1, (s.rush ? M + majority(g, unit, 'I') : M) / Math.max(d, 0.1)), x = c.x + (s.x - c.x) * f, y = c.y + (s.y - c.y) * f
    const area = areaAt(g.t, x, y)
    let v = s.bias + (area ? (7 - COVER[area.cls]) * 4 * mood.caution : 0)
    if (order) v += order.value * 0.8 / (1 + Math.max(0, dist(x, y, order.x, order.y) - 3) / 6)
    for (const e of fielded(g, foe)) { const p = body(alive(g, e)[0]), fire = firepower(ctx, unit, e), hit = firepower(ctx, e, unit); if (dist(p.x, p.y, x, y) < fire.range && canSee(g.t, { x, y, r: 0.63, h: 1.75 }, p)) v += fire.damage * worth(e) * 0.4 - hit.damage * worth(unit) * 0.15 }
    return { ...s, v }
  }).sort((a, b) => b.v - a.v)
  for (const s of quick.slice(0, skill.look)) {
    for (const formation of s === quick[0] && skill.look > 6 ? ['block', 'loose'] : ['block']) {
      const p = plan(s.rush).plan(s, { formation })
      if (!p.ok || p.models.every(m => m.len < 0.3)) continue
      if (options.some(o => dist(o.at.x, o.at.y, centroid(p.models).x, centroid(p.models).y) < 0.6 && o.rush === s.rush)) continue
      const v = pretend(g, p.models, () => standingValue(ctx, unit, { rush: s.rush }))
      options.push({ value: ctx.jitter(v.value) + (s.rush ? -4 : 0), moves: p.moves, rush: s.rush, at: centroid(p.models) })
    }
  }
  options.sort((a, b) => b.value - a.value)
  if (!options.length || options[0].value <= stay.value + 1.5) return null
  const best = options[0]
  return { type: 'move', unit: unit.id, moves: best.moves, ...(best.rush ? { rush: true } : {}) }
}
function shouldLeave(ctx, unit) {
  const { g, state } = ctx, m = state.mission
  if (state.turn >= m.turns - 1 || !m.objectives.some(o => o.vp[ctx.side] > 1)) return true
  // Leave early only when badly hurt or when others still guard the way.
  return left(g, unit) < (unit.wounds || 10) * 0.5 || fielded(g, ctx.side).length > 2
}
function arrival(ctx, unit) {
  const { g, state, side } = ctx, zone = entryZone(g, unit), box = bounds(zone), options = [], list = goals(ctx)
  const allowed = (x, y, r) => inZone(zone, x, y, r), sideways = box.y1 - box.y0 > box.x1 - box.x0, f = sideways ? (box.x0 < g.board.w / 2 ? 0 : Math.PI) : box.y0 < g.board.h / 2 ? Math.PI / 2 : -Math.PI / 2
  for (let i = 0; i <= 12; i += 1) for (const depth of [0.72, 0.4]) {
    const along = 0.06 + i / 12 * 0.88, x = sideways ? (box.x0 < g.board.w / 2 ? box.x0 + (box.x1 - box.x0) * depth : box.x1 - (box.x1 - box.x0) * depth) : box.x0 + (box.x1 - box.x0) * along
    const y = sideways ? box.y0 + (box.y1 - box.y0) * along : box.y0 < g.board.h / 2 ? box.y0 + (box.y1 - box.y0) * depth : box.y1 - (box.y1 - box.y0) * depth
    let v = 0
    for (const o of list) v = Math.max(v, o.value / (1 + dist(x, y, o.x, o.y) / 8))
    for (const e of fielded(g, ctx.foe)) { const c = centroid(alive(g, e)), d = dist(c.x, c.y, x, y); if (d < firepower(ctx, unit, e).range) v += firepower(ctx, unit, e).damage * worth(e) * 0.6; if (d < 14) v += Math.max(-20, brawl(ctx, unit, e).net) * 0.5 }
    options.push({ x, y, v: ctx.jitter(v) })
  }
  options.sort((a, b) => b.v - a.v)
  for (const o of options) { const spots = arrange(g, unit, o, { angle: f, allowed, clearance: 1.05, reachOut: 5 }); if (spots) return { type: 'arrive', unit: unit.id, spots: spots.map(({ id, x, y }) => ({ id, x, y })), f } }
  return null
}

// ---------------------------------------------------------------- shooting
function shotValue(ctx, unit, target) {
  const { g, skill } = ctx, attack = { from: unit.id, to: target.id, kind: 'shoot' }, f = forecast(g, attack)
  if (!f.firing) return null
  const n = standing(g, target).length, wounds = left(g, target), each = worth(target)
  let value = Math.min(f.damage, wounds) * each - f.self * worth(unit)
  if (f.kills >= n * 0.75) value += wounds * each * 0.35 * skill.focus
  else if (f.kills >= f.panicAt - 0.5) value += wounds * each * 0.16 * skill.focus
  const shape = 1 - wounds / Math.max(wounds, target.wounds || wounds)
  value *= 1 + shape * 0.35 * skill.focus
  if (holding(ctx, target)) value *= 1.3
  // They may shoot back.
  if (ctx.state.sides[ctx.foe].reactions > 0 && target.reacted !== ctx.state.playerTurn && !target.status.stunned && f.gap <= firepower(ctx, target, unit).range) value -= firepower(ctx, target, unit).damage * worth(unit) * 0.3 * skill.threat * Math.max(0, 1 - f.kills / n * 0.3)
  return { value, f }
}
function shootPhase(ctx) {
  const { g, side, foe } = ctx, options = []
  for (const unit of fielded(g, side)) {
    if (cannotShoot(g, unit)) continue
    for (const target of fielded(g, foe)) {
      if (cannotTarget(g, unit, target)) continue
      const reach = firepower(ctx, unit, target)
      if (!reach.damage || gapTo(g, alive(g, unit), target) > reach.range + 0.1) continue
      const s = shotValue(ctx, unit, target)
      if (s && s.value > 0.4) options.push({ unit, target, value: ctx.jitter(s.value), f: s.f })
    }
  }
  if (!options.length) return null
  // Fire first with units that have the fewest good choices, so the flexible ones finish the job.
  const count = {}
  for (const o of options) count[o.unit.id] = (count[o.unit.id] || 0) + 1
  options.sort((a, b) => b.value * (1 + 0.25 / count[b.unit.id]) - a.value * (1 + 0.25 / count[a.unit.id]))
  const best = options[0]
  return { type: 'shoot', unit: best.unit.id, target: best.target.id, weapons: best.f.weapons }
}

// ---------------------------------------------------------------- assault
function chargePhase(ctx) {
  const { g, side, foe, mood, skill } = ctx, options = []
  for (const unit of fielded(g, side)) for (const target of fielded(g, foe)) {
    const info = chargeInfo(g, unit, target)
    if (!info.ok) continue
    const fight = brawl(ctx, unit, target), overwatch = target.combat || target.status.stunned || ctx.state.sides[foe].reactions < 1 ? 0 : Math.min(firepower(ctx, target, unit).damage, left(g, unit)) * worth(unit) * 0.6
    let value = fight.net * info.chance - overwatch * 0.45 * skill.threat - (1 - info.chance) * 9
    if (holding(ctx, target)) value += 14 * info.chance
    if (target.combat) value += 6
    // Tying up guns that hit far harder than they fight.
    value += Math.max(0, firepower(ctx, target, unit).damage * worth(unit) * 0.35 - 2) * info.chance
    value *= 0.7 + mood.aggression * 0.6
    if (value > (1 - mood.aggression) * 7) options.push({ unit, target, value: ctx.jitter(value) })
  }
  options.sort((a, b) => b.value - a.value)
  return options.length ? { type: 'charge', unit: options[0].unit.id, target: options[0].target.id } : null
}

// ---------------------------------------------------------------- decisions out of turn
function answer(ctx, pending, original) {
  if (pending.kind === 'reaction') return react(ctx, pending)
  if (pending.kind === 'challenge') return issue(ctx, pending)
  if (pending.kind === 'accept') return accept(ctx, pending)
  if (pending.kind === 'gambit') return gambit(ctx, pending, original)
  if (pending.kind === 'duelOn') return { end: duelOdds(ctx, ctx.state.duel.models[ctx.side], ctx.state.duel.models[ctx.foe]) < 0.45 }
  return aftermath(ctx, pending)
}
/** Points it takes to spend a reaction now, given how much of the enemy turn is still to come. */
function price(ctx) {
  const { state, side, g, skill } = ctx, spare = state.sides[side].reactions
  const phase = { start: 1, move: 1, shoot: 0.6, assault: 0.3 }[state.phase] ?? 0.3
  const toCome = fielded(g, other(side)).filter(u => !u.turn.shot && !u.combat).length
  return (spare > 1 ? 4 : 9) * phase * Math.min(1.3, 0.4 + toCome * 0.2) / skill.react
}
function react(ctx, p) {
  const { g, state, side, skill } = ctx, options = [], by = p.by && unitOf(g, p.by)
  for (const o of p.options) {
    const unit = unitOf(g, o.unit)
    if (o.id === 'returnFire' || o.id === 'bitterFury' || o.id === 'intercept' || o.id === 'overwatch' || o.id === 'gorgonSpite') {
      const f = forecast(g, { from: unit.id, to: p.by, kind: 'return', reaction: true, ...(o.id === 'intercept' ? { snap: true } : {}), ...(o.id === 'overwatch' || o.id === 'gorgonSpite' ? { full: true, noCover: true } : {}), ...(o.legion ? { bonusFp: 1, addOverload: 1 } : {}) })
      let value = Math.min(f.damage, left(g, by)) * worth(by) - f.self * worth(unit)
      if (o.id === 'overwatch') value += 4
      if (o.legion) value -= 5
      options.push({ choice: { option: o.id, unit: o.unit }, value })
    } else if (o.id === 'smokescreen') options.push({ choice: { option: o.id, unit: o.unit }, value: forecast(g, state.pending.resume.attack).damage * worth(unit) * 0.33 })
    else if (o.id === 'shadowVeil') options.push({ choice: { option: o.id, unit: o.unit }, value: forecast(g, state.pending.resume.attack).damage * worth(unit) * 0.5 - 5 })
    else if (o.id === 'medic') options.push({ choice: { option: o.id, unit: o.unit }, value: p.hurt * worth(unit) * 0.5 + 2 })
    else if (o.id === 'selflessBurden') { const f = brawl(ctx, unit, by); options.push({ choice: { option: o.id, unit: o.unit }, value: f.deal.damage * worth(by) * 0.8 - alive(g, unit).length / 6 * worth(unit) * 0.5 - 3 }) }
    else if (o.id === 'heroic') options.push({ choice: { option: o.id, unit: o.unit }, value: (duelOdds(ctx, o.model, state.pending.foes?.[0] || rival(ctx, o.model, p.combat)) - 0.5) * 40 })
    else if (o.id === 'reposition') { const r = sidestep(ctx, unit); if (r) options.push({ choice: { option: o.id, unit: o.unit, moves: r.moves }, value: r.gain * 0.7 }) }
  }
  options.sort((a, b) => b.value - a.value)
  const best = options[0]
  return best && ctx.jitter(best.value) > price(ctx) && next(ctx.dice) < 0.35 + skill.react * 0.65 ? best.choice : {}
}
const rival = (ctx, model, combat) => { const c = ctx.state.combats.find(item => item.id === combat); return c.units.map(id => unitOf(ctx.g, id)).filter(u => u.side === ctx.foe).flatMap(u => standing(ctx.g, u)).find(m => has(m, 'Command') || has(m, 'Sergeant'))?.id }
/** Best short move in answer to an enemy who came close. */
function sidestep(ctx, unit) {
  const { g } = ctx, inches = majority(g, unit, 'I'), plan = planner(g, unit, { max: inches }), c = centroid(alive(g, unit)), now = standingValue(ctx, unit, { still: true })
  let best = null
  const spots = Array.from({ length: 8 }, (_, k) => ({ x: c.x + Math.cos(k * Math.PI / 4) * inches, y: c.y + Math.sin(k * Math.PI / 4) * inches }))
  for (const s of spots) {
    const p = plan.plan(s, { formation: 'keep' })
    if (!p.ok || p.models.every(m => m.len < 0.3)) continue
    const v = pretend(g, p.models, () => standingValue(ctx, unit, { still: true }))
    if (!best || v.value - now.value > best.gain) best = { gain: v.value - now.value, moves: p.moves }
  }
  return best && best.gain > 0 ? best : null
}
/** Rough chance that one champion beats another. */
function duelOdds(ctx, a, b) {
  const { g } = ctx, mine = g.state.models[a], theirs = g.state.models[b]
  if (!mine || !theirs) return 0.5
  const hit = (m, foe) => { const unit = unitOf(g, foe.unit), only = { ...unit, models: [foe.id] }; return Math.max(0.05, ...bladesOf(m).map(w => expectStrike(g, m, w, only).damage)) }
  const mineIn = theirs.w / hit(mine, theirs), theirsIn = mine.w / hit(theirs, mine), lead = (stat(g, mine, 'I') - stat(g, theirs, 'I')) * 0.06
  return clamp(theirsIn / (mineIn + theirsIn) + lead, 0.03, 0.97)
}
function issue(ctx, p) {
  const { g } = ctx
  let best = null
  for (const m of p.options) { const odds = Math.min(...p.foes.map(f => duelOdds(ctx, m, f))); if (!best || odds > best.odds) best = { m, odds } }
  return best.odds + (ctx.mood.aggression - 0.5) * 0.3 > 0.5 ? { model: best.m } : {}
}
function accept(ctx, p) {
  let best = null
  for (const m of p.options) { const odds = duelOdds(ctx, m, p.by); if (!best || odds > best.odds) best = { m, odds } }
  if (best.odds < 0.3 && p.pride) return { pride: true }
  return best.odds > 0.2 ? { model: best.m } : {}
}
/** Try each gambit against random answers on copies of the battle and keep the one that works out best. */
function gambit(ctx, p, original) {
  const { side, foe, skill, dice } = ctx, blade = bestBlade(ctx.g, ctx.state.models[ctx.state.duel.models[side]], unitOf(ctx.g, ctx.state.models[ctx.state.duel.models[foe]].unit)).id
  const slim = { ...original, log: [], actions: [] }
  let best = null
  for (const id of p.options) {
    let total = 0
    for (let n = 0; n < skill.duel; n += 1) {
      const trial = copy(slim)
      trial.rng = Math.floor(next(dice) * 4294967296)
      const mine = trial.duel.models[side], theirs = trial.duel.models[foe], w0 = trial.models[mine].w, w1 = trial.models[theirs].w
      act(trial, { type: 'respond', choice: { gambit: id, blade, bar: 'finish' } })
      for (let guard = 0; guard < 3 && trial.pending?.kind === 'gambit'; guard += 1) act(trial, { type: 'respond', choice: { gambit: trial.pending.options[Math.floor(next(dice) * trial.pending.options.length)] } })
      const dealt = w1 - Math.max(0, trial.models[theirs].w), taken = w0 - Math.max(0, trial.models[mine].w)
      total += dealt - taken * 1.05 + (trial.models[theirs].w <= 0 ? 3 : 0) - (trial.models[mine].w <= 0 ? 3 : 0)
    }
    if (id === 'withdraw') total -= skill.duel * 0.4
    if (!best || total > best.total) best = { id, total }
  }
  return { gambit: best.id, blade, bar: 'finish' }
}
function aftermath(ctx, p) {
  const { g, state } = ctx, unit = unitOf(g, p.unit), ids = p.options.map(o => o.id), c = state.combats.find(item => item.id === p.combat)
  if (p.lost) {
    const foes = c.units.map(id => unitOf(g, id)).filter(u => u.side !== unit.side), net = foes.reduce((n, f) => n + brawl(ctx, unit, f).net, 0)
    if (net < -35 && ids.includes('disengage') && !foes.some(f => majority(g, f, 'I') >= 5)) return { option: 'disengage' }
    return { option: 'hold' }
  }
  const running = (p.resume.fled || []).map(id => unitOf(g, id)).filter(u => u && !u.gone)
  if (ids.includes('pursue')) {
    const near = running.reduce((best, u) => Math.min(best, gapTo(g, alive(g, unit), u)), 99), odds = clamp((majority(g, unit, 'I') + 6 - near + 1) / 6, 0, 1)
    if (odds > 0.45 && running.some(u => brawl(ctx, unit, u).net > 0)) return { option: 'pursue' }
  }
  if (ids.includes('gunDown') && !holding(ctx, unit) && Object.keys(bestWeapons(g, { from: unit.id, to: running[0]?.id, volley: true, snap: true })).length) return { option: 'gunDown' }
  return { option: 'consolidate' }
}
export { STATUSES, FORMATIONS, rule, sees }
