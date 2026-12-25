// Shared-table tests for Saturnine: several people, one list of orders. Run: node --test scripts/saturnine-table.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
const at = path => import(new URL(`../frontend/src/saturnine/${path}`, import.meta.url))
const T = await at('net/table.js'), E = await at('engine/exact.js'), { coreMission, CAMPAIGN, enemyFor } = await at('data/missions.js'), { decide } = await at('ai/brain.js'), Game = await at('engine/game.js'), C = await at('campaign.js')
const { createBattle } = await at('engine/setup.js')

const force = [{ key: 'l', unit: 'tacticalSquad', size: 10 }, { unit: 'centurion', attach: 'l' }, { unit: 'despoilerSquad', size: 10 }, { unit: 'supportSquad', size: 5, options: { main: 'plasmaGun' } }]
const setup = (seed = 'net', control = ['human', 'human']) => ({ mission: coreMission('heart', { board: 'sand' }), seed, armies: ['salamanders', 'ironWarriors'].map((legion, i) => ({ legion, control: control[i], difficulty: 'veteran', entries: force })) })
/** The server's part: number the orders and roll for each. `tables` are the players' devices. */
function server(from, people, devices = 3) {
  const tables = Array.from({ length: devices }, () => T.openTable(from)), log = []
  const give = (by, order) => { const entry = JSON.parse(JSON.stringify({ n: log.length + 1, by, roll: `r${(log.length * 7919) % 10007}`, order })); log.push(entry); return tables.map(t => T.apply(t, JSON.parse(JSON.stringify(entry))))[0] }
  const seat = (id, side, away = false) => give('', { type: 'seat', id, name: id.toUpperCase(), side, away })
  people.forEach(([id, side]) => seat(id, side)); give('', { type: 'divide' }); return { tables, log, give, seat, t: tables[0] }
}
/** What this person's own device would ask for, using the AI to think for them. */
/** Play on until `stop`, with every person giving orders only for their own squads. */
function playOn(s, stop = () => false) {
  for (let i = 0; i < 1500 && !s.t.state.result && !stop(s.t); i += 1) {
    const now = T.acting(s.t); if (now.ai) { assert.ok(s.give('a', { ...decide(s.t.state), ai: true }).ok); continue }
    assert.ok(now.ids.length, 'somebody must be able to act'); const a = decide(s.t.state), by = a.unit ? T.commanderOf(s.t, a.unit) : now.ids[0]
    const pending = s.t.state.pending, r = s.give(pending ? (a.choice?.unit && T.commanderOf(s.t, a.choice.unit)) || (a.choice?.model && T.commanderOf(s.t, s.t.state.models[a.choice.model].unit)) || now.ids[0] : by, a.type === 'endPhase' || a.type === 'ready' ? { type: 'done' } : a)
    assert.ok(r.ok, `${JSON.stringify(a).slice(0, 160)}: ${r.reason}`)
  }
}
const same = s => { for (const t of s.tables.slice(1)) { assert.deepEqual(t.state, s.t.state); assert.deepEqual(t.owner, s.t.owner) } assert.ok(s.tables.every(t => !t.drift)) }

