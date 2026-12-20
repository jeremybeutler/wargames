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
