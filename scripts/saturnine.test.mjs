// Rules tests for the Saturnine campaign. Run: node --test scripts/saturnine.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
const at = path => import(new URL(`../frontend/src/saturnine/${path}`, import.meta.url))
const { BOARDS, rect } = await at('data/boards.js')
const { UNITS, PROFILES, pointsFor, modelsFor } = await at('data/units.js')
const { WEAPONS, profileOf } = await at('data/weapons.js')
const { CAMPAIGN, CORE, DEPLOYMENTS, coreMission, enemyFor } = await at('data/missions.js')
const T = await at('engine/tables.js'), Terrain = await at('engine/terrain.js'), Core = await at('engine/core.js')
const { createBattle, inZone, arrange } = await at('engine/setup.js'), Game = await at('engine/game.js'), Shoot = await at('engine/shooting.js')
const Assault = await at('engine/assault.js'), Moves = await at('engine/moves.js'), { decide } = await at('ai/brain.js'), Rng = await at('engine/rng.js')

BOARDS.test = { id: 'test', name: 'Test', w: 72, h: 48, hills: [], trenches: [], decor: [], solids: [{ kind: 'wall', x: 36, y: 24, w: 10, d: 1, rot: 0, h: 5, name: 'Wall' }],
  areas: [{ kind: 'ruin', cls: 'medium', poly: rect(10, 20, 20, 28), h: 4, name: 'Ruin' }, { kind: 'rubble', cls: 'light', poly: rect(50, 20, 60, 28), h: 1, name: 'Rubble' }, { kind: 'x', cls: 'heavy', poly: rect(62, 2, 68, 8), h: 5, name: 'Bunker' }, { kind: 'x', cls: 'light', dangerous: true, poly: rect(62, 20, 68, 28), h: 1, name: 'Slag' }] }
const mission = { id: 'test', name: 'Test', board: 'test', turns: 4, first: 0, deploys: 0, zones: [rect(0, 36, 72, 48), rect(0, 0, 72, 12)], edges: [[[0, 48], [72, 48]], [[0, 0], [72, 0]]], objectives: [{ id: 'mid', name: 'Middle', x: 36, y: 30, vp: 3 }], secondaries: {} }
/** A battle with squads put exactly where the test wants them, already in play. */
function battle(a, b, more = {}) {
  const s = createBattle({ mission: { ...mission, ...more.mission }, seed: more.seed ?? 7, reactions: more.reactions ?? 0, armies: [{ legion: more.legions?.[0] || 'ironHands', entries: a.map(([unit, , , size, options, extra]) => ({ unit, size, options, ...extra })) }, { legion: more.legions?.[1] || 'sonsOfHorus', entries: b.map(([unit, , , size, options, extra]) => ({ unit, size, options, ...extra })) }] })
  const g = Game.open(s)
  ;[...a.map((u, i) => [`a${i + 1}`, u]), ...b.map((u, i) => [`b${i + 1}`, u])].forEach(([id, [, x, y]]) => { if (x === undefined || s.units[id].joinedTo) return; const spots = arrange(g, s.units[id], { x, y }, { clearance: 0, reachOut: 6 }); assert.ok(spots, `room for ${id}`); spots.forEach(p => Object.assign(s.models[p.id], { x: p.x, y: p.y })) })
  assert.ok(Game.act(s, { type: 'ready' }).ok); assert.ok(Game.act(s, { type: 'ready' }).ok)
  return s
}
const to = (s, phase) => { for (let i = 0; i < 12 && s.phase !== phase; i += 1) { const r = Game.act(s, s.pending ? { type: 'respond', choice: s.pending.kind === 'aftermath' ? { option: 'hold' } : {} } : { type: 'endPhase' }); assert.ok(r.ok, r.reason) } assert.equal(s.phase, phase) }
const line = (s, id, y, x0) => s.units[id].models.forEach((m, i) => Object.assign(s.models[m], { x: x0 + i * 1.4, y }))
const step = (s, id, dx, dy) => s.units[id].models.filter(m => s.models[m].alive).map(m => ({ id: m, path: [[s.models[m].x, s.models[m].y], [s.models[m].x + dx, s.models[m].y + dy]] }))

