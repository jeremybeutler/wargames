// node --test scripts/risk-rules.test.mjs — the Risk-style battle rules behind docs/previews/risk-battles.html
import test from 'node:test'
import assert from 'node:assert/strict'
import '../docs/previews/risk-rules.js'

const R = globalThis.RiskRules
const near = (actual, expected, slack = 0.0005) => assert.ok(Math.abs(actual - expected) < slack, `${actual} is not ${expected}`)
const odds = (attack, defense, ...sides) => Object.fromEntries(R.clashOdds({ attack, defense }, ...sides).map(([a, d, p]) => [`${a}-${d}`, p]))
const dice = (...faces) => () => faces.shift()

test('one clash matches the published Risk odds', () => {
  const three = odds(3, 2)
  near(three['0-2'], 0.3717); near(three['1-1'], 0.3358); near(three['2-0'], 0.2926)
  near(odds(3, 1)['0-1'], 0.6597)
  near(odds(2, 2)['0-2'], 0.2276); near(odds(2, 2)['2-0'], 0.4483)
  near(odds(1, 1)['0-1'], 0.4167); near(odds(1, 2)['0-1'], 0.2546)
})

test('a battle pressed to the end always has a winner', () => {
  near(R.attackOdds(0, 0, {}, {}, { stop: 'free' }).win, 0.4167)
  const all = R.attackOdds(6, 4, {}, {}, { stop: 'free' })
  near(all.win + all.fell, 1, 1e-9)
})

test('highest meets highest and ties go to the defender', () => {
  const result = R.clash({ attack: 3, defense: 2 }, {}, {}, dice(2, 6, 4, 4, 5))
  assert.deepEqual(result.pairs.map(pair => [pair.attack, pair.defense, pair.attackerWins]), [[6, 5, true], [4, 4, false]])
  assert.deepEqual([result.attack, result.defense, result.broken], [2, 1, false])
})

test('a bonus goes on the highest die only, up to 2', () => {
  assert.deepEqual(R.line([3, 5, 1], 3, 5), [7, 3, 1])
  assert.deepEqual(R.line([3, 5], 2, -1), [4, 3])
})

test('extra dice are rolled and the best are kept', () => {
  assert.deepEqual(R.attackPool(4, { extra: 3 }), { roll: 6, keep: 3 })
  assert.deepEqual(R.attackPool(0, { extra: 1 }), { roll: 2, keep: 2 })
  assert.deepEqual(R.defensePool(5, { extra: 1 }), { roll: 3, keep: 2 })
})

test('a side falls only in a clash it started with no units', () => {
  assert.equal(R.settle({ attack: 3, defense: 1 }, 0, 1).defenderFell, false)
  assert.equal(R.settle({ attack: 3, defense: 0 }, 0, 1).defenderFell, true)
  assert.equal(R.settle({ attack: 0, defense: 2 }, 1, 0).attackerFell, true)
})

test('tolls cost extra but never take the last step, and a probe costs nothing', () => {
  const moonDoor = R.settle({ attack: 1, defense: 2 }, 1, 0, {}, { toll: 1 })
  assert.deepEqual([moonDoor.attack, moonDoor.attackerFell], [0, false])
  assert.equal(R.settle({ attack: 3, defense: 3 }, 0, 2, { toll: 1 }).defense, 0)
  assert.equal(R.settle({ attack: 3, defense: 3 }, 1, 1, { toll: 1 }).defense, 2)
  assert.equal(R.settle({ attack: 0, defense: 2 }, 1, 0, { safe: true }).attackerFell, false)
})

test('an attack ends once a clash goes against it, and every outcome is counted', () => {
  const attack = R.attackOdds(4, 3)
  const stopped = [...attack.ends.values()].reduce((sum, chance) => sum + chance, 0)
  near(attack.win + attack.fell + stopped, 1, 1e-9)
})

test('an attack that takes the Ring-bearer\'s last unit can\'t take their life', () => {
  assert.equal(R.attackOdds(4, 2, {}, { spared: true }).win, 0)
  assert.ok(R.attackOdds(4, 2).win > 0.35)
  // With no units left when the attack begins, they can be killed.
  near(R.attackOdds(4, 0, {}, { spared: true }).win, 0.6597)
})

test('if both sides would fall, only the attacker does', () => {
  const both = R.settle({ attack: 0, defense: 0 }, 1, 1)
  assert.deepEqual([both.attackerFell, both.defenderFell], [true, false])
})

test('odds agree with rolled dice', () => {
  let seed = 7
  const d6 = () => { seed = (seed * 48271) % 2147483647; return seed % 6 + 1 }
  const attackSide = { bonus: 1, extra: 1 }, defenseSide = { bonus: 1, toll: 1 }
  let won = 0
  const games = 40000
  for (let game = 0; game < games; game++) {
    let state = { attack: 4, defense: 3 }
    for (;;) {
      const next = R.clash(state, attackSide, defenseSide, d6)
      if (next.defenderFell) { won++; break }
      if (next.attackerFell || next.broken) break
      state = next
    }
  }
  near(won / games, R.attackOdds(4, 3, attackSide, defenseSide).win, 0.01)
})

test('today: one die per unit, highest total', () => {
  near(R.todayRoll(1, 1), 0.4167)
  const siege = R.todaySiege(3, 2, { attack: {}, defense: {} })
  near(siege.win, 0.864, 0.001)
  assert.ok(siege.turns > 3)
})
