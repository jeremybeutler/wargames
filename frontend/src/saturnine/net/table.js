/**
 * A battle shared by several people. The server keeps one list of orders; every device builds the same battle from
 * the same setup and applies the same list with apply(). So this file decides who may do what, and it has to come to
 * the same answer everywhere: plain data, no clock, no local settings.
 *
 * An entry is { n, by, roll, order }. `by` is the seat that gave it ('' for the server) and `roll` is the server's
 * random value, which becomes the dice. An order its sender had no right to give changes nothing.
 */
import { act } from '../engine/game.js'
import { createBattle } from '../engine/setup.js'
import { seedFrom } from '../engine/rng.js'

const copy = v => JSON.parse(JSON.stringify(v))
/** Every side starts as a person's. `acting` gives the empty ones to the AI, so it never matters who the host's device thought was here. */
export const setOut = setup => { const s = copy(setup); for (const army of s.armies) army.control = 'human'; return createBattle(s) }
export function openTable(setup) { return { state: setOut(setup), people: {}, order: [], owner: {}, done: [], passed: [], yields: [], asked: 0, n: 0, stamps: {}, drift: '' } }

/** The people giving orders for a side now, longest at the table first. None means the AI has it. */
export const commanders = (t, side) => t.order.filter(id => { const p = t.people[id]; return p.side === side && !p.away })
/** Who commands a unit. If its commander has stepped away, the first teammate still here does. */
export function commanderOf(t, id) {
  const unit = t.state.units[id]; if (!unit) return null
  const here = commanders(t, unit.side), own = t.owner[unit.joinedTo || id]
  return here.includes(own) ? own : here[0] || null
}
const unitOfModel = (t, id) => t.state.models[id]?.unit
/** The commanders a decision belongs to: whoever has the squads that could answer. */
function deciders(t) {
  const p = t.state.pending, here = commanders(t, p.side); if (!here.length) return []
  const units = p.kind === 'reaction' ? p.options.map(o => o.unit) : p.kind === 'challenge' || p.kind === 'accept' ? p.options.map(id => unitOfModel(t, id)) : p.kind === 'aftermath' ? [p.unit] : [unitOfModel(t, t.state.duel?.models[p.side])]
  const ids = [...new Set(units.map(id => commanderOf(t, id)).filter(Boolean))]
  return ids.length ? ids : [here[0]]
}
/** Who the battle is waiting for: { side, ids, ai }. */
export function acting(t) {
  const { state } = t; if (state.result) return { side: null, ids: [], ai: false }
  if (state.pending) { const ids = deciders(t); return { side: state.pending.side, ids: ids.filter(id => !t.passed.includes(id)), ai: !ids.length } }
  const here = commanders(t, state.active); return { side: state.active, ids: here.filter(id => !t.done.includes(id)), ai: !here.length }
}

/** Share a side's squads between its commanders by points. The first gets the officers. */
function divide(t) {
  t.owner = {}
  for (const side of [0, 1]) {
    const here = t.order.filter(id => t.people[id].side === side); if (!here.length) continue
    const units = Object.values(t.state.units).filter(u => u.side === side && !u.joinedTo), sum = Object.fromEntries(here.map(id => [id, 0]))
    const riders = u => Object.values(t.state.units).filter(x => x.joinedTo === u.id), worth = u => (u.points || 0) + riders(u).reduce((n, x) => n + (x.points || 0), 0)
    units.sort((a, b) => riders(b).length - riders(a).length || worth(b) - worth(a) || (a.id < b.id ? -1 : 1))
    for (const u of units) { const id = here.reduce((best, x) => (sum[x] < sum[best] ? x : best)); t.owner[u.id] = id; sum[id] += worth(u) }
  }
}

const no = reason => ({ ok: false, reason, events: [] }), fine = (events = []) => ({ ok: true, reason: '', events })
/** Hand one action to the rules, and clear the "I am done" marks when the phase moves on. */
function play(t, action, roll) {
  const { state } = t, was = `${state.playerTurn}${state.phase}${state.sub}${state.active}`, r = act(state, { ...action, roll }); if (!r.ok) return r
  if (`${state.playerTurn}${state.phase}${state.sub}${state.active}` !== was) t.done = []
  if ((state.pending?.id || 0) !== t.asked) { t.asked = state.pending?.id || 0; t.passed = [] }
  return r
}
/** If everybody concerned is finished, move on. */
function settle(t, roll, choice = {}) {
  const { state } = t; if (state.result) return fine()
  if (state.pending) { const ids = deciders(t); return ids.length && ids.every(id => t.passed.includes(id)) ? play(t, { type: 'respond', side: state.pending.side, choice }, roll) : fine() }
  const here = commanders(t, state.active); return here.length && here.every(id => t.done.includes(id)) ? play(t, { type: state.phase === 'deploy' ? 'ready' : 'endPhase' }, roll) : fine()
}

