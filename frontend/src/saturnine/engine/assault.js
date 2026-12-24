/** The Assault phase: charges, challenges, the fight, and what follows it. */
import { WEAPONS } from '../data/weapons.js'
import { LEGIONS } from '../data/legions.js'
import { alive, anyHeavy, check, closest, emit, fielded, giveStatus, has, hasStatus, isChampion, isVehicle, isWalker, log, majority, modelOf, other,
  profile, removeUnit, rollEvent, rule, score, sees, standing, stat, tacticaOf, touching, gap, unitOf, unitRule } from './core.js'
import { OPS, ask, back, canReact, front, spendReaction, unitCanReact } from './flow.js'
import { atLeast, chargeChance, meleeNeed, setUpInches, woundNeed } from './tables.js'
import { bestSave, bestWeapons, countNow, inflict, removeCasualties, resolveAttack } from './shooting.js'
import { closeIn, driveTo } from './moves.js'
import { d6, roll } from './rng.js'
import { centroid, dist } from './geometry.js'
import { atan2 } from './exact.js'

// ---------------------------------------------------------------- charges
export function cannotCharge(g, unit) {
  if (isVehicle(g, unit) || alive(g, unit).every(m => !profile(m).M)) return 'This unit cannot charge.'
  if (unit.combat) return 'Already locked in combat.'
  if (unit.turn.rushed) return 'Rushed this turn.'
  if (unit.turn.charged) return 'Already charged this turn.'
  if (unit.status.pinned) return 'Pinned units cannot charge.'
  if (unit.status.routed) return 'Routed units cannot charge.'
  return ''
}
const setUp = (g, unit) => (hasStatus(unit) ? 0 : setUpInches(majority(g, unit, 'M') + (anyHeavy(g, unit) ? 0 : majority(g, unit, 'I'))))
/** Distance, dice needed and odds for a charge, or the reason it is not allowed. */
export function chargeInfo(g, unit, target) {
  const reason = cannotCharge(g, unit)
  if (reason) return { ok: false, reason }
  let best = Infinity
  for (const a of alive(g, unit)) for (const b of alive(g, target)) { const d = gap(a, b); if (d < best && sees(g, a, b)) best = d }
  if (best === Infinity) return { ok: false, reason: 'No line of sight.' }
  if (best > 12) return { ok: false, reason: `Too far: ${best.toFixed(1)} of 12 inches.`, gap: best }
  const setup = setUp(g, unit), need = Math.max(0, Math.ceil(best - setup - 0.05))
  return { ok: true, gap: best, setup, need, chance: chargeChance(need), disordered: hasStatus(unit) }
}

