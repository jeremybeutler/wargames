/** Hit, wound and distance tables. Every value here was read from the published tables. */
const MELEE = [
  [4, 6, 6, 6, 6, 6, 6, 6, 6, 6], [2, 4, 5, 6, 6, 6, 6, 6, 6, 6], [2, 3, 4, 5, 5, 6, 6, 6, 6, 6], [2, 2, 3, 4, 5, 5, 5, 6, 6, 6],
  [2, 2, 3, 3, 4, 5, 5, 5, 5, 6], [2, 2, 2, 3, 3, 4, 5, 5, 5, 5], [2, 2, 2, 3, 3, 3, 4, 5, 5, 5], [2, 2, 2, 2, 3, 3, 3, 4, 5, 5],
  [2, 2, 2, 2, 3, 3, 3, 3, 4, 5], [2, 2, 2, 2, 2, 3, 3, 3, 3, 4]]
const cap = value => Math.max(1, Math.min(10, value))
/** Lowest D6 that hits in melee. */
export const meleeNeed = (attacker, defender) => MELEE[cap(attacker) - 1][cap(defender) - 1]

/** Lowest D6 that wounds, or 0 when the weapon cannot hurt the target. */
export function woundNeed(strength, toughness) {
  if (strength <= 0) return 0
  if (toughness <= 0) return 1
  const gap = strength - toughness
  if (gap <= -4) return 0
  return Math.max(2, Math.min(6, 4 - gap))
}

/** { need, crit }: need 0 = automatic hit, 7 = cannot hit. crit = natural roll that also wounds with +1 damage. */
export function shootNeed(bs, snap) {
  if (bs <= 0) return { need: 7 }
  if (snap) return { need: bs >= 10 ? 2 : bs >= 8 ? 3 : bs >= 6 ? 4 : bs >= 4 ? 5 : bs >= 2 ? 6 : 7 }
  if (bs >= 10) return { need: 0, crit: 1 }
  if (bs >= 6) return { need: 2, crit: 12 - bs }
  return { need: 7 - bs }
}

/** Set-up move before a charge, from movement plus initiative. */
export const setUpInches = total => (total <= 6 ? 1 : total <= 9 ? 2 : total <= 11 ? 3 : total <= 13 ? 4 : total <= 19 ? 5 : 6)

/** Chance that 2D6 is at or under `target` (double 1 always passes, double 6 always fails). */
export function checkChance(target) {
  let pass = 0
  for (let a = 1; a <= 6; a += 1) for (let b = 1; b <= 6; b += 1) if (a + b === 2 || (a + b < 12 && a + b <= target)) pass += 1
  return pass / 36
}
/** Chance that the higher of two dice is at least `need`. */
export const chargeChance = need => (need <= 1 ? 1 : need > 6 ? 0 : 1 - ((need - 1) / 6) ** 2)
export const atLeast = need => (need <= 1 ? 1 : need > 6 ? 0 : (7 - need) / 6)