const SERVER = {
  seat(t, { id, name, side, away }, roll) {
    const before = t.people[id], fresh = !before || before.side < 0; if (!before) t.order.push(id)
    if (side < 0) { delete t.people[id]; t.order = t.order.filter(x => x !== id) } else t.people[id] = { id, name, side, away: Boolean(away) }
    // Someone stepping in mid-battle takes over the squads nobody is commanding.
    if (side >= 0 && fresh && Object.keys(t.owner).length + t.state.actions.length) for (const u of Object.values(t.state.units)) if (u.side === side && !t.people[t.owner[u.id]]) t.owner[u.id] = id; else if (u.side === side && t.people[t.owner[u.id]].away) t.owner[u.id] = id
    t.done = t.done.filter(x => t.people[x] && !t.people[x].away); t.passed = t.passed.filter(x => t.people[x] && !t.people[x].away)
    return settle(t, roll)
  },
  divide(t) { divide(t); return fine() },
}
const ORDERS = {
  /** Finished with this phase, or not after all. The phase ends when everyone on the side is finished. */
  done(t, by, { on }, roll) {
    const { state } = t; if (state.pending) return no('Waiting for a decision.'); if (!commanders(t, state.active).includes(by)) return no('Not your turn.')
    t.done = t.done.filter(x => x !== by); if (on !== false) t.done.push(by); return settle(t, roll)
  },
  hand(t, by, { unit, to }) {
    const u = t.state.units[unit]; if (!u || u.gone) return no('No such unit.'); if (commanderOf(t, unit) !== by) return no('That squad is not yours to give.')
    if (!commanders(t, u.side).includes(to)) return no('They are not here to take it.'); t.owner[u.joinedTo || unit] = to; return fine()
  },
  respond(t, by, { choice = {} }, roll) {
    const p = t.state.pending; if (!p) return no('Nothing to answer.'); const ids = deciders(t); if (!ids.includes(by)) return no('Not your decision.')
    const unit = p.kind === 'reaction' && choice.option ? choice.unit ?? p.options.find(o => o.id === choice.option)?.unit : ['challenge', 'accept'].includes(p.kind) && choice.model ? unitOfModel(t, choice.model) : null
    if (unit) { if (commanderOf(t, unit) !== by) return no('That squad is not yours.'); return play(t, { type: 'respond', side: p.side, choice }, roll) }
    if (ids.length < 2) return play(t, { type: 'respond', side: p.side, choice }, roll)
    if (!t.passed.includes(by)) t.passed.push(by); return settle(t, roll, choice) // everyone who could answer has to let it pass
  },
  mute(t, by, { key, on }, roll) { return play(t, { type: 'mute', side: t.people[by].side, key, on }, roll) },
  concede(t, by, order, roll) {
    const { side } = t.people[by]; if (!t.yields.includes(by)) t.yields.push(by)
    return commanders(t, side).every(id => t.yields.includes(id)) ? play(t, { type: 'concede', side }, roll) : fine()
  },
}
const UNIT = ['place', 'attach', 'detach', 'move', 'arrive', 'withdraw', 'nuncio', 'shoot', 'charge']

/** Apply the next entry of the list. Returns { ok, reason, events } like the rules do. */
export function apply(t, { n, by, roll, order }) {
  const { seen, ai, ...action } = order; t.n = n
  if (seen && t.stamps[seen.n] !== undefined && t.stamps[seen.n] !== seen.v) t.drift = by
  let r
  if (!by) r = SERVER[action.type]?.(t, action, roll) || no('Unknown entry.')
  else if (ai) { const now = acting(t); r = now.ai ? play(t, action, roll) : no('Someone is commanding that side.') }
  else if (!t.people[by] || t.people[by].away) r = no('You are not commanding anyone.')
  else if (ORDERS[action.type]) r = ORDERS[action.type](t, by, action, roll)
  else if (UNIT.includes(action.type)) {
    const u = t.state.units[action.unit], host = action.type === 'attach' && t.state.units[action.to]
    r = !u ? no('No such unit.') : commanderOf(t, u.id) !== by || (host && commanderOf(t, host.id) !== by) ? no('That squad is not yours to command.') : play(t, action, roll)
    if (r.ok && t.done.includes(by)) t.done = t.done.filter(x => x !== by) // they had more to do after all
  } else r = no('Unknown order.')
  t.stamps[n] = stamp(t.state); delete t.stamps[n - 60]; return r
}
/** A short fingerprint of the battle, sent with orders so two devices that ever disagree find out at once. */
export function stamp(state) { let s = `${state.rng}|${state.turn}${state.phase}${state.active}${state.pending?.id || ''}`; for (const m of Object.values(state.models)) s += m.alive ? `${m.x},${m.y},${m.w};` : '-'; return seedFrom(s) }