OPS.chargeDeclare = (g, { unit: id, target }) => {
  const unit = unitOf(g, id), foe = unitOf(g, target)
  unit.turn.charged = true; unit.turn.moved = true
  const disordered = hasStatus(unit)
  emit(g, { t: 'charge', unit: id, target, disordered })
  log(g, `${unit.name} charges ${foe.name}${disordered ? ' (disordered)' : ''}.`, { side: unit.side, unit: id, mark: 'charge' })
  const side = foe.side, s = g.state.sides[side], legion = LEGIONS[s.legion].reaction
  front(g, { op: 'chargeSetup', unit: id, target, disordered })
  if (canReact(g, side) && unitCanReact(g, foe) && legion.trigger === 'charge' && !s.legionUsed && !isVehicle(g, foe)) {
    ask(g, { kind: 'reaction', side, trigger: 'charge', by: id, target, options: [{ id: legion.id, unit: target, name: legion.name, text: legion.text, legion: true }], resume: { op: 'chargeLegion', unit: id, target } })
  }
}
OPS.chargeLegion = (g, { unit: id, target, choice }) => {
  if (!choice?.option) return
  const foe = unitOf(g, target), s = g.state.sides[foe.side]
  spendReaction(g, foe); s.legionUsed = true
  emit(g, { t: 'reaction', unit: target, name: LEGIONS[s.legion].reaction.name })
  log(g, `${foe.name} answers with ${LEGIONS[s.legion].reaction.name}.`, { side: foe.side, unit: target, mark: 'reaction' })
  if (choice.option === 'selflessBurden') { foe.buffs = { WS: 1, S: 1, A: 1 }; foe.burden = true; for (const m of alive(g, foe)) m.mods = { ...m.mods, WS: 1, S: 1, A: 1 } }
  if (choice.option === 'gorgonSpite') {
    const attack = { from: target, to: id, kind: 'overwatch', reaction: true, full: true, noCover: true, bonusFp: 1, addOverload: 1 }
    attack.weapons = bestWeapons(g, attack)
    resolveAttack(g, attack); removeCasualties(g, attack)
    const op = g.state.queue[0]; op.volleyed = true
  }
}
const over = (g, a, b) => a.gone || b.gone || !standing(g, a).length || !standing(g, b).length
OPS.chargeSetup = (g, op) => {
  const unit = unitOf(g, op.unit), foe = unitOf(g, op.target)
  if (over(g, unit, foe)) return
  if (!op.disordered) {
    const M = m => setUpInches(stat(g, m, 'M') + (has(m, 'Heavy') ? 0 : stat(g, m, 'I')))
    closeIn(g, alive(g, unit), alive(g, foe), M, 'setup')
    if (alive(g, unit).some(m => alive(g, foe).some(n => touching(m, n)))) { front(g, { op: 'chargeDone', unit: op.unit, target: op.target }); return }
    front(g, { op: 'chargeVolley', unit: op.unit, target: op.target, volleyed: op.volleyed }, { op: 'chargeRoll', unit: op.unit, target: op.target })
  } else front(g, { op: 'chargeRoll', unit: op.unit, target: op.target })
}
const volley = (g, from, to, extra = {}) => {
  const attack = { from: from.id, to: to.id, kind: 'volley', volley: true, ...extra }
  attack.weapons = bestWeapons(g, attack)
  if (!Object.keys(attack.weapons).length) return
  resolveAttack(g, attack); removeCasualties(g, attack)
}
OPS.chargeVolley = (g, op) => {
  const unit = unitOf(g, op.unit), foe = unitOf(g, op.target)
  volley(g, unit, foe)
  if (over(g, unit, foe)) return
  front(g, { op: 'chargeAnswer', unit: op.unit, target: op.target, volleyed: op.volleyed })
  if (op.volleyed || foe.combat || !canReact(g, foe.side) || !unitCanReact(g, foe) || isVehicle(g, foe)) return
  const attack = { from: foe.id, to: unit.id, kind: 'overwatch', reaction: true, full: true, noCover: true }
  if (!Object.keys(bestWeapons(g, attack)).length) return
  g.state.queue.shift()
  ask(g, { kind: 'reaction', side: foe.side, trigger: 'overwatch', by: op.unit, target: op.target,
    options: [{ id: 'overwatch', unit: foe.id, name: 'Overwatch', text: 'Fire every weapon at full skill as they come in. No cover saves against it.' }], resume: { op: 'chargeAnswer', unit: op.unit, target: op.target } })
}
OPS.chargeAnswer = (g, { unit: id, target, choice, volleyed }) => {
  const unit = unitOf(g, id), foe = unitOf(g, target)
  if (over(g, unit, foe) || volleyed) return
  if (choice?.option === 'overwatch') {
    spendReaction(g, foe)
    emit(g, { t: 'reaction', unit: target, name: 'Overwatch' })
    log(g, `${foe.name} fires Overwatch.`, { side: foe.side, unit: target, mark: 'reaction' })
    volley(g, foe, unit, { kind: 'overwatch', reaction: true, full: true, noCover: true })
  } else if (!foe.combat && !foe.status.stunned && !foe.status.routed && !isVehicle(g, foe)) volley(g, foe, unit)
}
OPS.chargeRoll = (g, { unit: id, target }) => {
  const unit = unitOf(g, id), foe = unitOf(g, target)
  if (over(g, unit, foe)) return
  let near = Infinity
  for (const a of alive(g, unit)) for (const b of alive(g, foe)) { const d = gap(a, b); if (d < near && (d < 2 || sees(g, a, b))) near = d }
  if (near === Infinity) near = closest(g, alive(g, unit), alive(g, foe)).d
  const need = Math.max(1, Math.ceil(near - 0.05)), dice = roll(g.state, 2), best = Math.max(...dice), made = best >= need
  rollEvent(g, { kind: 'charge', title: 'Charge', why: `${unit.name} needs ${need} inches`, side: unit.side, unit: id, dice, need, keep: 'highest', pass: made })
  log(g, `Charge roll ${dice.join(' and ')}: ${best} inches of ${need}. ${made ? 'They are in.' : 'They fall short.'}`, { side: unit.side, unit: id, rolls: dice })
  if (made) {
    closeIn(g, alive(g, unit), alive(g, foe), best, 'charge')
    if (alive(g, unit).some(m => alive(g, foe).some(n => touching(m, n)))) { front(g, { op: 'chargeDone', unit: id, target }); return }
    log(g, `${unit.name} cannot reach a way in.`, { side: unit.side, unit: id })
  }
  if (!check(g, unit, 'CL', 'Failed charge', { avoid: true })) giveStatus(g, unit, 'stunned', 'failed charge')
}
OPS.chargeDone = (g, { unit: id, target }) => {
  const unit = unitOf(g, id), foe = unitOf(g, target)
  lock(g, unit, foe)
  unit.turn.struck = true
  unit.record.charges = (unit.record.charges || 0) + 1
  emit(g, { t: 'locked', combat: unit.combat, units: [id, target] })
}
function lock(g, a, b) {
  const combats = g.state.combats
  let c = combats.find(item => item.id === a.combat) || combats.find(item => item.id === b.combat)
  if (!c) { c = { id: `c${(g.state.combatCount = (g.state.combatCount || 0) + 1)}`, units: [] }; combats.push(c) }
  for (const u of [a, b]) {
    if (u.combat && u.combat !== c.id) { const old = combats.find(item => item.id === u.combat); for (const id of old.units) { unitOf(g, id).combat = c.id; if (!c.units.includes(id)) c.units.push(id) } old.units = [] }
    u.combat = c.id
    if (!c.units.includes(u.id)) c.units.push(u.id)
  }
  g.state.combats = combats.filter(item => item.units.length)
}