test('hit and wound tables match the published ones', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(bs => T.shootNeed(bs, false).need), [6, 5, 4, 3, 2])
  assert.deepEqual([1, 2, 4, 6, 8, 10].map(bs => T.shootNeed(bs, true).need), [7, 6, 5, 4, 3, 2])
  assert.deepEqual([T.shootNeed(6).crit, T.shootNeed(9).crit, T.shootNeed(10).need], [6, 3, 0])
  assert.deepEqual([6, 5, 4, 3, 2, 1, 8].map(s => T.woundNeed(s, 4)), [2, 3, 4, 5, 6, 6, 2])
  assert.equal(T.woundNeed(4, 8), 0)
  assert.deepEqual([T.meleeNeed(4, 4), T.meleeNeed(5, 4), T.meleeNeed(4, 5), T.meleeNeed(4, 3), T.meleeNeed(6, 4), T.meleeNeed(4, 1), T.meleeNeed(1, 10)], [4, 3, 5, 3, 3, 2, 6])
  assert.deepEqual([6, 8, 11, 12, 14, 20].map(T.setUpInches), [1, 2, 3, 4, 5, 6])
})
test('checks pass on a double one, fail on a double six, and otherwise compare with the characteristic', () => {
  assert.equal(T.checkChance(12), 35 / 36); assert.equal(T.checkChance(0), 1 / 36); assert.equal(Math.round(T.checkChance(7) * 36), 21)
  assert.ok(Math.abs(T.chargeChance(6) - 11 / 36) < 1e-9); assert.equal(T.chargeChance(0), 1); assert.equal(T.chargeChance(7), 0)
})
test('dice are fair, seeded and carried in the state', () => {
  const a = { rng: 5 }, b = { rng: 5 }, rolls = Rng.roll(a, 6000)
  assert.deepEqual(rolls, Rng.roll(b, 6000))
  for (let face = 1; face <= 6; face += 1) assert.ok(Math.abs(rolls.filter(v => v === face).length - 1000) < 120)
})
test('every weapon named by a unit or option exists, and points add up', () => {
  for (const unit of Object.values(UNITS)) {
    for (const option of unit.options) for (const c of option.choices || []) assert.ok(!c.id || WEAPONS[c.id], `${unit.id} ${c.id}`)
    for (const m of modelsFor({ unit: unit.id })) { assert.ok(PROFILES[m.profile]); for (const id of m.arms) assert.ok(WEAPONS[id], `${unit.id} ${id}`) }
  }
  assert.equal(pointsFor({ unit: 'tacticalSquad', size: 10 }), 100)
  assert.equal(pointsFor({ unit: 'tacticalSquad', size: 15, options: { vexilla: true, sergeant: 'powerFist' } }), 175)
  assert.equal(pointsFor({ unit: 'saturnineTerminators', size: 4, options: { main: 'twinHeavyDisintegrator' } }), 300)
})
test('measured movement: distance, terrain, enemies, overlap and coherency are all enforced', () => {
  const s = battle([['tacticalSquad', 36, 40, 10]], [['tacticalSquad', 36, 6, 10]]), g = () => Game.open(s), u = s.units.a1
  to(s, 'move')
  assert.equal(Game.act(s, { type: 'move', unit: 'a1', moves: step(s, 'a1', 0, -7.5) }).reason.startsWith('Too far'), true)
  const one = step(s, 'a1', 0, 0); one[0].path[1] = [one[0].path[0][0], one[0].path[0][1] - 5.5]
  assert.match(Game.act(s, { type: 'move', unit: 'a1', moves: one }).reason, /coherency/)
  const same = step(s, 'a1', 0, -2); same[1].path[1] = [...same[0].path[1]]
  assert.match(Game.act(s, { type: 'move', unit: 'a1', moves: same }).reason, /overlap/)
  assert.equal(Game.act(s, { type: 'move', unit: 'b1', moves: step(s, 'b1', 0, 3) }).reason, 'Not your unit.')
  assert.equal(Game.act(s, { type: 'move', unit: 'a1', moves: step(s, 'a1', 0, -7) }).ok, true)
  assert.match(Game.act(s, { type: 'move', unit: 'a1', moves: step(s, 'a1', 0, -1) }).reason, /Already moved/)
  // Within an inch of an enemy.
  line(s, 'b1', 30, 30); u.turn = {}
  line(s, 'a1', 34, 30)
  assert.match(Game.checkMove(g(), u, step(s, 'a1', 0, -2.5)).reason, /1 inch of an enemy/)
  assert.equal(Game.checkMove(g(), u, step(s, 'a1', 0, -1)).ok, true)
})
test('walls block the way, and the planner walks round them inside its allowance', () => {
  const s = battle([['veteranSquad', 36, 27, 5]], [['tacticalSquad', 60, 6, 10]]), g = Game.open(s)
  assert.match(Game.checkMove(g, s.units.a1, step(s, 'a1', 0, -5)).reason, /blocked by terrain/)
  const plan = Game.planner(g, s.units.a1, { rush: true }).plan({ x: 29.5, y: 21.5 })
  assert.equal(plan.ok, true, plan.reason)
  for (const m of plan.models) assert.ok(m.len <= 11.01)
})
test('difficult ground costs 2 inches and dangerous ground is rolled for', () => {
  const s = battle([['veteranSquad', 15, 33, 5], ['veteranSquad', 65, 33, 5]], [['tacticalSquad', 36, 6, 10]]), g = Game.open(s)
  line(s, 'a1', 29.5, 11); assert.match(Game.checkMove(g, s.units.a1, step(s, 'a1', 0, -6)).reason, /difficult ground/)
  assert.equal(Game.checkMove(g, s.units.a1, step(s, 'a1', 0, -4.9)).ok, true)
  line(s, 'a2', 29.5, 62.1); to(s, 'move')
  const r = Game.act(s, { type: 'move', unit: 'a2', moves: step(s, 'a2', 0, -4) })
  assert.ok(r.ok, r.reason); assert.ok(r.events.some(e => e.t === 'roll' && e.kind === 'dangerous' && e.dice.length === 5))
})
test('rush adds initiative, stops shooting and charging, and is closed to Heavy models', () => {
  const s = battle([['tacticalSquad', 30, 42, 10], ['saturnineTerminators', 50, 42, 3]], [['tacticalSquad', 36, 14, 10]])
  to(s, 'move')
  assert.match(Game.act(s, { type: 'move', unit: 'a2', rush: true, moves: step(s, 'a2', 0, -6) }).reason, /Heavy/)
  assert.ok(Game.act(s, { type: 'move', unit: 'a1', rush: true, moves: step(s, 'a1', 0, -10.5) }).ok)
  to(s, 'shoot'); assert.match(Game.act(s, { type: 'shoot', unit: 'a1', target: 'b1' }).reason, /Rushed/)
  to(s, 'assault'); assert.match(Game.act(s, { type: 'charge', unit: 'a1', target: 'b1' }).reason, /Rushed/)
})
test('sight: solids block unless you stand above them, area terrain follows its class', () => {
  const t = Terrain.terrain(BOARDS.test), m = (x, y, h = 1.75) => ({ x, y, r: 0.63, h })
  assert.equal(Terrain.canSee(t, m(36, 28), m(36, 20)), false)
  assert.equal(Terrain.canSee(t, m(44, 28), m(44, 20)), true)
  assert.equal(Terrain.canSee(t, m(15, 32), m(15, 27)), true, 'one inch into medium terrain')
  assert.equal(Terrain.canSee(t, m(15, 32), m(15, 16)), false, 'eight inches through medium terrain')
  assert.equal(Terrain.canSee(t, m(55, 32), m(55, 16)), true, 'light terrain never blocks')
  assert.equal(Terrain.canSee(t, m(65, 12), m(65, 5)), false, 'heavy terrain always blocks')
  const hill = { ...BOARDS.test, id: 'hill', solids: [{ x: 36, y: 24, w: 10, d: 1, h: 3, name: 'Low wall' }], areas: [], hills: [{ x: 36, y: 10, rx: 12, ry: 8, h: 6, edge: 0.3 }] }
  assert.equal(Terrain.canSee(Terrain.terrain(hill), m(36, 14), m(36, 34)), true, 'from the brow of the hill over the wall')
  assert.equal(Terrain.canSee(Terrain.terrain(hill), m(36, 27), m(36, 40)), true)
})
test('weapon range is measured base to base, with a reason when out of reach', () => {
  const s = battle([['tacticalSquad', 10, 44, 10]], [['tacticalSquad', 10, 6, 10]]), g = Game.open(s)
  line(s, 'a1', 44, 24); line(s, 'b1', 18.4, 24)
  const attack = { from: 'a1', to: 'b1', kind: 'shoot' }, m = s.models[s.units.a1.models[0]]
  assert.equal(Shoot.cannotFire(g, attack, m, 'bolter'), 'out of range')
  line(s, 'b1', 18.9, 24); assert.equal(Shoot.cannotFire(g, attack, m, 'bolter'), '')
  assert.equal(Shoot.cannotFire(g, attack, m, 'boltPistol'), 'out of range')
})
test('stationary bonuses: Fury of the Legion for bolters, Heavy for heavy weapons, lost on moving', () => {
  const s = battle([['tacticalSquad', 20, 40, 10], ['heavySquad', 40, 40, 5, { main: 'heavyBolter' }]], [['tacticalSquad', 30, 20, 10]]), g = Game.open(s)
  const fp = (id, gun) => Shoot.shotSpec(g, { from: id, to: 'b1', kind: 'shoot' }, s.models[s.units[id].models[0]], gun, 0).fp
  assert.deepEqual([fp('a1', 'bolter'), fp('a2', 'heavyBolter')], [3, 4])
  s.units.a1.turn.moved = s.units.a2.turn.moved = true
  assert.deepEqual([fp('a1', 'bolter'), fp('a2', 'heavyBolter')], [2, 3])
})
test('saves: armour fails against equal or better AP, invulnerable and cover still work, best one is used', () => {
  const s = battle([['tacticalSquad', 30, 40, 10], ['breacherSquad', 15, 24, 10]], [['tacticalSquad', 30, 12, 10]]), g = Game.open(s)
  const line1 = s.models.a1m2, shield = s.models.a2m2
  assert.deepEqual(Shoot.bestSave(g, line1, { ap: 4 }), { need: 3, kind: 'armour' })
  assert.equal(Shoot.bestSave(g, line1, { ap: 3 }), null)
  assert.equal(Shoot.bestSave(g, line1, { ap: 0 }).need, 3)
  Object.assign(shield, { x: 15, y: 24 }); assert.equal(Shoot.bestSave(g, shield, { ap: 2 }).need, 5)
  Object.assign(line1, { x: 15, y: 24 }); assert.deepEqual(Shoot.bestSave(g, line1, { ap: 2 }), { need: 5, kind: 'cover' })
  assert.equal(Shoot.bestSave(g, line1, { ap: 2, melee: true }), null)
})
test('damage does not carry over, the wounded take the next hit, and leaders fall last', () => {
  const s = battle([['veteranSquad', 30, 40, 5]], [['tacticalSquad', 30, 12, 10]]), g = Game.open(s), spec = { p: { rules: {}, traits: [], name: 'Test' }, s: 10, ap: 1, d: 3, notes: [] }
  const r = Shoot.inflict(g, { from: 'b1', to: 'a1' }, s.units.a1, { rend: 2 }, spec, { label: 'Test' })
  assert.deepEqual([r.unsaved, r.killed, r.damage], [2, 2, 4])
  assert.ok(s.models.a1m1.w > 0)
  Shoot.inflict(g, { from: 'b1', to: 'a1' }, s.units.a1, { rend: 1 }, { ...spec, d: 1 }, { label: 'Test' })
  const hurt = s.units.a1.models.map(id => s.models[id]).find(m => m.w === 1)
  assert.equal(Shoot.nextCasualty(g, s.units.a1), hurt)
})
test('losing a quarter of a squad to one attack forces a panic check, and failure routs it', () => {
  const s = battle([['tacticalSquad', 30, 40, 10]], [['tacticalSquad', 30, 20, 10]]), g = Game.open(s), attack = { from: 'a1', to: 'b1', counts: { b1: 10 } }
  for (const id of ['b1m2', 'b1m3']) s.models[id].w = 0
  Shoot.removeCasualties(g, attack, { shooting: true }); assert.equal(s.morale.b1?.routed, undefined)
  attack.counts = { b1: 8 }; for (const id of ['b1m4', 'b1m5']) s.models[id].w = 0
  Shoot.removeCasualties(g, attack, { shooting: true }); assert.equal(s.morale.b1.routed, 0)
  s.units.b1.models.forEach(id => { s.models[id].mods = { LD: -20 } })
  Shoot.resolveMorale(g); assert.equal(s.units.b1.status.routed, true)
})
test('statuses: pinned cannot move, suppressed fires snap shots, stunned cannot react, routed clears the rest', () => {
  const s = battle([['tacticalSquad', 30, 40, 10]], [['tacticalSquad', 30, 22, 10]], { reactions: 2 }), g = Game.open(s), u = s.units.a1
  Core.giveStatus(g, u, 'pinned'); assert.match(Moves.cannotMove(g, u), /Pinned/); assert.match(Assault.cannotCharge(g, u), /Pinned/)
  Core.giveStatus(g, u, 'suppressed'); assert.equal(Shoot.snapReason(g, { from: 'a1', to: 'b1' }), 'suppressed')
  Core.giveStatus(g, u, 'routed'); assert.deepEqual([u.status.pinned, u.status.suppressed, u.status.routed], [false, false, true])
  u.status = {}; Core.giveStatus(g, s.units.b1, 'stunned'); to(s, 'shoot')
  Game.act(s, { type: 'shoot', unit: 'a1', target: 'b1' }); assert.equal(s.pending, null)
})
test('return fire is offered, costs a point, fires before losses are removed, and never causes checks', () => {
  const s = battle([['tacticalSquad', 30, 40, 10]], [['tacticalSquad', 30, 24, 10]], { reactions: 1, seed: 3 })
  line(s, 'a1', 40, 20); line(s, 'b1', 24, 6); line(s, 'b1', 24, 20); s.units.b1.models.forEach((id, i) => { s.models[id].x = 14 + i * 1.4; s.models[id].y = 30 })
  to(s, 'shoot'); assert.ok(Game.act(s, { type: 'shoot', unit: 'a1', target: 'b1' }).ok)
  assert.equal(s.pending.trigger, 'shoot'); assert.equal(s.pending.side, 1)
  assert.equal(Game.act(s, { type: 'endPhase' }).ok, false)
  assert.equal(Game.act(s, { type: 'respond', side: 0, choice: {} }).reason, 'Not your decision.')
  const r = Game.act(s, { type: 'respond', choice: { option: 'returnFire' } }); assert.ok(r.ok)
  const shots = r.events.filter(e => e.t === 'fire'); assert.deepEqual([shots[0].from, shots[1].from], ['a1', 'b1'])
  assert.equal(shots[1].shooters.length, 10, 'the fallen still shoot'); assert.equal(s.sides[1].reactions, 0); assert.equal(s.morale.a1?.routed, undefined)
})
test('a muted question is not asked', () => {
  const s = battle([['tacticalSquad', 30, 40, 10]], [['tacticalSquad', 30, 24, 10]], { reactions: 1 }); line(s, 'a1', 46, 20); line(s, 'b1', 36, 20); to(s, 'move')
  assert.ok(Game.act(s, { type: 'mute', side: 1, key: 'move', on: true }).ok); assert.ok(Game.act(s, { type: 'move', unit: 'a1', moves: step(s, 'a1', 0, -5) }).ok); assert.equal(s.pending, null)
})
test('repositioning is offered within 12 inches and is held to initiative inches', () => {
  const s = battle([['tacticalSquad', 30, 40, 10]], [['tacticalSquad', 30, 24, 10]], { reactions: 1 })
  line(s, 'a1', 46, 20); line(s, 'b1', 36, 20); to(s, 'move')
  assert.ok(Game.act(s, { type: 'move', unit: 'a1', moves: step(s, 'a1', 0, -5) }).ok); assert.equal(s.pending.trigger, 'move')
  assert.match(Game.act(s, { type: 'respond', choice: { option: 'reposition', moves: step(s, 'b1', 0, -6) } }).reason, /Too far/)
  assert.ok(Game.act(s, { type: 'respond', choice: { option: 'reposition', moves: step(s, 'b1', 0, -4) } }).ok); assert.equal(s.models.b1m1.y, 32)
})
test('charges: 12 inches and sight, set-up move, higher die of two, and a fight that follows', () => {
  const s = battle([['despoilerSquad', 30, 40, 10]], [['tacticalSquad', 30, 24, 10]]), g = Game.open(s)
  line(s, 'a1', 41, 20); line(s, 'b1', 26, 20); assert.match(Game.chargeInfo(g, s.units.a1, s.units.b1).reason, /Too far/)
  line(s, 'b1', 33, 20); const info = Game.chargeInfo(g, s.units.a1, s.units.b1)
  assert.equal(info.setup, 3); assert.equal(info.need, Math.ceil(8 - 2 * PROFILES.legionary.base - 3 - 0.05))
  to(s, 'assault')
  const r = Game.act(s, { type: 'charge', unit: 'a1', target: 'b1' }); assert.ok(r.ok, r.reason)
  const rolled = r.events.find(e => e.t === 'roll' && e.kind === 'charge'); assert.equal(rolled.pass, Math.max(...rolled.dice) >= rolled.need)
  if (rolled.pass) { assert.ok(s.units.a1.combat); const f = Game.act(s, { type: 'endPhase' }); assert.ok(f.events.some(e => e.t === 'melee')); assert.ok(f.events.some(e => e.t === 'resolution')) }
})
test('melee runs in initiative order and slow weapons strike last', () => {
  const s = battle([['despoilerSquad', 30, 40, 10, { sergeant: 'powerFist' }]], [['centurion', 30, 30, 1, { melee: 'charnabalSabre' }]]), g = Game.open(s)
  assert.equal(Assault.strikeSpec(g, s.models.a1m1, WEAPONS.powerFist).initiative, 1); assert.equal(Assault.strikeSpec(g, s.models.b1m1, WEAPONS.charnabalSabre).initiative, 6)
  assert.equal(Assault.strikeSpec(g, s.models.a1m1, WEAPONS.powerFist).s, 8); s.units.b1.status.pinned = true
  assert.equal(Assault.strikeSpec(g, s.models.b1m1, WEAPONS.charnabalSabre).initiative, 1)
})
test('challenges: issue, accept, gambits, focus, glory, and disgrace for refusing', () => {
  const s = battle([['centurion', 30, 34, 1]], [['centurion', 30, 32, 1]], { seed: 11 })
  Object.assign(s.models.a1m1, { x: 30, y: 34 }); Object.assign(s.models.b1m1, { x: 30, y: 31.5 }); to(s, 'assault')
  assert.ok(Game.act(s, { type: 'charge', unit: 'a1', target: 'b1' }).ok); const twin = JSON.parse(JSON.stringify(s))
  Game.act(s, { type: 'endPhase' }); assert.equal(s.pending.kind, 'challenge')
  Game.act(s, { type: 'respond', choice: { model: 'a1m1' } }); assert.equal(s.pending.kind, 'accept'); Game.act(s, { type: 'respond', choice: { model: 'b1m1' } })
  assert.equal(s.pending.kind, 'gambit'); assert.equal(s.pending.side, 1, 'the reactive player picks first in round one'); assert.ok(s.pending.options.includes('feint'))
  Game.act(s, { type: 'respond', choice: { gambit: 'flurry' } }); assert.ok(!s.pending.options.includes('flurry') && !s.pending.options.includes('feint'))
  const r = Game.act(s, { type: 'respond', choice: { gambit: 'seize' } }); assert.equal(r.events.filter(e => e.kind === 'focus').length % 2, 0)
  for (let i = 0; i < 40 && s.phase === 'assault'; i += 1) { const p = s.pending; if (!p) break; Game.act(s, { type: 'respond', choice: p.kind === 'gambit' ? { gambit: p.options[0] } : p.kind === 'duelOn' ? { end: false } : { option: p.options[0].id } }) }
  assert.equal(s.duel, null)
  Game.act(twin, { type: 'endPhase' }); Game.act(twin, { type: 'respond', choice: { model: 'a1m1' } }); const no = Game.act(twin, { type: 'respond', choice: {} })
  assert.ok(no.events.some(e => e.t === 'challenge' && e.stage === 'refused'))
})
test('objectives: strength within 3 inches, Line counts extra, ties and shaken units score nothing', () => {
  const s = battle([['tacticalSquad', 36, 40, 10]], [['veteranSquad', 36, 10, 5]]), g = Game.open(s), o = s.objectives[0]
  line(s, 'a1', 40, 20); line(s, 'b1', 10, 20)
  const near = (id, n, dy) => s.units[id].models.slice(0, n).forEach((m, i) => Object.assign(s.models[m], { x: 34 + i * 1.4, y: 30 + dy }))
  near('a1', 2, 1.5); assert.deepEqual([Game.control(g).get('mid').side, Game.control(g).get('mid').strength[0]], [0, 6])
  near('b1', 3, -1.5); assert.equal(Game.control(g).get('mid').side, null)
  s.units.b1.status.stunned = true; assert.equal(Game.control(g).get('mid').side, 0)
  assert.equal(Game.objectiveValue(g, o, 0, ['a1']), 5); s.mission.noLine = true; assert.equal(Game.objectiveValue(g, o, 0, ['a1']), 3)
  to(s, 'assault'); Game.act(s, { type: 'endPhase' }); assert.equal(s.sides[0].vp, 3)
})
test('a sabotage objective scores once, and the battle ends after its last turn with a winner', () => {
  const s = battle([['tacticalSquad', 36, 40, 10]], [['tacticalSquad', 10, 6, 10]], { mission: { objectives: [{ id: 'gun', name: 'Gun', kind: 'once', only: 0, x: 36, y: 40, vp: [4, 0] }], turns: 2 } })
  for (let i = 0; i < 40 && !s.result; i += 1) Game.act(s, s.pending ? { type: 'respond', choice: {} } : { type: 'endPhase' })
  assert.deepEqual([s.result.winner, s.result.vp, s.result.why, s.result.turn], [0, [4, 0], 'time', 2]); assert.equal(s.objectives[0].done, 1)
  assert.equal(Game.act(s, { type: 'endPhase' }).ok, false)
})
test('destroying the last enemy ends the battle at once', () => {
  const s = battle([['tacticalSquad', 36, 40, 10]], [['centurion', 36, 30, 1]]); to(s, 'shoot'); s.models.b1m1.w = 0
  const g = Game.open(s); Shoot.removeCasualties(g); assert.equal(s.units.b1.gone, 'destroyed'); Game.act(s, { type: 'endPhase' }); assert.equal(s.result.winner, 0)
})
test('characters join and leave squads, lead their checks, and die with them counted', () => {
  const s = battle([['tacticalSquad', 30, 40, 10], ['centurion', 30, 44, 1, {}]], [['tacticalSquad', 30, 6, 10]]), g = Game.open(s)
  to(s, 'move'); line(s, 'a1', 40, 20); Object.assign(s.models.a2m1, { x: 26, y: 42 })
  assert.ok(Game.act(s, { type: 'attach', unit: 'a2', to: 'a1' }).ok); assert.equal(s.units.a1.models.length, 11); assert.equal(Core.checkValue(g, s.units.a1, 'LD'), 9)
  assert.equal(Core.fielded(g, 0).length, 1); assert.ok(Game.act(s, { type: 'detach', unit: 'a2' }).ok); assert.equal(s.units.a1.models.length, 10)
  Game.act(s, { type: 'attach', unit: 'a2', to: 'a1' }); s.models.a2m1.w = 0; Shoot.removeCasualties(Game.open(s)); assert.equal(s.units.a2.gone, 'destroyed'); assert.equal(s.units.a1.gone, null)
})
test('exits, bounties and reserves behave as the briefing says', () => {
  const s = battle([['tacticalSquad', 60, 40, 10]], [['tacticalSquad', 10, 6, 10], ['veteranSquad', undefined, undefined, 5, {}, { reserve: { turn: 1, sure: true } }]], { mission: { exit: { side: 0, poly: rect(50, 36, 72, 48), from: 1, vp: 3 }, bounty: { side: 1, vp: 2 } } })
  to(s, 'move'); const twin = JSON.parse(JSON.stringify(s))
  assert.ok(Game.act(s, { type: 'withdraw', unit: 'a1' }).ok); assert.equal(s.sides[0].vp, 3); assert.equal(s.result.winner, 0)
  const g = Game.open(twin); Core.removeUnit(g, twin.units.a1, 'destroyed'); assert.equal(twin.sides[1].vp, 2)
})
test('reserves arrive inside their edge, clear of enemies, once', () => {
  const s = battle([['tacticalSquad', 60, 40, 10], ['veteranSquad', undefined, undefined, 5, {}, { reserve: { turn: 1, sure: true } }]], [['tacticalSquad', 10, 6, 10]]), g = Game.open(s), u = s.units.a2; to(s, 'move')
  assert.equal(u.reserve.ready, true); const zone = Game.options && rect(0, 41, 72, 48)
  const far = arrange(g, u, { x: 30, y: 30 }), near = arrange(g, u, { x: 30, y: 45 }, { allowed: (x, y, r) => inZone(zone, x, y, r) }).map(({ id, x, y }) => ({ id, x, y }))
  assert.match(Game.act(s, { type: 'arrive', unit: 'a2', spots: far }).reason, /entry area/); assert.ok(Game.act(s, { type: 'arrive', unit: 'a2', spots: near }).ok); assert.equal(Game.act(s, { type: 'arrive', unit: 'a2', spots: near }).ok, false)
})
test('dreadnoughts explode, platforms use armour, and glancing hits damage systems', () => {
  const s = battle([['heavySquad', 30, 40, 5, { main: 'lascannon' }]], [['araknae', 30, 20, 1]]), g = Game.open(s), spec = Shoot.shotSpec(g, { from: 'a1', to: 'b1' }, s.models.a1m2, 'lascannon', 0)
  assert.equal(spec.s, 9); assert.equal(spec.d, 2)
  const r = Shoot.inflict(g, { from: 'a1', to: 'b1' }, s.units.b1, { normal: 40 }, { ...spec, s: 6 }, { label: 'T' }); assert.ok(r.wounds > 0)
  assert.equal(Shoot.inflict(g, { from: 'a1', to: 'b1' }, s.units.b1, { normal: 10 }, { ...spec, s: 5, p: { rules: {}, traits: [] } }, { label: 'T' }).wounds, 0, 'strength 5 cannot reach armour 12')
})
test('Legion rules: Salamanders ignore easy wounds, Raven Guard are hard to hit far off, Iron Warriors keep their nerve', () => {
  const s = battle([['tacticalSquad', 30, 44, 10]], [['tacticalSquad', 30, 6, 10]], { legions: ['salamanders', 'ravenGuard'] }), g = Game.open(s)
  assert.equal(Shoot.snapReason(g, { from: 'a1', to: 'b1' }), 'Shadow Walkers')
  const spec = { p: { rules: {}, traits: [], name: 'T' }, s: 10, ap: 0, d: 1, notes: [] }, r = Shoot.inflict(g, { from: 'b1', to: 'a1' }, s.units.a1, { normal: 9 }, spec, { label: 'T' })
  const e = g.events.find(x => x.kind === 'wound'); assert.equal(e.need, 3); assert.equal(r.wounds, e.dice.filter(v => v >= 3).length)
  const mixed = createBattle({ mission: CAMPAIGN.betrayal, seed: 1, armies: [{ legion: 'salamanders', entries: [{ unit: 'tacticalSquad', size: 10 }] }, enemyFor(CAMPAIGN.betrayal, 'veteran')] }), h = Game.open(mixed)
  assert.deepEqual([Core.tacticaOf(h, mixed.units.b1), Core.tacticaOf(h, mixed.units.b3)], ['deathDealers', 'bitterEnd'])
})
test('every mission deploys inside its zones, with objectives a squad can stand on', () => {
  const army = [{ unit: 'tacticalSquad', size: 10 }, { unit: 'saturnineDreadnought' }, { unit: 'heavySquad', size: 5 }, { unit: 'saturnineTerminators', size: 3 }]
  const all = [...Object.values(CAMPAIGN), ...Object.keys(CORE).flatMap(id => Object.keys(DEPLOYMENTS).map(map => coreMission(id, { map, board: 'guns' }))), ...Object.keys(BOARDS).filter(id => id !== 'test').map(board => coreMission('heart', { board }))]
  for (const m of all) {
    const s = createBattle({ mission: m, seed: 2, armies: [{ legion: 'salamanders', entries: army }, m.enemy ? enemyFor(m, 'praetor') : { legion: 'ironWarriors', entries: army }] }), t = Terrain.terrain(BOARDS[m.board]), all2 = Object.values(s.models).filter(x => x.x > -50)
    for (const o of s.objectives) assert.ok(Terrain.fits(t, o.x, o.y, 0.7), `${m.id} ${o.name}`)
    for (const x of all2) { assert.ok(inZone(s.mission.zones[x.side], x.x, x.y, PROFILES[x.profile].base), `${m.id} ${x.id} outside`); assert.ok(Terrain.fits(t, x.x, x.y, PROFILES[x.profile].base), `${m.id} ${x.id} in terrain`) }
    for (let i = 0; i < all2.length; i += 1) for (let j = i + 1; j < all2.length; j += 1) assert.ok(Math.hypot(all2[i].x - all2[j].x, all2[i].y - all2[j].y) > PROFILES[all2[i].profile].base + PROFILES[all2[j].profile].base - 0.03, `${m.id} overlap`)
  }
})
/** Play both sides with the AI and hold every step to the rules. */
function autoplay(s, each = () => {}) {
  for (let n = 0; n < 900 && !s.result; n += 1) { const a = decide(s), r = Game.act(s, a); assert.ok(r.ok, `${s.phase} ${JSON.stringify(a).slice(0, 200)}: ${r.reason}`); each(s, a, r) }
  assert.ok(s.result, 'the battle must end'); return s
}
const fresh = (seed, board = 'sand') => createBattle({ mission: coreMission('heart', { board }), seed, armies: [{ legion: 'salamanders', control: 'ai', entries: [{ key: 'l', unit: 'tacticalSquad', size: 10 }, { unit: 'centurion', attach: 'l' }, { unit: 'despoilerSquad', size: 10 }] }, { legion: 'sonsOfHorus', control: 'ai', entries: [{ key: 'l', unit: 'despoilerSquad', size: 10 }, { unit: 'centurion', attach: 'l' }, { unit: 'saturnineTerminators', size: 3 }] }] })
test('the AI plays whole battles legally, moves, shoots, charges and reacts, and nobody ever overlaps', () => {
  const seen = new Set()
  for (const seed of [1, 2, 3]) autoplay(fresh(seed), (s, a) => {
    seen.add(a.type); if (a.choice?.option) seen.add(a.choice.option)
    const live = Object.values(s.models).filter(m => m.alive && m.x > -50 && !s.units[m.unit].gone)
    for (let i = 0; i < live.length; i += 1) for (let j = i + 1; j < live.length; j += 1) assert.ok(Math.hypot(live[i].x - live[j].x, live[i].y - live[j].y) > PROFILES[live[i].profile].base + PROFILES[live[j].profile].base - 0.12, `overlap after ${a.type} ${a.choice?.option || ''} in ${s.phase}: ${live[i].id} ${live[j].id}`)
  })
  for (const kind of ['move', 'shoot', 'charge']) assert.ok(seen.has(kind), kind); assert.ok(['returnFire', 'reposition', 'overwatch'].some(k => seen.has(k)))
})
test('a saved battle resumes exactly, and a recorded one replays to the same end', () => {
  const start = fresh(9), whole = JSON.parse(JSON.stringify(start)); let half = null, count = 0
  autoplay(whole, s => { count += 1; if (count === 25) half = JSON.stringify(s) })
  const resumed = autoplay(JSON.parse(half)); assert.deepEqual(resumed.result, whole.result); assert.equal(resumed.rng, whole.rng); assert.deepEqual(resumed.models, whole.models)
  const again = Game.replay(start, whole.actions); assert.deepEqual(again.result, whole.result); assert.deepEqual(again.models, whole.models)
})
test('deciding never changes the battle or its dice', () => { const s = fresh(4); Game.act(s, { type: 'ready' }); const before = JSON.stringify(s); decide(s); assert.equal(JSON.stringify(s), before); assert.ok(profileOf('plasmaGun', 1).rules.overload) })
