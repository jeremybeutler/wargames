// Plain-language reading of the war for the person playing: what each choice is for, and why an order is suggested.
// The suggestions themselves (game.hints) come from the server, which knows only what this side can see.
import { DEPOTS, FLEETS, GATES, VEIL_ROUNDS, VESPER, WORLDS, odds } from './data.js'

export const chance = t => odds(t.attackTotal - t.defenceTotal)
export const heldGates = g => GATES.filter(w => g.owner[w] === 0)
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/** The one sentence that matters most: can Vesper be attacked, and what would change that? */
export function siegeState(g) {
  const n = heldGates(g).length, defend = g.side === 1
  if (g.round <= VEIL_ROUNDS) return { tone: 'calm', short: `Shielded until round ${VEIL_ROUNDS + 1}`,
    text: defend ? `A shield protects Vesper until round ${VEIL_ROUNDS + 1}. Use the time to take gates and nearby worlds.` : `A shield protects Vesper until round ${VEIL_ROUNDS + 1}. Take two gates before it falls.` }
  if (n >= 2) return { tone: defend ? 'bad' : 'good', short: 'Open to attack',
    text: defend ? `The enemy holds ${n} gates, so they can attack Vesper. ${n === 2 ? 'Retake one' : `Retake ${n - 1}`} to shut them out.` : `You hold ${n} gates, so your fleets can attack Vesper. Each win puts out a lamp.` }
  return { tone: defend ? 'good' : 'bad', short: 'Safe for now',
    text: defend ? `The enemy holds ${n ? 'only one gate' : 'no gates'}, so Vesper is safe. They need two.` : `You need two gates to attack Vesper. Take ${2 - n} more.` }
}

/** Enemy attacks already planned against this side's worlds. Known only when facing the AI. */
export const threats = g => (g.plans || []).filter(o => o.kind === 'move' && g.owner[o.world] === g.side && g.fleets[o.fleet]?.alive)

const guards = (g, w) => g.fleets.filter(f => f.alive && f.side === g.side && f.world === w).length

/** What a world is worth to a fleet that could go there, in a few words. */
export function reason(g, t) {
  const w = t.world, defend = g.side === 1
  if (!t.attack) {
    const enemy = threats(g).find(o => o.world === w)
    if (enemy) return `${FLEETS[enemy.fleet].name} will attack here`
    if (w === VESPER) return 'Guard the lamps'
    if (GATES.includes(w)) return guards(g, w) ? 'Gate, already guarded' : 'Gate with no fleet on guard'
    return DEPOTS.includes(w) ? 'Supply depot' : 'Your world'
  }
  if (w === VESPER) return 'Win to put out a lamp'
  if (GATES.includes(w)) {
    const n = heldGates(g).length
    if (!defend) return n + 1 >= 2 ? `Gate. You would hold ${n + 1}` : 'Gate. You need two'
    return g.owner[w] === 0 ? `Enemy gate. Leaves them ${n - 1 || 'none'}` : 'Gate. Keep it from the enemy'
  }
  if (g.bounty === w) return 'Bounty: 3 supply and a tactic'
  if (DEPOTS.includes(w)) return 'Supply depot: +2 now, +1 a round'
  return g.owner[w] < 0 ? 'Unclaimed world' : 'Enemy world'
}

/** How far up the list a target belongs: the lamps, then gates, then rewards, then the rest by odds. */
export const weight = (g, t) => (t.world === VESPER ? 400 : GATES.includes(t.world) ? 300 : g.bounty === t.world || DEPOTS.includes(t.world) ? 200 : 100) - (t.attack && chance(t) < 40 ? 250 : 0) + (t.attack ? chance(t) : 0)

export const hintFor = (g, id) => g.hints?.find(o => o.fleet === id && g.fleets[id].mine && !g.fleets[id].done) || null
/** The next suggested order: the first waiting fleet, in the order they are listed. */
export const best = g => g.fleets.map(f => hintFor(g, f.id)).find(Boolean) || null

/** Why the suggested order makes sense, in one sentence. */
export function why(g, o) {
  const w = o.world, f = g.fleets[o.fleet], t = f.targets.find(x => x.world === w), defend = g.side === 1, n = heldGates(g).length
  const raid = threats(g).find(x => x.world === (o.kind === 'muster' || o.kind === 'dig' ? f.world : w))
  if (o.kind === 'attack') {
    if (w === VESPER) return 'A win here puts out a lamp.'
    if (GATES.includes(w)) return !defend ? (n < 2 ? 'You need two gates to attack Vesper.' : 'A spare gate keeps the way to Vesper open.') : g.owner[w] === 0 ? 'Taking this gate back makes Vesper safer.' : 'Take this gate before the enemy does.'
    if (g.bounty === w) return 'Taking it earns 3 supply and a tactic.'
    if (t?.guard >= 0) return `Beating ${FLEETS[t.guard].name} costs it a ship and stops its next attack.`
    return DEPOTS.includes(w) ? 'A supply depot pays you every round.' : defend ? 'It widens your borders.' : 'It brings you closer to Vesper.'
  }
  if (o.kind === 'move') return raid ? `${FLEETS[raid.fleet].name} will attack here.` : w === VESPER ? 'The lamps need a fleet on guard.' : GATES.includes(w) ? 'A gate is worth guarding.' : defend ? 'It is better placed there next turn.' : 'It is closer to the fight there.'
  if (o.kind === 'muster') return f.units <= 3 ? 'This fleet is weak. Rebuild it before it fights.' : 'More ships make every battle easier.'
  return raid ? `${FLEETS[raid.fleet].name} will attack ${WORLDS[f.world].name}. Make it harder to take.` : f.world === VESPER ? 'It makes the lamps harder to reach.' : 'Nothing better is in reach, so hold this world.'
}

/** "Attack Sorrel", for buttons and headings. */
export const say = o => o.kind === 'attack' ? `Attack ${WORLDS[o.world].name}` : o.kind === 'move' ? `Move to ${WORLDS[o.world].name}` : o.kind === 'muster' ? 'Reinforce' : `Fortify ${WORLDS[o.world].name}`