// ---------------------------------------------------------------- melee maths
const combatOf = (g, id) => g.state.combats.find(c => c.id === id)
const unitsIn = (g, c, side) => c.units.map(id => unitOf(g, id)).filter(u => !u.gone && (side === undefined || u.side === side))
export const bladesOf = model => {
  const list = model.arms.map(id => WEAPONS[id]).filter(w => w.kind === 'melee')
  return list.some(w => !w.rules.detonation) ? list : [...list, WEAPONS.fists]
}
const apply = (base, mod) => (typeof mod === 'object' ? (mod.set ?? base * mod.mult) : base + mod)
export function strikeSpec(g, model, weapon) {
  const slow = hasStatus(unitOf(g, model.unit))
  return { p: weapon, s: apply(stat(g, model, 'S'), weapon.sm), ap: weapon.ap, d: weapon.d, notes: [], attacks: Math.max(1, apply(stat(g, model, 'A'), weapon.am)),
    initiative: slow ? 1 : Math.max(1, stat(g, model, 'I') + weapon.im) }
}
/** Average wounds one model does to a unit in a round with a given weapon. */
export function expectStrike(g, model, weapon, unit, extra = {}) {
  const spec = strikeSpec(g, model, weapon), target = standing(g, unit)
  if (!target.length) return { damage: 0, kills: 0, spec }
  const sample = target.find(m => !has(m, 'Command')) || target[0], vehicle = isVehicle(g, unit), W = stat(g, sample, 'W')
  if (weapon.rules.detonation && !vehicle && stat(g, sample, 'M') > 0) return { damage: 0, kills: 0, spec }
  const attacks = spec.attacks + (extra.attacks || 0), need = meleeNeed(stat(g, model, 'WS') + (extra.ws || 0), vehicle ? 1 : majority(g, unit, 'WS'))
  const hit = atLeast(need), crit = weapon.rules.critical ? atLeast(weapon.rules.critical) : 0, rend = weapon.rules.rending ? atLeast(weapon.rules.rending) : 0
  const s = spec.s + (extra.s || 0), d = spec.d + (extra.d || 0)
  if (vehicle) return { damage: attacks * hit * atLeast(Math.max(1, profile(sample).armour[2] - s + (weapon.rules.armourbane ? 0 : 1))) * d, kills: 0, spec, need }
  let w = woundNeed(s, majority(g, unit, 'T'))
  if (tacticaOf(g, unit) === 'endurance' && w && w < 3) w = 3
  const pw = w ? atLeast(w) : 0, breach = weapon.rules.breaching ? Math.min(pw, atLeast(weapon.rules.breaching)) : 0
  const fail = ap => 1 - atLeast(bestSave(g, sample, { ap, melee: true })?.need || 7)
  const auto = Math.max(crit, rend)
  const damage = attacks * ((hit - auto) * ((pw - breach) * fail(spec.ap) + breach * fail(2)) * Math.min(d, W) + auto * fail(spec.ap) * Math.min(d + (crit ? 1 : 0), W))
  return { damage, kills: damage / W, spec, need, wound: w }
}
export function bestBlade(g, model, unit) {
  const list = bladesOf(model)
  const slowest = 1
  return list.reduce((best, w) => {
    const e = expectStrike(g, model, w, unit), value = e.damage * (1 + Math.max(0, e.spec.initiative - slowest) * 0.05)
    return !best || value > best.value ? { weapon: w, value } : best
  }, null).weapon
}
/** Average outcome of a full round between two units, for previews and the AI. */
export function meleeForecast(g, unit, foe) {
  const strike = (from, to) => standing(g, from).reduce((sum, m) => { const e = expectStrike(g, m, bestBlade(g, m, to), to); return { damage: sum.damage + e.damage, kills: sum.kills + e.kills } }, { damage: 0, kills: 0 })
  const a = strike(unit, foe), b = strike(foe, unit)
  const first = Math.max(...standing(g, unit).map(m => strikeSpec(g, m, bestBlade(g, m, foe)).initiative)), second = Math.max(...standing(g, foe).map(m => strikeSpec(g, m, bestBlade(g, m, unit)).initiative))
  const na = standing(g, unit).length, nb = standing(g, foe).length
  if (first > second) { const left = Math.max(0, 1 - a.kills / nb); b.damage *= left; b.kills *= left } else if (second > first) { const left = Math.max(0, 1 - b.kills / na); a.damage *= left; a.kills *= left }
  a.kills = Math.min(a.kills, nb); b.kills = Math.min(b.kills, na)
  return { deal: a, take: b, first, second }
}

// ---------------------------------------------------------------- challenges
export const GAMBITS = {
  seize: { name: 'Seize the Initiative', text: 'Focus: roll an extra die and drop the lowest.' },
  flurry: { name: 'Flurry of Blows', text: '+D3 attacks, but every hit does 1 damage.' },
  test: { name: 'Test the Foe', text: 'Nothing now. If you live, you have the advantage next round.' },
  guard: { name: 'Guard Up', text: '+1 weapon skill, one attack. +1 to your next Focus if they miss.' },
  taunt: { name: 'Taunt and Bait', text: '-1 weapon skill and attacks. Win the duel for 1 extra combat point.' },
  grandstand: { name: 'Grandstand', text: 'Focus: extra die, drop the highest, no outside support. Gain that support as attacks.' },
  feint: { name: 'Feint and Riposte', text: 'First to choose only. Bars the enemy from their strongest gambit.', first: true },
  withdraw: { name: 'Withdraw', text: 'One attack. If you live, you may end the duel.' },
  finish: { name: 'Finishing Blow', text: 'Focus: extra die, drop the highest. +1 strength and damage.' },
}
export const gambitInfo = (g, side, id) => GAMBITS[id] || (LEGIONS[g.state.sides[side].legion].gambit.id === id ? LEGIONS[g.state.sides[side].legion].gambit : null)
const champions = (g, c, side) => unitsIn(g, c, side).filter(u => !u.status.routed).flatMap(u => standing(g, u)).filter(m => isChampion(g, m))
/** +1 per five engaged friends not suffering a status. */
function support(g, c, side) {
  let n = 0
  for (const u of unitsIn(g, c, side)) { if (hasStatus(u) || isVehicle(g, u)) continue; for (const m of standing(g, u)) if (!g.state.duelists?.includes(m.id) && engaged(g, c, m)) n += isWalker(g, u) ? 5 : 1 }
  return Math.floor(n / 5)
}

