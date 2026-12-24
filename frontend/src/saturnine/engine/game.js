/**
 * The battle itself: every legal action, the order of phases, scoring and the end of the game.
 * act(state, action) changes the state and returns { ok, reason, events }. Player, AI and replays all use it.
 */
import { UNITS } from '../data/units.js'
import { LEGIONS } from '../data/legions.js'
import { STATUSES, STATUS_NAMES, alive, check, clearStatus, closest, emit, fielded, giveStatus, has, hasStatus, isVehicle, isWalker, legionOf, log, majority, modelOf, open, other,
  profile, removeUnit, rollEvent, rule, score, sees, stat, unitCoherent, unitOf, unitRule } from './core.js'
import { OPS, ask, back, canReact, front, run, spendReaction, unitCanReact } from './flow.js'
import { bestWeapons, cannotFire, forecast, gunsAllowed, gunsOf, inflict, removeCasualties, resolveAttack, resolveMorale } from './shooting.js'
import { atEdge, cannotCharge, chargeInfo, fallBack, meleeForecast, queueCombats, gambitChoices, gambitInfo, bladesOf, GAMBITS } from './assault.js'
import { applyMove, cannotMove, checkMove, facing, planner, repositioners } from './moves.js'
import { attach, arrange, detach, inZone, place, zoneOf } from './setup.js'
import { areaAt, roughness, fits } from './terrain.js'
import { inPoly, dist, centroid, bounds } from './geometry.js'
import { d6, next, roll, seedFrom } from './rng.js'
import { cos, sin } from './exact.js'

const DO = {}
const round = v => Math.round(v * 1000) / 1000
/** Paths are stored to a thousandth of an inch so a saved action replays exactly. */
const tidy = action => JSON.parse(JSON.stringify(action, (key, value) => (typeof value === 'number' && !Number.isInteger(value) ? round(value) : value)))

export function act(state, raw) {
  const action = tidy(raw), g = open(state)
  if (!DO[action.type]) return { ok: false, reason: `Unknown action ${action.type}`, events: [] }
  if (state.result) return { ok: false, reason: 'The battle is over.', events: [] }
  if (state.pending && action.type !== 'respond' && action.type !== 'mute') return { ok: false, reason: 'Waiting for a decision.', events: [] }
  const dice = state.rng
  if (action.roll !== undefined) state.rng = seedFrom(`${dice}:${action.roll}`) // at a shared table the server rolls
  const reason = DO[action.type](g, action)
  if (reason) { state.rng = dice; return { ok: false, reason, events: [] } }
  state.actions.push(action)
  run(g)
  if (!state.result && !state.pending) checkWipe(g)
  return { ok: true, reason: '', events: g.events }
}

/** Stop (or start) being asked about one kind of reaction: 'move', 'shoot' or 'arrive'. */
DO.mute = (g, { side, key, on }) => { if (!g.state.sides[side] || !['move', 'shoot', 'arrive'].includes(key)) return 'Nothing to mute.'; g.state.sides[side].mute[key] = Boolean(on) }