test('the rules use only maths that every browser does identically, and it is right', () => {
  for (let i = -400; i < 400; i += 1) { const a = i * 0.0717, b = (i % 37) * 0.31 + 0.01; for (const f of ['sin', 'cos']) assert.ok(Math.abs(E[f](a) - Math[f](a)) < 1e-14); assert.ok(Math.abs(E.atan2(a, b) - Math.atan2(a, b)) < 1e-14); assert.ok(Math.abs(E.atan2(a, -b) - Math.atan2(a, -b)) < 1e-14); assert.ok(Math.abs(E.norm5(Math.abs(a), Math.abs(b)) - (Math.abs(a) ** 5 + Math.abs(b) ** 5) ** 0.2) < 1e-11) }
})
test('the engine never reaches for the inexact versions', async () => {
  const { readdirSync, readFileSync } = await import('node:fs'), dir = new URL('../frontend/src/saturnine/', import.meta.url)
  for (const f of [...readdirSync(new URL('engine/', dir)).map(f => `engine/${f}`), 'data/boards.js', 'data/missions.js', 'net/table.js']) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /Math\.(sin|cos|tan|atan2?|asin|acos|hypot|pow|exp|log|cbrt|random)\(|Date\.|localeCompare|toLocale/, f)
})
test('four people play a whole battle and every device ends in the same place', () => {
  const s = server(setup(), [['a', 0], ['b', 0], ['c', 1], ['d', 1]]); playOn(s); assert.ok(s.t.state.result); same(s)
  assert.deepEqual(new Set(Object.values(s.t.owner)), new Set(['a', 'b', 'c', 'd']))
  // Somebody opening the table late builds it from the list alone.
  const late = T.openTable(setup()); for (const e of s.log) T.apply(late, JSON.parse(JSON.stringify(e))); assert.deepEqual(late.state, s.t.state)
  // The recorded orders carry their dice, so the battle can be watched back without the server.
  const again = Game.replay(createBattle(setup()), s.t.state.actions); assert.deepEqual(again.models, s.t.state.models); assert.deepEqual(again.result, s.t.state.result)
})
test('people together against the AI, and people on both sides of a campaign battle', () => {
  const s = server(setup('ai', ['human', 'ai']), [['a', 0], ['b', 0]]); playOn(s, t => t.state.turn > 2); same(s); assert.ok(s.t.state.turn > 2 || s.t.state.result)
  const c = C.newCampaign({ seed: 'x' }); C.arrive(c); const { mission } = C.shaped(c, 'planetfall')
  const v = server({ mission, seed: 'v', armies: [C.armyFor(c, 'planetfall'), { ...enemyFor(mission, 'veteran'), control: 'human' }] }, [['a', 0], ['b', 1]], 2); playOn(v); assert.ok(v.t.state.result); same(v)
  assert.ok(CAMPAIGN[C.conclude(c, 'planetfall', JSON.parse(JSON.stringify(v.t.state))).id])
})
test('the same order rolls different dice once the server has rolled, and the sender cannot know them first', () => {
  const s = server(setup(), [['a', 0], ['b', 1]], 1); playOn(s, t => t.state.phase === 'shoot' && !t.state.pending)
  const order = decide(s.t.state); if (order.type !== 'shoot') return; const outcomes = new Set()
  for (const roll of ['p', 'q', 'r', 's', 't', 'u']) { const t = JSON.parse(JSON.stringify(s.t)); T.apply(t, { n: 999, by: T.commanderOf(t, order.unit), roll, order }); outcomes.add(t.state.rng) } assert.equal(outcomes.size, 6)
})
test('nobody can command a squad that is not theirs, act out of turn, or speak for the AI', () => {
  const s = server(setup(), [['a', 0], ['b', 0], ['c', 1]]); playOn(s, t => t.state.phase === 'move' && t.state.active === 0 && !t.state.pending)
  const before = JSON.stringify(s.t.state), theirs = Object.keys(s.t.owner).find(id => s.t.owner[id] === 'b'), mine = Object.keys(s.t.owner).find(id => s.t.owner[id] === 'a')
  const move = id => ({ type: 'move', unit: id, moves: s.t.state.units[id].models.map(m => ({ id: m, path: [[s.t.state.models[m].x, s.t.state.models[m].y], [s.t.state.models[m].x, s.t.state.models[m].y - 1]] })) })
  assert.equal(s.give('a', move(theirs)).ok, false); assert.equal(s.give('c', move(mine)).ok, false); assert.equal(s.give('c', { type: 'done' }).ok, false); assert.equal(s.give('c', { type: 'endPhase' }).ok, false)
  assert.equal(s.give('a', { type: 'endPhase', ai: true }).ok, false); assert.equal(s.give('z', { type: 'done' }).ok, false); assert.equal(s.give('a', { type: 'hand', unit: theirs, to: 'a' }).ok, false); assert.equal(JSON.stringify(s.t.state), before)
  assert.equal(s.give('b', { type: 'hand', unit: theirs, to: 'a' }).ok, true); assert.equal(T.commanderOf(s.t, theirs), 'a'); same(s)
})
test('a phase ends only when every commander on the side is finished', () => {
  const s = server(setup(), [['a', 0], ['b', 0], ['c', 1]]); assert.equal(s.t.state.phase, 'deploy'); assert.deepEqual(T.acting(s.t).ids, ['a', 'b'])
  s.give('a', { type: 'done' }); assert.equal(s.t.state.active, 0); assert.deepEqual(T.acting(s.t).ids, ['b']); s.give('a', { type: 'done', on: false }); s.give('b', { type: 'done' }); assert.equal(s.t.state.active, 0)
  s.give('a', { type: 'done' }); assert.equal(s.t.state.active, 1); assert.deepEqual(s.t.done, []); s.give('c', { type: 'done' }); assert.equal(s.t.state.phase, 'move')
  // Waiting for someone who then steps away does not leave the table stuck.
  const now = s.t.state.active; if (now === 0) { s.give('a', { type: 'done' }); s.seat('b', 0, true); assert.equal(s.t.state.phase, 'shoot') } same(s)
})
test('squads pass to a teammate, then to the AI, and come back', () => {
  const s = server(setup(), [['a', 0], ['b', 0], ['c', 1]]), unit = Object.keys(s.t.owner).find(id => s.t.owner[id] === 'b')
  s.seat('b', 0, true); assert.equal(T.commanderOf(s.t, unit), 'a'); s.seat('a', 0, true); assert.equal(T.commanderOf(s.t, unit), null); assert.equal(T.acting(s.t).ai, true); assert.ok(s.give('c', { ...decide(s.t.state), ai: true }).ok)
  s.seat('b', 0); assert.equal(T.commanderOf(s.t, unit), 'b'); s.seat('d', 1); assert.deepEqual(T.commanders(s.t, 1), ['c', 'd']); s.seat('c', -1); assert.ok(Object.values(s.t.state.units).filter(u => u.side === 1 && !u.joinedTo).every(u => T.commanderOf(s.t, u.id) === 'd')); same(s)
})
test('a reaction that several commanders could take waits for each of them to pass', () => {
  for (const seed of ['p1', 'p2', 'p3', 'p4']) {
    const s = server(setup(seed), [['a', 0], ['b', 0], ['c', 1], ['d', 1]], 2); playOn(s, t => t.state.pending && T.acting(t).ids.length > 1); if (!s.t.state.pending) continue
    const id = s.t.state.pending.id, [first, second] = T.acting(s.t).ids; assert.ok(s.give(first, { type: 'respond', choice: {} }).ok); assert.equal(s.t.state.pending.id, id); assert.deepEqual(T.acting(s.t).ids, [second]); assert.ok(s.give(second, { type: 'respond', choice: {} }).ok); assert.notEqual(s.t.state.pending?.id, id); same(s); return
  }
  assert.fail('no shared reaction came up')
})
test('conceding needs every commander on the side', () => { const s = server(setup(), [['a', 0], ['b', 0], ['c', 1]]); s.give('a', { type: 'concede' }); assert.equal(s.t.state.result, null); s.give('b', { type: 'concede' }); assert.equal(s.t.state.result.winner, 1) })
test('a device that has drifted is found out by the next order', () => {
  const s = server(setup(), [['a', 0], ['b', 1]], 1); const seen = { n: s.t.n, v: T.stamp(s.t.state) }; s.give('a', { type: 'done', seen }); assert.equal(s.t.drift, ''); s.give('b', { type: 'done', seen: { n: s.t.n, v: seen.v + 1 } }); assert.equal(s.t.drift, 'b')
})
test('someone who sat down just before the battle began still sets up their own force', () => {
  // The host's device marks a side as the AI's when it has not yet heard that somebody took it.
  for (const deploys of [0, 1]) {
    const from = setup('late', ['human', 'ai']); from.mission.deploys = deploys
    const s = server(from, [['a', 0], ['b', 1]]), order = deploys ? ['b', 'a'] : ['a', 'b']
    for (const id of order) { assert.equal(s.t.state.phase, 'deploy'); assert.deepEqual(T.acting(s.t).ids, [id]); assert.ok(s.give(id, { type: 'done' }).ok) }
    assert.notEqual(s.t.state.phase, 'deploy'); same(s)
    // With nobody there, the AI finishes setting up by itself.
    const alone = server(from, [['a', 0]]); for (let i = 0; i < 2; i += 1) assert.ok((T.acting(alone.t).ai ? alone.give('a', { ...decide(alone.t.state), ai: true }) : alone.give('a', { type: 'done' })).ok)
    assert.notEqual(alone.t.state.phase, 'deploy')
  }
})