OPS.challengeOpen = (g, { combat }) => {
  const c = combatOf(g, combat)
  if (!c) return
  const side = g.state.active, mine = champions(g, c, side), theirs = champions(g, c, other(side))
  if (!mine.length || !theirs.length) return
  ask(g, { kind: 'challenge', side, combat, options: mine.map(m => m.id), foes: theirs.map(m => m.id), resume: { op: 'challengeIssue', combat, side } })
}
OPS.challengeIssue = (g, { combat, side, choice }) => {
  const c = combatOf(g, combat), foe = other(side)
  if (!choice?.model) {
    if (side === g.state.active && canReact(g, foe)) {
      const able = champions(g, c, foe).filter(m => unitOf(g, m.unit).reacted !== g.state.playerTurn && !unitOf(g, m.unit).status.stunned)
      if (able.length) ask(g, { kind: 'reaction', side: foe, trigger: 'challenge', combat, options: able.map(m => ({ id: 'heroic', unit: m.unit, model: m.id, name: 'Heroic Intervention', text: `${m.name} steps forward and forces the challenge they would not make.` })), resume: { op: 'heroic', combat, side: foe } })
    }
    return
  }
  const champ = modelOf(g, choice.model)
  emit(g, { t: 'challenge', stage: 'issued', model: champ.id, combat })
  log(g, `${champ.name} calls out a challenge.`, { side, mark: 'challenge' })
  const options = champions(g, c, foe)
  const pride = LEGIONS[g.state.sides[foe].legion].reaction.id === 'warriorPride' && canReact(g, foe) && options.every(m => stat(g, m, 'WS') > stat(g, champ, 'WS'))
  ask(g, { kind: 'accept', side: foe, combat, by: champ.id, pride, options: options.map(m => m.id), resume: { op: 'challengeAnswer', combat, side: foe, by: champ.id } })
}
OPS.heroic = (g, { combat, side, choice }) => {
  if (!choice?.option) return
  const m = modelOf(g, choice.model || g.state.lastOptions?.[0])
  spendReaction(g, unitOf(g, m.unit))
  emit(g, { t: 'reaction', unit: m.unit, name: 'Heroic Intervention' })
  OPS.challengeIssue(g, { combat, side, choice: { model: m.id } })
}
OPS.challengeAnswer = (g, { combat, side, by, choice }) => {
  const c = combatOf(g, combat)
  if (!choice?.model) {
    if (choice?.pride) { const u = champions(g, c, side)[0]; spendReaction(g, unitOf(g, u.unit)); log(g, `${u.name} does not waste the time. Warrior Pride: no disgrace.`, { side, mark: 'reaction' }); return }
    const shamed = champions(g, c, side).sort((a, b) => stat(g, b, 'WS') - stat(g, a, 'WS'))[0]
    if (shamed) { shamed.disgraced = true; emit(g, { t: 'challenge', stage: 'refused', model: shamed.id }); log(g, `${shamed.name} refuses and is disgraced: weapon skill and leadership halved this phase.`, { side, mark: 'challenge' }) }
    return
  }
  g.state.duelists = [...(g.state.duelists || []), by, choice.model]
  const issuer = other(side)
  g.state.duel = { combat, issuer, models: { [issuer]: by, [side]: choice.model }, round: 1, edge: null, gambits: {}, blades: {}, next: { 0: 0, 1: 0 }, dealt: { 0: 0, 1: 0 }, once: {} }
  emit(g, { t: 'challenge', stage: 'accepted', models: g.state.duel.models, combat })
  log(g, `${modelOf(g, choice.model).name} accepts.`, { side, mark: 'challenge' })
  const a = modelOf(g, by), b = modelOf(g, choice.model)
  a.f = atan2(b.y - a.y, b.x - a.x); b.f = a.f + Math.PI
  front(g, { op: 'duelFace', step: 0 })
}
export function gambitChoices(g, side) {
  const duel = g.state.duel, first = !Object.keys(duel.gambits).length, legion = LEGIONS[g.state.sides[side].legion].gambit
  const list = Object.keys(GAMBITS).filter(id => !(GAMBITS[id].first && !first))
  if (!(['mercilessStrike'].includes(legion.id) && duel.round > 1)) list.push(legion.id)
  return list.filter(id => id !== duel.barred && !Object.values(duel.gambits).includes(id))
}
OPS.duelFace = (g, { step }) => {
  const duel = g.state.duel
  if (!step) { duel.gambits = {}; duel.barred = null; emit(g, { t: 'challenge', stage: 'round', round: duel.round, models: duel.models }) }
  const lead = duel.edge ?? other(g.state.active), side = step ? other(lead) : lead
  const m = modelOf(g, duel.models[side])
  ask(g, { kind: 'gambit', side, options: gambitChoices(g, side), blades: bladesOf(m).filter(w => !w.rules.detonation).map(w => w.id), resume: { op: 'duelPick', side, step } })
}
OPS.duelPick = (g, { side, step, choice }) => {
  const duel = g.state.duel, options = gambitChoices(g, side), id = options.includes(choice?.gambit) ? choice.gambit : 'seize'
  duel.gambits[side] = id
  const m = modelOf(g, duel.models[side]), foe = unitOf(g, modelOf(g, duel.models[other(side)]).unit)
  duel.blades[side] = bladesOf(m).some(w => w.id === choice?.blade) ? choice.blade : bestBlade(g, m, foe).id
  if (id === 'feint') duel.barred = choice?.bar || 'finish'
  emit(g, { t: 'gambit', side, id, name: gambitInfo(g, side, id).name })
  log(g, `${m.name}: ${gambitInfo(g, side, id).name}${id === 'feint' ? `, barring ${GAMBITS[duel.barred]?.name || 'a gambit'}` : ''}.`, { side, mark: 'challenge' })
  front(g, step ? { op: 'duelFocus' } : { op: 'duelFace', step: 1 })
}
OPS.duelFocus = g => {
  const duel = g.state.duel, c = combatOf(g, duel.combat), totals = {}
  let tries = 0
  duel.lent = {}
  do {
    for (const side of [0, 1]) {
      const m = modelOf(g, duel.models[side]), id = duel.gambits[side], spec = strikeSpec(g, m, WEAPONS[duel.blades[side]]), parts = [`initiative ${spec.initiative}`]
      let plus = spec.initiative
      const add = (n, text) => { if (n) { plus += n; parts.push(`${n > 0 ? '+' : ''}${n} ${text}`) } }
      if (has(m, 'Heavy')) add(-1, 'heavy')
      add(-(stat(g, m, 'W') - m.w), 'wounds')
      add(WEAPONS[duel.blades[side]].rules.duellist || 0, 'duellist\'s edge')
      let help = c ? support(g, c, side) : 0
      if (id === 'legionOfOne') help *= 2
      if (duel.gambits[other(side)] === 'legionOfOne') help = Math.min(2, help)
      duel.lent[side] = help
      if (id !== 'grandstand' && id !== 'decapitation') add(help, 'support')
      add(duel.next[side], 'guard')
      if (id === 'dutyIsSacrifice') add(duel.sacrifice?.[side] ?? 2, 'sacrifice')
      const dice = roll(g.state, ['seize', 'grandstand', 'finish'].includes(id) ? 2 : 1), kept = id === 'seize' ? Math.max(...dice) : Math.min(...dice)
      totals[side] = kept + plus
      rollEvent(g, { kind: 'focus', title: 'Focus', why: m.name, side, unit: m.unit, dice, total: totals[side], keep: dice.length > 1 ? (id === 'seize' ? 'highest' : 'lowest') : '', mods: parts })
    }
  } while (totals[0] === totals[1] && (tries += 1) < 8)
  duel.next = { 0: 0, 1: 0 }
  duel.edge = totals[0] === totals[1] ? g.state.active : totals[0] > totals[1] ? 0 : 1
  log(g, `Focus ${totals[0]} against ${totals[1]}: ${modelOf(g, duel.models[duel.edge]).name} has the advantage.`, { side: duel.edge, mark: 'challenge' })
  emit(g, { t: 'challenge', stage: 'focus', edge: duel.edge, totals })
  front(g, { op: 'duelStrike' })
}
OPS.duelStrike = g => {
  const duel = g.state.duel, order = [duel.edge, other(duel.edge)]
  for (const side of order) {
    const m = modelOf(g, duel.models[side]), foe = modelOf(g, duel.models[other(side)])
    if (m.w <= 0 || foe.w <= 0) continue
    const id = duel.gambits[side], their = duel.gambits[other(side)], weapon = WEAPONS[duel.blades[side]], spec = strikeSpec(g, m, weapon)
    let attacks = spec.attacks + (side === duel.edge ? 1 : 0), ws = stat(g, m, 'WS'), foeWs = stat(g, foe, 'WS') + (their === 'guard' ? 1 : 0) - (their === 'taunt' ? 1 : 0)
    if (id === 'flurry') { attacks += Math.ceil(d6(g.state) / 2); spec.d = 1 }
    if (id === 'guard') { ws += 1; attacks = 1 }
    if (id === 'taunt') { ws -= 1; attacks = Math.max(1, attacks - 1) }
    if (id === 'withdraw') attacks = 1
    if (id === 'grandstand') attacks += duel.lent[side]
    if (id === 'finish') { spec.s += 1; spec.d += 1 }
    const before = foe.w, need = meleeNeed(ws, foeWs)
    const strike = n => {
      const dice = roll(g.state, n), critAt = weapon.rules.critical || 7, rendAt = weapon.rules.rending || 7, ok = dice.map(v => v >= need)
      const crit = dice.filter((v, i) => ok[i] && v >= critAt).length, rend = dice.filter((v, i) => ok[i] && v >= rendAt && v < critAt).length, hits = ok.filter(Boolean).length
      emit(g, { t: 'strike', from: m.id, to: foe.id, weapon: weapon.name, look: weapon.look, hits, duel: true })
      rollEvent(g, { kind: 'hit', title: 'Strike', why: `${m.name}: ${weapon.name}`, side, unit: m.unit, dice, need, ok })
      log(g, `${m.name} strikes ${hits} of ${n} with ${weapon.name.toLowerCase()}.`, { side, rolls: dice })
      const result = inflict(g, null, unitOf(g, foe.unit), { normal: hits - crit - rend, crit, rend }, spec, { label: weapon.name, melee: true, only: foe, source: m })
      if (n > hits && their === 'guard') duel.next[other(side)] = 1
      return result
    }
    if (id === 'decapitation' && !duel.once[side]) { duel.once[side] = true; const first = strike(1); if (first.wounds && attacks > 1 && foe.w > 0) strike(attacks - 1) } else strike(attacks)
    duel.dealt[side] += Math.max(0, before - Math.max(0, foe.w))
    if (id === 'mercilessStrike' && foe.w < before && !foe.phaged) { foe.phaged = true; foe.mods = { ...foe.mods, T: (foe.mods?.T || 0) - 1 } }
    if (their === 'dutyIsSacrifice') { const n = duel.sacrifice?.[other(side)] ?? 2; inflict(g, null, unitOf(g, foe.unit), { crit: 0, rend: n }, { p: { rules: {}, traits: [] }, s: 4, ap: 5, d: 1 }, { label: 'Duty is Sacrifice', melee: true, only: foe }) }
    if (foe.w <= 0 && their === 'spitefulDemise') { log(g, `${foe.name} takes his killer with him.`, { side: other(side) }); inflict(g, null, unitOf(g, m.unit), { normal: 1 }, { p: { rules: { breaching: 5 }, traits: [] }, s: 4, ap: 2, d: 2 }, { label: 'Spiteful Demise', melee: true, only: m }) }
  }
  front(g, { op: 'duelGlory' })
}
OPS.duelGlory = (g, { choice }) => {
  const duel = g.state.duel, down = [0, 1].map(side => modelOf(g, duel.models[side]).w <= 0), crp = g.state.crp ||= {}
  const tally = (crp[duel.combat] ||= { 0: [], 1: [] })
  if (!down[0] && !down[1] && duel.round < 6) {
    if (!choice) { ask(g, { kind: 'duelOn', side: duel.edge, canLeave: true, resume: { op: 'duelGlory' } }); return }
    const quit = [0, 1].some(side => duel.gambits[side] === 'withdraw') && choice.end
    if (!choice.end && !quit) {
      duel.round += 1
      const tested = [0, 1].find(side => duel.gambits[side] === 'test')
      if (tested !== undefined) duel.edge = tested
      front(g, { op: 'duelFace', step: 0 }); return
    }
  }
  if (down[0] !== down[1]) {
    const win = down[0] ? 1 : 0, dead = modelOf(g, duel.models[other(win)]), points = profile(dead).W + (has(dead, 'Command') ? 1 : 0) + (duel.gambits[win] === 'taunt' ? 1 : 0)
    tally[win].push([points, `slew ${dead.name}`])
    unitOf(g, modelOf(g, duel.models[win]).home).record.duels = (unitOf(g, modelOf(g, duel.models[win]).home).record.duels || 0) + 1
    log(g, `${modelOf(g, duel.models[win]).name} kills ${dead.name}.`, { side: win, mark: 'challenge' })
    emit(g, { t: 'challenge', stage: 'slain', winner: duel.models[win], loser: dead.id })
  } else if (!down[0] && duel.dealt[0] !== duel.dealt[1]) {
    const win = duel.dealt[0] > duel.dealt[1] ? 0 : 1
    tally[win].push([duel.dealt[win] + (duel.gambits[win] === 'taunt' ? 1 : 0), 'challenge'])
    log(g, `${modelOf(g, duel.models[win]).name} has the better of the duel.`, { side: win, mark: 'challenge' })
    emit(g, { t: 'challenge', stage: 'ended', winner: duel.models[win] })
  } else { log(g, 'The duel ends with nothing settled.', { mark: 'challenge' }); emit(g, { t: 'challenge', stage: 'ended' }) }
  const before = [0, 1].map(side => { const m = modelOf(g, duel.models[side]); return m.w <= 0 ? m.id : null }).filter(Boolean)
  g.state.duel = null
  if (before.length) removeCasualties(g)
}

