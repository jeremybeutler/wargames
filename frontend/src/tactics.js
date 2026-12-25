/**
 * Battle tactics, for both campaigns (the server's Battle.Tactic is the rule; this mirrors it for
 * the picker and the odds). Each tactic changes one thing about the dice battle.
 */
export const TACTICS = [
  { key: 'assault', label: 'Assault', short: 'No bonus, no extra risk' },
  { key: 'charge', label: 'Charge', short: '+1 a die · lose 1 more if it fails' },
  { key: 'flank', label: 'Flank', short: 'They roll 1 die fewer' },
  { key: 'probe', label: 'Probe', short: '−1 a die · no loss if it fails' },
]

/** The same tactics in a Risk-style battle, where one tactic lasts the whole attack. */
export const RISK_TACTICS = [
  { key: 'assault', label: 'Assault', short: 'No bonus, no extra risk' },
  { key: 'charge', label: 'Charge', short: '+1 on your highest die · a lost clash costs 1 more' },
  { key: 'flank', label: 'Flank', short: '1 extra die, keep your best three' },
  { key: 'probe', label: 'Probe', short: 'One clash with one die · no loss if it fails' },
]

/** What a pressed attack is trying to do (the server's goal for each target). */
const GOALS = { capture: 'to take it', defeat: 'to beat them', scatter: 'to break their army' }

/** "36% to take it": the chance shown on an attack or press button. */
export function chanceLine(goal, odds, tactic = 'assault') {
  const percent = tactic === 'probe' ? odds.hold : odds.win
  return `${percent < 1 ? '<1' : percent}% ${tactic === 'probe' ? 'to land a hit' : GOALS[goal] || GOALS.defeat}`
}

/** "3 dice", or "6 dice, best 3" when extra dice are rolled. */
export function diceLine([rolled, kept]) {
  return rolled > kept ? `${rolled} dice, best ${kept}` : `${rolled} ${rolled === 1 ? 'die' : 'dice'}`
}

/**
 * Follows a game's latest battle, so each clash plays once on each screen. `fresh` gives the first
 * clash this screen hasn't shown, or -1 when there is nothing new.
 */
export function clashTracker() {
  let id = 0
  let count = 0
  const seen = log => { id = log?.id || 0; count = log?.clashes?.length || 0 }
  return {
    seen,
    fresh(log) {
      if (!log?.clashes?.length || log.id < id) return -1
      const from = log.id === id ? count : 0
      if (from >= log.clashes.length) return -1
      seen(log)
      return from
    },
  }
}

/** How far an ally can stand (in % of map width) and still fall on the enemy's flank. */
export const FLANK_REACH = 3

/** Why a tactic can't be used here, or '' if it can. */
export function tacticRefusal(key, { againstWalls = false, allyNear = false } = {}) {
  if (key === 'charge' && againstWalls) return 'Walls break a charge: charge armies, not strongholds.'
  if (key === 'flank' && !allyNear) return 'Needs an ally within reach of the battle.'
  return ''
}

/** The tactic to send: the chosen one when it can be used here, else a plain assault. */
export function usableTactic(key, situation) {
  return tacticRefusal(key, situation) ? 'assault' : key
}

/** Dice and per-die bonus after a tactic, for the odds shown on the attack button. */
export function withTactic(key, { attackMod = 0, defenseDice = 1 }) {
  return {
    attackMod: attackMod + (key === 'charge' ? 1 : key === 'probe' ? -1 : 0),
    defenseDice: key === 'flank' ? Math.max(1, defenseDice - 1) : defenseDice,
  }
}