// ---------------------------------------------------------------- deployment
function deployCheck(g, unit, spots) {
  if (!unit || unit.gone || unit.joinedTo) return 'No such unit.'
  const models = alive(g, unit)
  if (spots.length !== models.length) return 'Every model must be placed.'
  const zone = zoneOf(g, unit), others = fielded(g).filter(u => u.id !== unit.id).flatMap(u => alive(g, u))
  for (const { id, x, y } of spots) {
    const m = modelOf(g, id), r = profile(m).base
    if (!m || m.unit !== unit.id) return 'That model belongs to another unit.'
    if (!inZone(zone, x, y, r)) return 'Outside your deployment zone.'
    if (!fits(g.t, x, y, r)) return 'Terrain is in the way.'
    if (others.some(o => dist(o.x, o.y, x, y) < r + profile(o).base)) return 'Another unit is in the way.'
  }
  return ''
}
DO.place = (g, { unit: id, spots, f }) => {
  const unit = unitOf(g, id)
  if (g.state.phase !== 'deploy' || unit?.side !== g.state.active) return 'You are not deploying.'
  if (unit.reserve) return 'This unit is in reserve.'
  const bad = deployCheck(g, unit, spots)
  if (bad) return bad
  place(g, unit, spots, f ?? modelOf(g, unit.models[0]).f)
  emit(g, { t: 'placed', unit: id })
}
DO.attach = (g, { unit: id, to }) => {
  const unit = unitOf(g, id), host = unitOf(g, to)
  if (!unit || !unitRule(g, unit, 'joins')) return 'Only characters join squads.'
  if (g.state.phase === 'deploy') {
    if (unit.side !== g.state.active) return 'You are not deploying.'
    if (unit.joinedTo) return 'Already with a squad.'
    const no = cannotJoin(g, unit, host)
    if (no) return no
    const c = centroid(alive(g, host)), spots = arrange(g, unit, c, { allowed: (x, y, r) => inZone(zoneOf(g, unit), x, y, r), reachOut: 5 })
    if (!spots) return 'No room beside that squad.'
    place(g, unit, spots, modelOf(g, host.models[0]).f)
    attach(g, unit, host)
    emit(g, { t: 'placed', unit: host.id }); return
  }
  const no = notNow(g, unit, 'move') || cannotJoin(g, unit, host)
  if (no) return no
  if (closest(g, alive(g, unit), alive(g, host)).d > 2) return 'Move within 2 inches of the squad first.'
  host.turn = { ...host.turn, moved: host.turn.moved || unit.turn.moved, rushed: host.turn.rushed || unit.turn.rushed }
  attach(g, unit, host)
  emit(g, { t: 'joined', unit: id, to })
  log(g, `${unit.name} joins ${host.name}.`, { side: unit.side, unit: to })
}
function cannotJoin(g, unit, host) {
  if (!host || host.gone || host.side !== unit.side || host.reserve) return 'No such squad.'
  if (UNITS[host.type].character || isVehicle(g, host) || isWalker(g, host)) return 'Characters join infantry squads.'
  if (host.models.some(id => modelOf(g, id).home !== host.id && modelOf(g, id).alive && (UNITS[unitOf(g, modelOf(g, id).home).type].role !== 'Command' || UNITS[unit.type].role !== 'Command'))) return 'That squad already has a commander.'
  if (host.combat || host.status.routed) return 'That squad cannot be joined now.'
  return ''
}
DO.detach = (g, { unit: id }) => {
  const unit = unitOf(g, id), host = unitOf(g, unit?.joinedTo)
  if (!host) return 'Not with a squad.'
  if (g.state.phase !== 'deploy') { const no = notNow(g, host, 'move') || (host.turn.moved ? 'The squad has already moved.' : host.combat ? 'Locked in combat.' : ''); if (no) return no } else if (unit.side !== g.state.active) return 'You are not deploying.'
  detach(g, unit)
  emit(g, { t: 'left', unit: id, from: host.id })
}
DO.ready = g => {
  const { state } = g
  if (state.phase !== 'deploy') return 'Deployment is over.'
  state.sides[state.active].ready = true
  if (!state.sides[1 - state.active].ready) { state.active = 1 - state.active; emit(g, { t: 'phase', phase: 'deploy', side: state.active }); return }
  let first = state.mission.first ?? 0
  if (state.mission.seize && d6(state) === 6) { first = 1 - first; log(g, `${LEGIONS[state.sides[first].legion].name} seize the initiative.`, { side: first }) }
  state.firstSide = first
  back(g, { op: 'beginTurn', side: first })
}

