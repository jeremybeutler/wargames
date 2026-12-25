/**
 * The Risk-style battle rules, for the preview page. The games run Battle.java, which follows the same rules.
 *
 * One clash: the attacker rolls up to 3 dice and the defender up to 2, one per unit (a lone leader or
 * bare walls still roll 1). Extra dice are rolled with the rest and only the best 3 or best 2 are kept.
 * A bonus goes on the highest die. Highest meets highest, then second meets second. Ties go to the
 * defender, and each pair costs its loser 1 unit. A side falls only if it loses a pair in a clash it
 * started with no units; if both would, only the attacker does.
 *
 * A side is { bonus, extra, limit, toll, safe, spared }:
 *   bonus  added to the highest die, capped at 2 either way
 *   extra  dice rolled on top of one per unit
 *   limit  the most dice this side may roll (a probe rolls 1)
 *   toll   units the enemy loses on top when a clash goes this side's way; never takes the last step
 *   safe   this side's losses don't count (a probe)
 *   spared the attack ends when this side's last unit is gone (the Ring-bearer)
 */
(() => {
  const MAX_ATTACK = 3
  const MAX_DEFENSE = 2
  const MAX_BONUS = 2

  const clampBonus = bonus => Math.max(-MAX_BONUS, Math.min(MAX_BONUS, bonus || 0))

  /** How many dice a side rolls, and how many of them it keeps. */
  function pool(units, max, { extra = 0, limit = max } = {}) {
    const roll = Math.min(max, limit, Math.max(1, units)) + extra
    return { roll, keep: Math.min(max, roll) }
  }
  const attackPool = (units, side) => pool(units, MAX_ATTACK, side)
  const defensePool = (units, side) => pool(units, MAX_DEFENSE, side)

  /** Highest first, only the kept dice, with the bonus on the highest. */
  function line(dice, keep, bonus) {
    const kept = [...dice].sort((a, b) => b - a).slice(0, keep)
    kept[0] += clampBonus(bonus)
    return kept
  }

  function compare(attack, defense) {
    const pairs = []
    for (let i = 0; i < Math.min(attack.length, defense.length); i++) {
      pairs.push({ attack: attack[i], defense: defense[i], attackerWins: attack[i] > defense[i] })
    }
    return pairs
  }

  /** What a clash leaves behind, given how many pairs each side lost. */
  function settle(state, attackerPairs, defenderPairs, attackSide = {}, defenseSide = {}) {
    const lose = (units, pairs, toll, safe) => safe ? { units, fell: false }
      : { units: Math.max(0, units - pairs - toll), fell: units === 0 && pairs > 0 }
    const broken = attackerPairs > defenderPairs
    const pushed = defenderPairs > attackerPairs
    const attacker = lose(state.attack, attackerPairs, broken ? (defenseSide.toll || 0) : 0, attackSide.safe)
    const defender = lose(state.defense, defenderPairs, pushed ? (attackSide.toll || 0) : 0, defenseSide.safe)
    if (attacker.fell) defender.fell = false
    const slipped = (attackSide.spared && !attacker.units) || (defenseSide.spared && !defender.units)
    return {
      attack: attacker.units, defense: defender.units,
      attackerFell: attacker.fell, defenderFell: defender.fell,
      attackerLost: state.attack - attacker.units, defenderLost: state.defense - defender.units,
      broken, slipped: Boolean(slipped),
    }
  }

  function clash(state, attackSide, defenseSide, d6) {
    const a = attackPool(state.attack, attackSide)
    const d = defensePool(state.defense, defenseSide)
    const roll = count => Array.from({ length: count }, d6).sort((x, y) => y - x)
    const attackRoll = roll(a.roll), defenseRoll = roll(d.roll)
    const pairs = compare(line(attackRoll, a.keep, attackSide.bonus), line(defenseRoll, d.keep, defenseSide.bonus))
    const won = pairs.filter(pair => pair.attackerWins).length
    return { attackRoll, defenseRoll, attackKeep: a.keep, defenseKeep: d.keep, pairs,
      ...settle(state, pairs.length - won, won, attackSide, defenseSide) }
  }

  // ------------------------------------------------------------------ exact odds

  const lineCache = new Map()
  /** Every line a pool can roll, with its chance. */
  function lines({ roll, keep }, bonus) {
    const key = `${roll}/${keep}/${clampBonus(bonus)}`
    if (lineCache.has(key)) return lineCache.get(key)
    let sorted = new Map([['', 1]])
    for (let die = 0; die < roll; die++) {
      const next = new Map()
      for (const [faces, chance] of sorted) {
        for (let face = 1; face <= 6; face++) {
          const id = (faces + face).split('').sort().reverse().slice(0, keep).join('')
          next.set(id, (next.get(id) || 0) + chance / 6)
        }
      }
      sorted = next
    }
    const all = [...sorted].map(([faces, chance]) => [line([...faces].map(Number), keep, bonus), chance])
    lineCache.set(key, all)
    return all
  }

  /** Chance of each result of one clash: [attacker pairs lost, defender pairs lost, chance]. */
  function clashOdds(state, attackSide = {}, defenseSide = {}) {
    const totals = new Map()
    for (const [attack, p] of lines(attackPool(state.attack, attackSide), attackSide.bonus)) {
      for (const [defense, q] of lines(defensePool(state.defense, defenseSide), defenseSide.bonus)) {
        const pairs = compare(attack, defense)
        const won = pairs.filter(pair => pair.attackerWins).length
        const key = `${pairs.length - won},${won}`
        totals.set(key, (totals.get(key) || 0) + p * q)
      }
    }
    return [...totals].map(([key, chance]) => [...key.split(',').map(Number), chance])
  }

  /**
   * One whole attack, pressed as far as the rules let it go. `stop` is 'broken' (it ends once a clash
   * goes against the attacker) or 'free' (classic Risk). `most` caps the clashes. `ends` maps each
   * "attack,defense" the attack can stop at, with both sides standing, to its chance.
   */
  function attackOdds(attack, defense, attackSide = {}, defenseSide = {}, { stop = 'broken', most = Infinity } = {}) {
    const result = { win: 0, fell: 0, attackerLost: 0, defenderLost: 0, clashes: 0, ends: new Map() }
    const add = (map, key, weight) => map.set(key, (map.get(key) || 0) + weight)
    let live = new Map([[`${attack},${defense}`, 1]])
    for (let no = 1; live.size; no++) {
      const next = new Map()
      for (const [key, chance] of live) {
        const [a, d] = key.split(',').map(Number)
        result.clashes += chance
        for (const [lostA, lostD, p] of clashOdds({ attack: a, defense: d }, attackSide, defenseSide)) {
          const after = settle({ attack: a, defense: d }, lostA, lostD, attackSide, defenseSide)
          const weight = chance * p
          result.attackerLost += weight * after.attackerLost
          result.defenderLost += weight * after.defenderLost
          if (after.defenderFell) result.win += weight
          else if (after.attackerFell) result.fell += weight
          else if (no >= most || after.slipped || (stop === 'broken' && after.broken)) add(result.ends, `${after.attack},${after.defense}`, weight)
          else add(next, `${after.attack},${after.defense}`, weight)
        }
      }
      live = next
    }
    return result
  }

  /** Attacks once a turn until the target or the attacker falls: the chance to take it, and the average turns. */
  function untilDecided(start, play) {
    const memo = new Map()
    const from = (key, first) => {
      if (!first && memo.has(key)) return memo.get(key)
      const [attack, defense] = key.split(',').map(Number)
      const { win, ends } = play(attack, defense, first)
      const total = { win, turns: 1 }
      let same = 0
      for (const [end, chance] of ends) {
        // Only a probe that fails leaves everything as it was.
        if (end === key && !first) { same += chance; continue }
        const later = from(end, false)
        total.win += chance * later.win
        total.turns += chance * later.turns
      }
      total.win /= 1 - same
      total.turns /= 1 - same
      if (!first) memo.set(key, total)
      return total
    }
    return from(start.join(','), true)
  }

  /** The proposed rules, turn after turn. `first` and `later` are { attack, defense, options }. */
  const riskSiege = (attack, defense, first, later = first) => untilDecided([attack, defense], (a, d, isFirst) => {
    const sides = isFirst ? first : later
    return attackOdds(a, d, sides.attack, sides.defense, sides.options)
  })

  // ------------------------------------------------------------------ today's rule, for comparison

  /** One die per unit, `each` added to every die, highest total wins, ties to the defender. */
  function todayRoll(attackDice, defenseDice, attackEach = 0, defenseEach = 0) {
    const totals = count => {
      let sums = [1]
      for (let die = 0; die < count; die++) {
        const next = Array(sums.length + 6).fill(0)
        sums.forEach((chance, sum) => { for (let face = 1; face <= 6; face++) next[sum + face] += chance / 6 })
        sums = next
      }
      return sums
    }
    const defense = totals(defenseDice)
    let win = 0
    totals(attackDice).forEach((p, a) => defense.forEach((q, d) => {
      if (a + attackEach * attackDice > d + defenseEach * defenseDice) win += p * q
    }))
    return win
  }

  /** Today, turn after turn. A side is { each, extra, fewer, toll, safe }. */
  const todaySiege = (attack, defense, first, later = first) => untilDecided([attack, defense], (a, d, isFirst) => {
    const { attack: mine, defense: theirs } = isFirst ? first : later
    const dice = (units, side) => Math.max(1, Math.max(1, units) + (side.extra || 0) - (side.fewer || 0))
    const p = todayRoll(dice(a, mine), dice(d, theirs), mine.each, theirs.each)
    const ends = new Map()
    if (d > 0) ends.set(`${a},${Math.max(0, d - 1 - (mine.toll || 0))}`, p)
    if (mine.safe) ends.set(`${a},${d}`, 1 - p)
    else if (a > 0) ends.set(`${Math.max(0, a - 1 - (theirs.toll || 0))},${d}`, 1 - p)
    return { win: d === 0 ? p : 0, ends }
  })

  globalThis.RiskRules = { MAX_ATTACK, MAX_DEFENSE, MAX_BONUS, attackPool, defensePool, line, compare, settle, clash,
    clashOdds, attackOdds, riskSiege, todayRoll, todaySiege }
})()