// ---------------------------------------------------------------- the fight
const foesOf = (g, c, side) => unitsIn(g, c, other(side)).flatMap(u => alive(g, u))
/** In base contact, or within 2 inches of a squadmate who is. */
export function engaged(g, c, model) {
  const foes = foesOf(g, c, model.side)
  if (foes.some(f => touching(model, f))) return true
  return alive(g, unitOf(g, model.unit)).some(m => m !== model && gap(m, model) <= 2 && foes.some(f => touching(m, f)))
}
OPS.fight = (g, { combat }) => {
  const c = combatOf(g, combat)
  if (!c || !unitsIn(g, c, 0).length || !unitsIn(g, c, 1).length) return
  emit(g, { t: 'fight', combat, units: [...c.units] })
  const out = new Set(g.state.duelists || []), plan = []
  for (const u of unitsIn(g, c)) for (const m of standing(g, u)) {
    if (out.has(m.id) || isVehicle(g, u)) continue
    const foe = nearestUnit(g, m, unitsIn(g, c, other(u.side)))
    const blade = bestBlade(g, m, foe)
    plan.push({ m, blade, step: strikeSpec(g, m, blade).initiative })
  }
  const killed = { 0: 0, 1: 0 }
  for (const step of [...new Set(plan.map(p => p.step))].sort((a, b) => b - a)) {
    const now = plan.filter(p => p.step === step && p.m.alive && p.m.w > 0)
    for (const id of new Set(now.map(p => p.m.unit))) {
      const u = unitOf(g, id), foes = foesOf(g, c, u.side)
      if (!foes.length) continue
      const late = now.filter(p => p.m.unit === id && !foes.some(f => touching(p.m, f))).map(p => p.m)
      if (late.length) closeIn(g, late, foes, m => Math.max(1, stat(g, m, 'I')), 'pile')
    }
    const groups = new Map()
    for (const p of now) {
      const foes = unitsIn(g, c, other(p.m.side)).filter(u => standing(g, u).some(m => !out.has(m.id)))
      if (!foes.length || !engaged(g, c, p.m)) continue
      const target = nearestUnit(g, p.m, foes), key = `${p.m.unit}:${p.blade.id}:${stat(g, p.m, 'WS')}:${target.id}`
      if (!groups.has(key)) groups.set(key, { unit: p.m.unit, blade: p.blade, target, models: [] })
      groups.get(key).models.push(p.m)
    }
    for (const group of groups.values()) strikeGroup(g, c, group, step)
    const before = { 0: count(g, c, 0), 1: count(g, c, 1) }
    removeCasualties(g)
    for (const side of [0, 1]) killed[side] += before[other(side)] - count(g, c, other(side))
    if (!unitsIn(g, c, 0).length || !unitsIn(g, c, 1).length) break
  }
  const crp = g.state.crp ||= {}, tally = (crp[combat] ||= { 0: [], 1: [] })
  for (const side of [0, 1]) if (killed[side]) tally[side].push([killed[side], 'models slain'])
  for (const u of unitsIn(g, c)) { const foes = foesOf(g, c, u.side); const idle = standing(g, u).filter(m => !out.has(m.id) && !foes.some(f => touching(m, f))); if (foes.length && idle.length && !isVehicle(g, u)) closeIn(g, idle, foes, m => Math.max(1, stat(g, m, 'I')), 'pile') }
}
const count = (g, c, side) => c.units.map(id => unitOf(g, id)).filter(u => u.side === side).reduce((n, u) => n + alive(g, u).length, 0)
const nearestUnit = (g, m, units) => units.reduce((best, u) => { const d = closest(g, [m], alive(g, u)).d; return !best || d < best.d ? { u, d } : best }, null).u