// ---------------------------------------------------------------- turns and phases
OPS.beginTurn = (g, { side }) => {
  const { state } = g
  state.active = side; state.playerTurn += 1; state.phase = 'start'; state.sub = ''
  for (const s of [0, 1]) state.sides[s].reactions = s === side ? 0 : state.sides[s].most
  for (const u of Object.values(state.units)) if (u.side === side) u.turn = {}
  state.sides[side].vpAtStart = [state.sides[0].vp, state.sides[1].vp]
  state.nuncio = false
  emit(g, { t: 'turn', turn: state.turn, side })
  log(g, `Turn ${state.turn}. ${state.sides[side].name}.`, { side, mark: 'turn' })
  for (const s of state.mission.story || []) if (s.turn === state.turn && s.side === side && !s.told) { s.told = true; emit(g, { t: 'story', who: s.who, text: s.text }) }
  landStrikes(g, side)
  removeCasualties(g)
  back(g, { op: 'reserves' }, { op: 'enter', phase: 'move' })
}
OPS.reserves = g => {
  const { state } = g
  for (const u of Object.values(state.units)) {
    if (u.side !== state.active || !u.reserve || u.reserve.ready || u.gone || (u.reserve.turn || 1) > state.turn) continue
    if (u.reserve.sure) u.reserve.ready = true
    else { const v = d6(state); u.reserve.ready = v >= 3; rollEvent(g, { kind: 'reserve', title: 'Reserves', why: u.name, side: u.side, unit: u.id, dice: [v], need: 3, ok: [v >= 3] }); log(g, `${u.name} ${v >= 3 ? 'has arrived' : 'is delayed'}.`, { side: u.side, unit: u.id, rolls: [v] }) }
    if (u.reserve.ready) emit(g, { t: 'reserve', unit: u.id })
  }
}
OPS.enter = (g, { phase }) => {
  g.state.phase = phase
  g.state.sub = phase === 'assault' ? 'charge' : ''
  emit(g, { t: 'phase', phase, side: g.state.active })
}
DO.endPhase = g => {
  const { state } = g
  if (state.phase === 'move') back(g, { op: 'rout' }, { op: 'enter', phase: 'shoot' })
  else if (state.phase === 'shoot') back(g, { op: 'morale' }, { op: 'enter', phase: 'assault' })
  else if (state.phase === 'assault') { state.sub = 'fight'; emit(g, { t: 'phase', phase: 'fight', side: state.active }); back(g, { op: 'combats' }) } else return 'Nothing to end.'
}
OPS.morale = g => resolveMorale(g)
OPS.rout = g => {
  for (const unit of fielded(g, g.state.active)) {
    if (!unit.status.routed || unit.combat) continue
    if (!atEdge(g, unit)) fallBack(g, unit)
    if (!atEdge(g, unit)) continue
    if (check(g, unit, 'LD', 'Last stand at the table edge')) { clearStatus(g, unit, 'routed'); giveStatus(g, unit, 'suppressed', 'rallied at the edge') } else removeUnit(g, unit, 'fled')
  }
}
OPS.combats = g => { queueCombats(g); back(g, { op: 'endAssault' }) }
OPS.endAssault = g => {
  for (const unit of fielded(g)) if (unit.burden) {
    unit.burden = false
    const models = alive(g, unit), dice = roll(g.state, models.length)
    rollEvent(g, { kind: 'burden', title: 'Selfless Burden', why: unit.name, side: unit.side, unit: unit.id, dice, need: 2, ok: dice.map(v => v > 1) })
    models.forEach((m, i) => { if (dice[i] === 1) { m.w -= 1; emit(g, { t: 'wounded', model: m.id, w: Math.max(0, m.w), d: 1 }) } })
  }
  for (const m of Object.values(g.state.models)) { if (m.mods) { delete m.mods.WS; delete m.mods.S; delete m.mods.A } m.disgraced = false }
  g.state.duelists = []
  removeCasualties(g)
  OPS.enter(g, { phase: 'end' })
  back(g, { op: 'recover' }, { op: 'victory' }, { op: 'nextTurn' })
}
OPS.recover = g => {
  for (const unit of fielded(g, g.state.active)) for (const status of STATUSES) {
    if (!unit.status[status]) continue
    if (isVehicle(g, unit)) { const v = d6(g.state); rollEvent(g, { kind: 'repair', title: 'Repair', why: unit.name, side: unit.side, unit: unit.id, dice: [v], need: 6, ok: [v === 6] }); if (v === 6) clearStatus(g, unit, status); continue }
    if (check(g, unit, status === 'routed' ? 'LD' : 'CL', `Recover from being ${STATUS_NAMES[status].toLowerCase()}`, { medic: true })) clearStatus(g, unit, status)
  }
}

// ---------------------------------------------------------------- objectives
/** Who holds each objective right now. */
export function control(g) {
  const live = g.state.objectives.filter(o => !o.done), claims = new Map(live.map(o => [o.id, { side: null, contested: false, strength: [0, 0], units: [[], []] }]))
  for (const unit of fielded(g)) {
    if (hasStatus(unit) || unit.combat || isVehicle(g, unit)) continue
    const line = unitRule(g, unit, 'line'), models = alive(g, unit)
    let best = null
    for (const o of live) {
      const n = models.filter(m => dist(m.x, m.y, o.x, o.y) - profile(m).base <= 3).length
      if (n && (!best || n > best.n)) best = { o, n }
    }
    if (!best) continue
    const c = claims.get(best.o.id)
    c.strength[unit.side] += best.n * (1 + line); c.units[unit.side].push(unit.id)
  }
  for (const c of claims.values()) { c.contested = c.strength[0] > 0 && c.strength[1] > 0; c.side = c.strength[0] > c.strength[1] ? 0 : c.strength[1] > c.strength[0] ? 1 : null }
  return claims
}
/** Points an objective is worth to a side with the units now on it. */
export function objectiveValue(g, o, side, units = []) {
  let value = o.vp[side]
  if (!value) return 0
  if (o.kind === 'hold') {
    const held = units.map(id => unitOf(g, id)), lines = held.map(u => unitRule(g, u, 'line'))
    if (held.length && held.every(u => unitRule(g, u, 'supportUnit'))) return Math.min(1, value)
    if (lines.length) value += g.state.mission.noLine ? 0 : Math.max(0, ...lines)
  }
  if (o.fades) value = Math.max(1, value - o.fades * (o.scored || 0))
  return value
}
OPS.victory = g => {
  const { state } = g, side = state.active, s = state.sides[side], claims = control(g)
  const double = state.mission.counter && state.turn === state.mission.turns && s.vpAtStart && s.vpAtStart[side] <= s.vpAtStart[other(side)] / 2 && s.vpAtStart[other(side)] > 0
  for (const o of state.objectives) {
    if (o.done) continue
    const c = claims.get(o.id)
    o.held = c.side
    if (c.side === side && state.mission.enemyHold?.[o.id] && side === 1) score(g, 1, state.mission.enemyHold[o.id], `${o.name} taken`)
    if (c.side !== side || state.turn < (o.from || 1) || (o.only !== undefined && o.only !== side)) continue
    const value = objectiveValue(g, o, side, c.units[side]) * (double ? 2 : 1)
    if (value) { score(g, side, value, `${o.name}${double ? ', counter-offensive' : ''}`); o.scored = (o.scored || 0) + 1; for (const id of c.units[side]) unitOf(g, id).record.held = (unitOf(g, id).record.held || 0) + 1 }
    if (o.kind === 'once') { o.done = side + 1; emit(g, { t: 'objective', id: o.id, side }); log(g, `${o.doneText || `${o.name} is dealt with`}.`, { side, mark: 'vp' }) }
  }
  if (state.mission.strikes?.side === side) aimStrikes(g)
}
OPS.nextTurn = g => {
  const { state } = g, last = state.active !== state.firstSide
  if (last && state.turn >= state.mission.turns) { finish(g, 'time'); return }
  if (last) state.turn += 1
  back(g, { op: 'beginTurn', side: other(state.active) })
}
function finish(g, why) {
  const { state } = g, m = state.mission
  if (m.secondaries?.last) {
    const n = [0, 1].map(side => fielded(g, side).filter(u => !u.status.routed).length)
    if (n[0] !== n[1]) score(g, n[0] > n[1] ? 0 : 1, m.secondaries.last, 'Last Man Standing')
  }
  const [a, b] = state.sides.map(s => s.vp), gone = [0, 1].map(side => why === 'wiped' && !onTable(g, side) && !Object.values(state.units).some(u => u.side === side && u.gone === 'withdrawn'))
  const winner = gone[0] !== gone[1] ? (gone[0] ? 1 : 0) : a === b ? m.tie ?? null : a > b ? 0 : 1
  state.result = { winner, vp: [a, b], why, turn: state.turn }
  state.phase = 'over'; state.queue = []; state.pending = null
  emit(g, { t: 'over', result: state.result })
  log(g, winner === null ? `The battle ends level, ${a} to ${b}.` : `${state.sides[winner].name} win, ${a} to ${b}.`, { side: winner ?? undefined, mark: 'vp' })
}
const onTable = (g, side) => Object.values(g.state.units).some(u => u.side === side && !u.gone && !u.joinedTo && (u.placed || u.reserve))
function checkWipe(g) {
  if (g.state.phase === 'deploy') return
  for (const side of [0, 1]) if (!onTable(g, side)) {
    // The army left holding the field takes what it can still reach.
    finish(g, 'wiped'); return
  }
}
/** Give up the field. */
DO.concede = (g, { side = 0 }) => { const { state } = g; state.result = { winner: other(side), vp: state.sides.map(s => s.vp), why: 'conceded', turn: state.turn }; state.phase = 'over'; state.queue = []; emit(g, { t: 'over', result: state.result }) }

