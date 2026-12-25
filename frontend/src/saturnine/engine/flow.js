/**
 * The order of play. Work waits in state.queue as plain { op, ... } records; when a player must decide,
 * state.pending holds the question and the queue pauses. Both are saved, so a battle can stop anywhere.
 */
import { emit } from './core.js'

export const OPS = {}
export const front = (g, ...ops) => { g.state.queue.unshift(...ops) }
export const back = (g, ...ops) => { g.state.queue.push(...ops) }
/** Ask a side to choose. `resume` runs with the answer in `choice`. */
export function ask(g, pending) {
  g.state.pending = { id: (g.state.asked = (g.state.asked || 0) + 1), ...pending }
  emit(g, { t: 'ask', pending: g.state.pending })
}
export function run(g) {
  let guard = 0
  while (!g.state.pending && g.state.queue.length && !g.state.result) {
    if ((guard += 1) > 4000) throw new Error('The battle queue did not settle')
    const op = g.state.queue.shift()
    if (!OPS[op.op]) throw new Error(`Unknown step ${op.op}`)
    OPS[op.op](g, op)
  }
}
/** Can this side still react this turn? */
export const canReact = (g, side) => side !== g.state.active && g.state.sides[side].reactions > 0
export const unitCanReact = (g, unit) => !unit.gone && !unit.combat && !unit.status.stunned && !unit.status.routed && unit.reacted !== g.state.playerTurn
export function spendReaction(g, unit) {
  g.state.sides[unit.side].reactions -= 1
  unit.reacted = g.state.playerTurn
  unit.record.reactions = (unit.record.reactions || 0) + 1
}