function strikeGroup(g, c, { unit: id, blade, target, models }, step) {
  const unit = unitOf(g, id), spec = strikeSpec(g, models[0], blade), vehicle = isVehicle(g, target)
  const outnumbered = blade.rules.reaping && count(g, c, unit.side) < count(g, c, other(unit.side)) ? blade.rules.reaping : 0
  const n = models.reduce((sum, m) => sum + strikeSpec(g, m, blade).attacks + outnumbered, 0)
  const need = meleeNeed(stat(g, models[0], 'WS'), vehicle ? 1 : majority(g, target, 'WS')), dice = roll(g.state, n), ok = dice.map(v => v >= need)
  const critAt = blade.rules.critical || 7, rendAt = blade.rules.rending || 7, hits = ok.filter(Boolean).length
  const crit = dice.filter((v, i) => ok[i] && v >= critAt).length, rend = dice.filter((v, i) => ok[i] && v >= rendAt && v < critAt).length
  emit(g, { t: 'melee', from: id, to: target.id, weapon: blade.name, look: blade.look, models: models.map(m => m.id), hits, step })
  rollEvent(g, { kind: 'hit', title: `Initiative ${step}`, why: `${unit.name}: ${blade.name}`, side: unit.side, unit: id, dice, need, ok, mods: outnumbered ? [`+${outnumbered} attacks each, Reaping Blow`] : [] })
  log(g, `Initiative ${step}. ${unit.name} with ${blade.name.toLowerCase()}: ${hits} of ${n} hit (${need}+).`, { side: unit.side, unit: id, rolls: dice })
  if (!hits) return
  inflict(g, { from: id }, target, { normal: hits - crit - rend, crit, rend }, spec, { label: blade.name, melee: true, source: models[0] })
}