// ---------------------------------------------------------------- bombardment (an original campaign rule)
function aimStrikes(g) {
  const { state } = g, s = state.mission.strikes
  if (state.turn < s.from || state.turn > s.to) return
  const quiet = (s.silencedBy || []).filter(id => { const o = state.objectives.find(item => item.id === id); return o && (o.done || o.held === other(s.side)) }).length
  const foes = fielded(g, other(s.side)).filter(u => !u.combat), marks = []
  for (let i = 0; i < Math.max(0, s.count - quiet); i += 1) {
    const unit = foes[Math.floor(next(state) * foes.length)]
    if (!unit) break
    const c = centroid(alive(g, unit)), a = next(state) * Math.PI * 2, d = 1 + next(state) * 4
    marks.push({ x: round(Math.max(3, Math.min(g.board.w - 3, c.x + cos(a) * d))), y: round(Math.max(3, Math.min(g.board.h - 3, c.y + sin(a) * d))), size: s.size })
  }
  state.strikes = marks
  if (marks.length) { emit(g, { t: 'aim', marks }); log(g, `${s.name}: ${marks.length} shell${marks.length === 1 ? '' : 's'} will fall before the enemy moves again.`, { side: s.side, mark: 'strike' }) }
}
function landStrikes(g, side) {
  const { state } = g, s = state.mission.strikes
  if (!s || s.side !== side || !state.strikes.length) return
  for (const mark of state.strikes) {
    emit(g, { t: 'strikeLands', ...mark })
    let any = false
    for (const unit of fielded(g)) {
      const under = alive(g, unit).filter(m => dist(m.x, m.y, mark.x, mark.y) <= mark.size / 2 + profile(m).base)
      if (!under.length) continue
      any = true
      inflict(g, null, unit, { normal: under.length }, { p: { name: s.name, rules: {}, traits: [] }, s: s.s, ap: s.ap, d: 1 }, { label: s.name, source: mark.model })
      if (unit.side !== side) (state.morale[unit.id] ||= {}).pinned = 0
    }
    if (!any) log(g, `${s.name}: the shell finds empty ground.`, { side })
  }
  state.strikes = []
  resolveMorale(g)
}

// ---------------------------------------------------------------- movement
function notNow(g, unit, phase) {
  if (!unit || unit.gone) return 'No such unit.'
  if (g.state.phase !== phase) return { move: 'Only in the Movement phase.', shoot: 'Only in the Shooting phase.', assault: 'Only in the Assault phase.' }[phase]
  if (unit.side !== g.state.active) return 'Not your unit.'
  if (unit.joinedTo) return 'This character is part of a squad.'
  if (!unit.placed) return 'Not on the battlefield.'
  return ''
}
DO.move = (g, { unit: id, moves, rush }) => {
  const unit = unitOf(g, id), no = notNow(g, unit, 'move') || cannotMove(g, unit, rush)
  if (no) return no
  if (!moves?.some(m => m.path.length > 1)) return 'Choose somewhere to go.'
  const judged = checkMove(g, unit, moves, { rush })
  if (!judged.ok) return judged.reason
  g.state.moved = true
  unit.turn.moved = true
  if (rush) unit.turn.rushed = true
  const risky = moves.filter(m => m.path.length > 1 && roughness(g.t, m.path) === 2).map(m => m.id)
  applyMove(g, unit, moves, rush ? 'rush' : 'move')
  log(g, `${unit.name} ${rush ? 'rushes' : 'moves'}.`, { side: unit.side, unit: id })
  back(g, { op: 'moveEnd', unit: id, risky })
}
OPS.moveEnd = (g, { unit: id, risky }) => {
  const unit = unitOf(g, id)
  if (risky?.length) {
    const dice = roll(g.state, risky.length)
    rollEvent(g, { kind: 'dangerous', title: 'Dangerous terrain', why: unit.name, side: unit.side, unit: id, dice, need: 2, ok: dice.map(v => v > 1) })
    risky.forEach((mid, i) => { if (dice[i] === 1) inflict(g, null, unit, { rend: 1 }, { p: { rules: {}, traits: [], name: 'Dangerous terrain' }, s: 1, ap: 2, d: 1 }, { label: 'Dangerous terrain', cover: false, only: modelOf(g, mid) }) })
    removeCasualties(g)
    if (unit.gone) return
  }
  const foe = other(unit.side), side = g.state.sides[foe]
  if (!canReact(g, foe) || side.mute.move) return
  const able = repositioners(g, unit)
  if (able.length) ask(g, { kind: 'reaction', side: foe, trigger: 'move', by: id, options: able.map(u => ({ id: 'reposition', unit: u.id, name: 'Reposition', text: `Move up to ${majority(g, u, 'I')} inches now.` })), resume: { op: 'reposition', by: id } })
}
OPS.reposition = (g, { choice }) => {
  if (!choice?.option) return
  const unit = unitOf(g, choice.unit)
  spendReaction(g, unit)
  emit(g, { t: 'reaction', unit: unit.id, name: 'Reposition' })
  log(g, `${unit.name} repositions.`, { side: unit.side, unit: unit.id, mark: 'reaction' })
  applyMove(g, unit, choice.moves, 'reposition')
}
DO.arrive = (g, { unit: id, spots, f }) => {
  const unit = unitOf(g, id)
  if (g.state.phase !== 'move' || unit?.side !== g.state.active) return 'Reserves arrive in your Movement phase.'
  if (!unit.reserve?.ready || unit.gone) return 'This unit is not ready.'
  const zone = entryZone(g, unit), foes = fielded(g, other(unit.side)).flatMap(u => alive(g, u)), friends = fielded(g, unit.side).flatMap(u => alive(g, u)), models = alive(g, unit)
  if (spots.length !== models.length) return 'Every model must be placed.'
  for (const { id: mid, x, y } of spots) {
    const m = modelOf(g, mid), r = profile(m).base
    if (m.unit !== id) return 'That model belongs to another unit.'
    if (!inZone(zone, x, y, r)) return 'Outside the entry area.'
    if (!fits(g.t, x, y, r)) return 'Terrain is in the way.'
    if (foes.some(o => dist(o.x, o.y, x, y) < r + profile(o).base + 1)) return 'Within 1 inch of an enemy.'
    if (friends.some(o => dist(o.x, o.y, x, y) < r + profile(o).base)) return 'Another unit is in the way.'
  }
  const via = unit.reserve.via || 'edge'
  unit.reserve = null
  place(g, unit, spots, f ?? (unit.side ? Math.PI / 2 : -Math.PI / 2))
  unit.turn = { moved: true, arrived: true }
  emit(g, { t: 'arrive', unit: id, via })
  log(g, `${unit.name} enters the battle.`, { side: unit.side, unit: id, mark: 'charge' })
  const foe = other(unit.side)
  if (!canReact(g, foe) || g.state.sides[foe].mute.arrive) return
  const able = fielded(g, foe).filter(u => unitCanReact(g, u) && !isVehicle(g, u) && Object.keys(bestWeapons(g, { from: u.id, to: id, reaction: true, snap: true })).length)
  if (able.length) ask(g, { kind: 'reaction', side: foe, trigger: 'arrive', by: id, options: able.map(u => ({ id: 'intercept', unit: u.id, name: 'Intercept', text: 'Fire on the arrivals. Snap shots.' })), resume: { op: 'intercept', by: id } })
}
export function entryZone(g, unit) {
  const m = g.state.mission, named = m.entries?.[unit.reserve?.zone || unit.tag]
  if (named) return named
  const [[ax, ay], [bx, by]] = m.edges[unit.side], horizontal = ay === by, depth = 7
  if (horizontal) { const y0 = ay ? g.board.h - depth : 0; return [[ax, y0], [bx, y0], [bx, y0 + depth], [ax, y0 + depth]] }
  const x0 = ax ? g.board.w - depth : 0
  return [[x0, Math.min(ay, by)], [x0 + depth, Math.min(ay, by)], [x0 + depth, Math.max(ay, by)], [x0, Math.max(ay, by)]]
}
OPS.intercept = (g, { by, choice }) => {
  if (!choice?.option) return
  const unit = unitOf(g, choice.unit), attack = { from: unit.id, to: by, kind: 'intercept', reaction: true, snap: true, snapWhy: 'interception' }
  spendReaction(g, unit)
  emit(g, { t: 'reaction', unit: unit.id, name: 'Intercept' })
  log(g, `${unit.name} intercepts.`, { side: unit.side, unit: unit.id, mark: 'reaction' })
  attack.weapons = bestWeapons(g, attack)
  resolveAttack(g, attack); removeCasualties(g, attack)
}
/** Leave the table through the mission's exit (an original campaign rule). */
export function cannotWithdraw(g, unit) {
  const exit = g.state.mission.exit
  if (!exit || exit.side !== unit.side) return 'There is no way out here.'
  if (unit.combat) return 'Locked in combat.'
  if (unit.status.routed) return 'Routed units cannot board in order.'
  if (g.state.turn < (exit.from || 1)) return `The way out opens on turn ${exit.from}.`
  return alive(g, unit).every(m => inPoly(exit.poly, m.x, m.y)) ? '' : 'Every model must be inside the exit area.'
}
DO.withdraw = (g, { unit: id }) => {
  const unit = unitOf(g, id), no = notNow(g, unit, 'move') || cannotWithdraw(g, unit)
  if (no) return no
  const exit = g.state.mission.exit, riders = unit.models.map(mid => modelOf(g, mid)).filter(m => m.home !== id && m.alive).map(m => unitOf(g, m.home))
  let vp = exit.vp
  for (const r of riders) { r.gone = 'withdrawn'; vp += exit.officer || 0 }
  if (UNITS[unit.type].character) vp += exit.officer || 0
  if (unit.tag && exit.tags?.[unit.tag]) vp += exit.tags[unit.tag]
  score(g, unit.side, vp, `${unit.name} away`)
  log(g, `${unit.name} is away.`, { side: unit.side, unit: id })
  removeUnit(g, unit, 'withdrawn')
}
/** Nuncio-vox: before anything moves, a leader steadies one squad by voice. */
export function cannotNuncio(g, unit) {
  const mine = fielded(g, unit.side).flatMap(u => alive(g, u))
  if (g.state.phase !== 'move' || g.state.moved && Object.values(g.state.units).some(u => u.side === unit.side && u.turn.moved)) return 'Only before any unit moves.'
  if (g.state.nuncio) return 'Already used this turn.'
  if (!STATUSES.some(s => unit.status[s])) return 'This unit is steady.'
  if (!mine.some(m => m.rules?.nuncio)) return 'No nuncio-vox left.'
  if (!mine.some(m => has(m, 'Command'))) return 'No officer left to speak.'
  return ''
}
DO.nuncio = (g, { unit: id }) => {
  const unit = unitOf(g, id), no = notNow(g, unit, 'move') || cannotNuncio(g, unit)
  if (no) return no
  g.state.nuncio = true
  const status = STATUSES.find(s => unit.status[s]), key = status === 'routed' ? 'LD' : 'CL', voices = fielded(g, unit.side).flatMap(u => alive(g, u)).filter(m => has(m, 'Command'))
  const value = Math.max(...voices.map(m => stat(g, m, key)))
  if (check(g, unit, key, 'Orders over the nuncio-vox', { value })) clearStatus(g, unit, status)
}