// ---------------------------------------------------------------- resolution and aftermath
OPS.resolution = (g, { combat }) => {
  const c = combatOf(g, combat)
  if (!c) return
  const tally = g.state.crp?.[combat] || { 0: [], 1: [] }
  for (const side of [0, 1]) if (!unitsIn(g, c, side).length && unitsIn(g, c, other(side)).length) {
    log(g, 'The combat is over. No one is left to answer.', { side: other(side), mark: 'combat' })
    emit(g, { t: 'resolution', combat, crp: null, winner: other(side) })
    front(g, { op: 'winners', combat, side: other(side), free: true })
    return
  }
  if (!unitsIn(g, c).length) { dissolve(g, c); return }
  const strength = side => unitsIn(g, c, side).reduce((n, u) => n + (isWalker(g, u) ? stat(g, alive(g, u)[0], 'W') : alive(g, u).length), 0)
  const s = [strength(0), strength(1)]
  if (s[0] !== s[1]) tally[s[0] > s[1] ? 0 : 1].push([1, 'outnumber'])
  for (const u of unitsIn(g, c)) if (alive(g, u).some(m => m.rules?.vexilla)) tally[u.side].push([1, 'vexilla'])
  const sum = side => tally[side].reduce((n, [v]) => n + v, 0), total = [sum(0), sum(1)]
  emit(g, { t: 'resolution', combat, crp: total, parts: tally, winner: total[0] === total[1] ? null : total[0] > total[1] ? 0 : 1 })
  log(g, `Combat result: ${total[0]} to ${total[1]}.`, { mark: 'combat', detail: tally })
  if (total[0] === total[1]) { front(g, { op: 'holdAll', combat }); return }
  const win = total[0] > total[1] ? 0 : 1, lose = other(win), losers = unitsIn(g, c, lose).filter(u => !isVehicle(g, u))
  const lead = [...losers].sort((a, b) => alive(g, b).length - alive(g, a).length)[0]
  if (lead && !losers.every(u => u.status.routed) && !check(g, lead, 'LD', `Lost combat by ${total[win] - total[lose]}`, { mod: total[lose] - total[win] })) for (const u of losers) giveStatus(g, u, 'routed', 'lost combat')
  front(g, ...losers.map(u => ({ op: 'loser', combat, unit: u.id })), { op: 'winners', combat, side: win })
}
OPS.loser = (g, { combat, unit: id, choice }) => {
  const unit = unitOf(g, id)
  if (unit.gone) return
  if (unit.status.routed) { leave(g, unit); fallBack(g, unit); return }
  if (!choice) {
    const options = [{ id: 'hold', name: 'Hold', text: 'Stay and fight on next phase.' }]
    if (!unit.status.pinned) options.push({ id: 'disengage', name: 'Disengage', text: 'Step back in order. If anyone cannot get clear, the unit routs.' })
    options.push({ id: 'fallBack', name: 'Fall back', text: 'Run for your own edge. The unit is routed.' })
    ask(g, { kind: 'aftermath', side: unit.side, unit: id, combat, lost: true, options, resume: { op: 'loser', combat, unit: id } }); return
  }
  if (choice.option === 'fallBack') { giveStatus(g, unit, 'routed', 'fell back'); leave(g, unit); fallBack(g, unit) } else if (choice.option === 'disengage') disengage(g, unit)
  else log(g, `${unit.name} holds.`, { side: unit.side, unit: id })
}
OPS.winners = (g, { combat, side }) => {
  const c = combatOf(g, combat)
  if (!c) return
  const mine = unitsIn(g, c, side)
  if (unitsIn(g, c, other(side)).length) { front(g, { op: 'holdAll', combat }); return }
  const fled = c.fled || []
  front(g, ...mine.map(u => ({ op: 'winner', combat, unit: u.id, fled })), { op: 'dissolve', combat })
}
OPS.winner = (g, { combat, unit: id, fled, choice }) => {
  const unit = unitOf(g, id)
  if (unit.gone || isVehicle(g, unit)) return
  const running = fled.map(f => unitOf(g, f)).filter(u => !u.gone)
  if (!choice) {
    const options = [{ id: 'consolidate', name: 'Consolidate', text: `Move up to ${majority(g, unit, 'I')} inches and set the line.` }]
    const slow = alive(g, unit).some(m => rule(g, m, 'slow'))
    if (running.length && !slow && !unit.status.pinned) options.push({ id: 'pursue', name: 'Pursue', text: `Roll a die and add ${majority(g, unit, 'I')}. Catch them and the fight goes on.` })
    if (running.length) options.push({ id: 'gunDown', name: 'Gun down', text: 'Fire Assault weapons into their backs.' })
    if (options.length === 1) { consolidate(g, unit); return }
    ask(g, { kind: 'aftermath', side: unit.side, unit: id, combat, options, resume: { op: 'winner', combat, unit: id, fled } }); return
  }
  if (choice.option === 'pursue' && running.length) {
    const v = d6(g.state), inches = v + majority(g, unit, 'I'), foes = running.flatMap(u => alive(g, u))
    rollEvent(g, { kind: 'pursue', title: 'Pursue', why: unit.name, side: unit.side, unit: id, dice: [v], total: inches })
    log(g, `${unit.name} pursues ${inches} inches.`, { side: unit.side, unit: id, rolls: [v] })
    leave(g, unit)
    closeIn(g, alive(g, unit), foes, inches, 'pursue')
    const caught = running.find(u => alive(g, u).some(f => alive(g, unit).some(m => touching(m, f))))
    if (caught) { lock(g, unit, caught); log(g, `${caught.name} is run down and must fight on.`, { side: unit.side, mark: 'charge' }) }
  } else if (choice.option === 'gunDown' && running.length) {
    const target = running.reduce((a, b) => (closest(g, alive(g, unit), alive(g, a)).d < closest(g, alive(g, unit), alive(g, b)).d ? a : b))
    log(g, `${unit.name} fires into the retreat.`, { side: unit.side, unit: id })
    volley(g, unit, target, { kind: 'gundown', snap: true })
  } else consolidate(g, unit)
}
OPS.holdAll = (g, { combat }) => {
  const c = combatOf(g, combat)
  if (!c) return
  for (const u of unitsIn(g, c)) {
    const foes = foesOf(g, c, u.side), idle = standing(g, u).filter(m => !foes.some(f => touching(m, f)))
    if (foes.length && idle.length && !isVehicle(g, u)) closeIn(g, idle, foes, m => Math.max(1, stat(g, m, 'I')), 'pile')
  }
  const locked = unitsIn(g, c, 0).some(a => unitsIn(g, c, 1).some(b => alive(g, a).some(m => alive(g, b).some(n => touching(m, n)))))
  if (!locked) dissolve(g, c)
}
OPS.dissolve = (g, { combat }) => { const c = combatOf(g, combat); if (c && (!unitsIn(g, c, 0).length || !unitsIn(g, c, 1).length)) dissolve(g, c) }
function dissolve(g, c) { for (const id of c.units) { const u = unitOf(g, id); if (u.combat === c.id) u.combat = null } g.state.combats = g.state.combats.filter(item => item !== c) }
function leave(g, unit) {
  const c = combatOf(g, unit.combat)
  if (c) { c.units = c.units.filter(id => id !== unit.id); (c.fled ||= []).push(unit.id) }
  unit.combat = null
}
function consolidate(g, unit) {
  const inches = majority(g, unit, 'I'), at = centroid(alive(g, unit))
  const goals = g.state.objectives.filter(o => !o.done).sort((a, b) => dist(a.x, a.y, at.x, at.y) - dist(b.x, b.y, at.x, at.y))
  if (goals[0] && dist(goals[0].x, goals[0].y, at.x, at.y) > 2.5) driveTo(g, unit, m => ({ x: goals[0].x + (m.x - at.x) * 0.6, y: goals[0].y + (m.y - at.y) * 0.6 }), inches, 'consolidate', { clearance: 2, through: false })
  log(g, `${unit.name} consolidates.`, { side: unit.side, unit: unit.id })
}
function disengage(g, unit) {
  const c = combatOf(g, unit.combat), foes = foesOf(g, c, unit.side), from = centroid(foes), inches = majority(g, unit, 'M')
  leave(g, unit)
  driveTo(g, unit, m => { const d = Math.max(0.1, dist(m.x, m.y, from.x, from.y)); return { x: m.x + (m.x - from.x) / d * inches, y: m.y + (m.y - from.y) / d * inches } }, inches, 'disengage', { clearance: 2 })
  const stuck = alive(g, unit).some(m => foes.some(f => gap(m, f) < 2))
  log(g, `${unit.name} disengages${stuck ? ' and is caught in the open' : ''}.`, { side: unit.side, unit: unit.id })
  if (stuck) giveStatus(g, unit, 'routed', 'failed to break off')
}