// ---------------------------------------------------------------- shooting
export function cannotShoot(g, unit) {
  if (unit.combat) return 'Locked in combat.'
  if (unit.turn.rushed) return 'Rushed this turn.'
  if (unit.turn.shot) return 'Already fired this turn.'
  if (!alive(g, unit).some(m => gunsOf(m).length)) return 'No ranged weapons.'
  return ''
}
export function cannotTarget(g, unit, target) {
  if (!target || target.gone || !target.placed || target.joinedTo) return 'No such target.'
  if (target.side === unit.side) return 'That is your own unit.'
  if (target.combat) return 'It is locked in combat.'
  return ''
}
DO.shoot = (g, { unit: id, target, weapons }) => {
  const unit = unitOf(g, id), foe = unitOf(g, target), no = notNow(g, unit, 'shoot') || cannotShoot(g, unit) || cannotTarget(g, unit, foe)
  if (no) return no
  const attack = { from: id, to: target, kind: 'shoot' }
  attack.weapons = weapons || bestWeapons(g, attack)
  let firing = 0
  for (const [mid, picks] of Object.entries(attack.weapons)) {
    const m = modelOf(g, mid)
    if (!m?.alive || m.unit !== id) return 'That model is not in this squad.'
    if (picks.length > gunsAllowed(g, unit, m, picks)) return 'Too many weapons for one model.'
    const left = [...m.arms]
    for (const p of picks) { const i = left.indexOf(p.id); if (i < 0) return `${m.name} does not carry that weapon.`; left.splice(i, 1); if (!cannotFire(g, attack, m, p.id, p.mode)) firing += 1 }
  }
  if (!firing) return 'No weapon can reach that target.'
  unit.turn.shot = target
  emit(g, { t: 'target', unit: id, target })
  log(g, `${unit.name} fires on ${foe.name}.`, { side: unit.side, unit: id, mark: 'shoot' })
  back(g, { op: 'shootAsk', attack })
}
OPS.shootAsk = (g, { attack }) => {
  const foe = unitOf(g, attack.to), side = g.state.sides[foe.side], legion = LEGIONS[side.legion].reaction, options = []
  front(g, { op: 'shootGo', attack })
  if (!canReact(g, foe.side) || !unitCanReact(g, foe)) return
  const answer = { from: foe.id, to: attack.from, kind: 'return', reaction: true }
  if (!isVehicle(g, foe) && Object.keys(bestWeapons(g, answer)).length) options.push({ id: 'returnFire', unit: foe.id, name: 'Return Fire', text: 'Shoot back before your losses are removed.' })
  if (alive(g, foe).some(m => rule(g, m, 'smokescreen'))) options.push({ id: 'smokescreen', unit: foe.id, name: 'Smokescreen', text: 'Shrouded for this attack: ignore each unsaved wound on 5+.' })
  if (legion.trigger === 'shoot' && !side.legionUsed && !isVehicle(g, foe)) {
    if (legion.id !== 'bitterFury' || options.some(o => o.id === 'returnFire')) options.push({ id: legion.id, unit: foe.id, name: legion.name, text: legion.text, legion: true })
  }
  if (!options.length || (side.mute.shoot && !options.some(o => o.legion))) return
  g.state.queue.shift()
  ask(g, { kind: 'reaction', side: foe.side, trigger: 'shoot', by: attack.from, target: foe.id, options, resume: { op: 'shootGo', attack } })
}
OPS.shootGo = (g, { attack, choice }) => {
  const unit = unitOf(g, attack.from), foe = unitOf(g, attack.to), option = choice?.option, side = g.state.sides[foe.side]
  if (option) {
    spendReaction(g, foe)
    const name = { returnFire: 'Return Fire', smokescreen: 'Smokescreen' }[option] || LEGIONS[side.legion].reaction.name
    if (option === LEGIONS[side.legion].reaction.id) side.legionUsed = true
    emit(g, { t: 'reaction', unit: foe.id, name })
    log(g, `${foe.name}: ${name}.`, { side: foe.side, unit: foe.id, mark: 'reaction' })
    if (option === 'smokescreen') attack.shrouded = { [foe.id]: 5 }
    if (option === 'shadowVeil') { slip(g, foe, unit); attack.shrouded = { [foe.id]: 5 } }
  }
  const before = Object.fromEntries(alive(g, foe).map(m => [m.id, m.w]))
  resolveAttack(g, attack)
  if (option === 'returnFire' || option === 'bitterFury') {
    const answer = { from: foe.id, to: unit.id, kind: 'return', reaction: true, ...(option === 'bitterFury' ? { bonusFp: 1, addOverload: 1 } : {}) }
    answer.weapons = bestWeapons(g, answer)
    resolveAttack(g, answer)
  }
  front(g, { op: 'shootEnd', attack })
  const hurt = alive(g, foe).filter(m => m.w < before[m.id]).map(m => m.id), medics = alive(g, foe).filter(m => rule(g, m, 'medic') && m.w > 0)
  if (hurt.length && medics.length && canReact(g, foe.side) && unitCanReact(g, foe)) {
    g.state.queue.shift()
    ask(g, { kind: 'reaction', side: foe.side, trigger: 'medic', by: unit.id, target: foe.id, hurt: hurt.length, options: [{ id: 'medic', unit: foe.id, name: 'Medic!', text: hurt.length === 1 ? 'Roll a die: on 4+ the wound is one less.' : `Roll for each of ${hurt.length} wounded: on 4+ the wound is one less.` }], resume: { op: 'medic', attack, hurt } })
  }
}
OPS.medic = (g, { attack, hurt, choice }) => {
  const foe = unitOf(g, attack.to)
  front(g, { op: 'shootEnd', attack })
  if (!choice?.option) return
  spendReaction(g, foe)
  const dice = roll(g.state, hurt.length)
  emit(g, { t: 'reaction', unit: foe.id, name: 'Medic!' })
  rollEvent(g, { kind: 'medic', title: 'Medic!', why: foe.name, side: foe.side, unit: foe.id, dice, need: 4, ok: dice.map(v => v >= 4) })
  hurt.forEach((id, i) => { if (dice[i] >= 4) { const m = modelOf(g, id); m.w = Math.min(stat(g, m, 'W'), m.w + 1); emit(g, { t: 'healed', model: id, w: Math.max(0, m.w) }) } })
  log(g, `Medic! ${dice.filter(v => v >= 4).length} of ${dice.length} treated in time.`, { side: foe.side, unit: foe.id, rolls: dice, mark: 'reaction' })
}
OPS.shootEnd = (g, { attack }) => { removeCasualties(g, attack, { shooting: true, exempt: attack.from }) }
/** Shadow Veil: step to the best cover in reach. */
function slip(g, unit, from) {
  const inches = majority(g, unit, 'I'), plan = planner(g, unit, { max: inches }), c = centroid(alive(g, unit)), foe = alive(g, from)
  let best = null
  for (let k = 0; k < 12; k += 1) {
    const p = plan.plan({ x: c.x + cos(k / 6 * Math.PI) * inches, y: c.y + sin(k / 6 * Math.PI) * inches }, { formation: 'keep' })
    if (!p.ok) continue
    const value = p.models.reduce((n, m) => n + (areaAt(g.t, m.x, m.y) ? 1 : 0) + (foe.some(f => sees(g, f, { ...modelOf(g, m.id), x: m.x, y: m.y })) ? 0 : 2), 0)
    if (!best || value > best.value) best = { value, moves: p.moves }
  }
  if (best) applyMove(g, unit, best.moves, 'reposition')
}

// ---------------------------------------------------------------- assault
DO.charge = (g, { unit: id, target }) => {
  const unit = unitOf(g, id), foe = unitOf(g, target), no = notNow(g, unit, 'assault') || (g.state.sub !== 'charge' ? 'Charges are over this turn.' : '')
  if (no) return no
  if (!foe || foe.gone || !foe.placed || foe.side === unit.side || foe.joinedTo) return 'No such target.'
  const info = chargeInfo(g, unit, foe)
  if (!info.ok) return info.reason
  back(g, { op: 'chargeDeclare', unit: id, target })
}

// ---------------------------------------------------------------- answers
DO.respond = (g, { choice = {}, side }) => {
  const p = g.state.pending
  if (!p) return 'Nothing to answer.'
  if (side !== undefined && side !== p.side) return 'Not your decision.'
  if (p.kind === 'reaction' && choice.option) {
    const option = p.options.find(o => o.id === choice.option && (choice.unit === undefined || o.unit === choice.unit))
    if (!option) return 'That reaction is not open.'
    choice = { ...choice, unit: option.unit, model: option.model }
    if (option.id === 'reposition') {
      const unit = unitOf(g, option.unit)
      if (!choice.moves?.some(m => m.path.length > 1)) return 'Choose where to move.'
      const judged = checkMove(g, unit, choice.moves, { max: majority(g, unit, 'I') })
      if (!judged.ok) return judged.reason
    }
  }
  if (p.kind === 'aftermath' && !p.options.some(o => o.id === choice.option)) return 'Choose one of the options.'
  if ((p.kind === 'challenge' || p.kind === 'accept') && choice.model && !p.options.includes(choice.model)) return 'That model cannot fight a challenge.'
  if (p.kind === 'gambit' && !p.options.includes(choice.gambit)) return 'That gambit is not open.'
  if (p.kind === 'duelOn') choice = { end: Boolean(choice.end) }
  g.state.pending = null
  front(g, { ...p.resume, choice })
}

/** Play a list of recorded actions onto a fresh copy of a battle. */
export function replay(start, actions) { const state = JSON.parse(JSON.stringify(start)); for (const a of actions) act(state, a); return state }
/** What a unit may do now: each value is '' when allowed or the reason when not. */
export function options(g, unit) {
  const { state } = g, mine = unit.side === state.active && !state.pending
  const phase = p => (state.phase === p ? '' : 'Not in this phase.')
  if (!mine) return { move: 'Not your turn.', rush: 'Not your turn.', shoot: 'Not your turn.', charge: 'Not your turn.' }
  return { move: phase('move') || cannotMove(g, unit), rush: phase('move') || cannotMove(g, unit, true), shoot: phase('shoot') || cannotShoot(g, unit), charge: phase('assault') || (state.sub === 'charge' ? cannotCharge(g, unit) : 'Charges are over.'),
    withdraw: phase('move') || cannotWithdraw(g, unit), nuncio: phase('move') || cannotNuncio(g, unit) }
}
export { arrange, bestWeapons, bladesOf, bounds, chargeInfo, checkMove, facing, forecast, gambitChoices, gambitInfo, GAMBITS, meleeForecast, open, planner, unitCoherent, legionOf }