/** The nearest point of a side's own table edge. */
export function edgePoint(g, side, x, y) {
  const [[ax, ay], [bx, by]] = g.state.mission.edges[side], dx = bx - ax, dy = by - ay
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
  return { x: ax + t * dx, y: ay + t * dy }
}
export function fallBack(g, unit) {
  const v = d6(g.state), inches = v + majority(g, unit, 'I')
  rollEvent(g, { kind: 'rout', title: 'Fall back', why: unit.name, side: unit.side, unit: unit.id, dice: [v], total: inches })
  log(g, `${unit.name} falls back ${inches} inches.`, { side: unit.side, unit: unit.id, rolls: [v], mark: 'status' })
  driveTo(g, unit, m => { const p = edgePoint(g, unit.side, m.x, m.y), r = profile(m).base; return { x: Math.max(r, Math.min(g.board.w - r, p.x)), y: Math.max(r, Math.min(g.board.h - r, p.y)) } }, inches, 'fall')
}
export const atEdge = (g, unit) => alive(g, unit).some(m => { const p = edgePoint(g, unit.side, m.x, m.y); return dist(m.x, m.y, p.x, p.y) <= profile(m).base + 0.6 })

/** Queue every combat for the back half of the Assault phase. */
export function queueCombats(g) {
  g.state.duelists = []; g.state.crp = {}
  for (const c of [...g.state.combats]) back(g, { op: 'challengeOpen', combat: c.id }, { op: 'fight', combat: c.id }, { op: 'resolution', combat: c.id })
}
export { countNow, fielded, removeUnit, score, unitRule }
