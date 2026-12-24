// Campaign and force-building tests for Saturnine. Run: node --test scripts/saturnine-campaign.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
const at = path => import(new URL(`../frontend/src/saturnine/${path}`, import.meta.url))
const C = await at('campaign.js'), { CAMPAIGN, ORDER, enemyFor, coreMission } = await at('data/missions.js'), { PRESETS, total, valid } = await at('data/muster.js')
const { createBattle } = await at('engine/setup.js'), { act } = await at('engine/game.js'), { UNITS } = await at('data/units.js')
const copy = v => JSON.parse(JSON.stringify(v))

/** Fight a campaign battle in one stroke: someone concedes, after `fallen` of each squad are struck down. */
function fight(c, id, win, fallen = 0) {
  C.arrive(c); const { mission } = C.shaped(c, id), army = C.armyFor(c, id), s = createBattle(copy({ mission, seed: `${c.seed}${id}`, armies: [army, { ...enemyFor(mission, c.difficulty), control: 'ai', difficulty: c.difficulty }] }))
  assert.equal(new Set(Object.values(s.units).filter(u => u.side === 0).map(u => u.key)).size, army.entries.length, `${id}: everyone sent is there`)
  for (const u of Object.values(s.units).filter(x => x.side === 0)) for (const m of Object.values(s.models).filter(x => x.home === u.id).slice(0, fallen)) m.alive = false
  assert.ok(act(s, { type: 'concede', side: win ? 1 : 0 }).ok); return C.conclude(c, id, copy(s))
}

test('ready-made forces keep to their points and the muster limits', () => {
  for (const p of PRESETS) { assert.ok(total(p.entries) <= p.points, `${p.name} costs ${total(p.entries)} of ${p.points}`); assert.ok(valid(p.entries, p.points), p.name) }
})

test('every road through the campaign reaches an ending, with someone always fit to send and supply never negative', () => {
  for (const fork of ['slope', 'aid']) for (let pattern = 0; pattern < 128; pattern += 9) {
    let c = C.newCampaign({ seed: `road${pattern}`, difficulty: ['recruit', 'veteran', 'praetor'][pattern % 3] }), n = 0
    while (!c.ended) {
      assert.ok(n < 8, 'seven battles'); C.arrive(c); const open = C.open(c), id = open.includes(fork) ? fork : open[0], limit = CAMPAIGN[id].limit
      if (limit) { if (pattern % 2) C.muster(c, CAMPAIGN[id]); else C.pick(c, CAMPAIGN[id]); assert.ok(C.fielded(c).length, `${id}: no one to send`); assert.ok(C.fieldPoints(c) <= limit, `${id}: ${C.fieldPoints(c)} of ${limit}`) }
      const r = fight(c, id, Boolean(pattern & (1 << n)), pattern % 5 ? 4 : 99); if (r.doctrine) c.doctrine = Object.keys(C.DOCTRINES)[pattern % 3]
      for (const u of c.roster) { assert.ok(u.alive >= 0 && u.alive <= u.size, `${u.name} ${u.alive}/${u.size}`); while (C.honoursOwed(u) > 0) assert.ok(C.honour(c, u.id, C.choicesFor(u)[0]?.id)) }
      assert.ok(c.supply >= 0); assert.ok(r.text); c = copy(c); n += 1 // saved and loaded between battles
    }
    assert.equal(c.done.length, ORDER.length); assert.ok(c.ended.title && c.ended.text)
  }
})

test('winning and losing change the battles that follow, and the briefing says so', () => {
  const after = (win, upTo) => { const c = C.newCampaign({ seed: 'n' }); for (const step of ORDER) { const id = [step].flat()[0]; if (id === upTo) break; fight(c, id, win) } return C.shaped(c, upTo) }
  for (const id of ['guns', 'slope', 'causeway']) { const good = after(true, id), bad = after(false, id); assert.ok(good.notes.some(n => n.good), id); assert.ok(bad.notes.some(n => !n.good), id); assert.notDeepEqual(good.mission, bad.mission, id) }
  assert.equal(CAMPAIGN.guns.enemy.entries.some(e => e.name === 'Trench Reserve'), false, 'the published mission itself is never altered')
})

test('officers are always brought back, war-engines never, and the dead are counted', () => {
  const c = C.newCampaign({ seed: 'dead' }), before = c.roster.reduce((n, u) => n + u.alive, 0), r = fight(c, 'planetfall', true, 99), captain = c.roster.find(u => u.id === c.captain)
  assert.equal(captain.alive, 1); assert.equal(c.dead, r.units.reduce((n, u) => n + u.dead, 0)); assert.equal(c.roster.reduce((n, u) => n + u.alive, 0), before - c.dead)
  C.arrive(c); c.supply = 2000; const engine = C.recruit(c, { unit: 'contemptor', size: 1, options: {} }); assert.ok(engine); for (const u of c.roster) u.field = true; fight(c, 'works', true, 99); assert.equal(c.roster.find(u => u.id === engine.id).alive, 0)
})

test('replacing losses costs supply, needs supply, and stops once the Legion is cut off', () => {
  const c = C.newCampaign({ seed: 'mend' }); fight(c, 'planetfall', true, 4); C.arrive(c); const hurt = c.roster.find(u => u.alive < u.size && !UNITS[u.unit].character); assert.ok(hurt, 'someone was lost')
  const price = C.mendCost(c, hurt); assert.ok(price > 0); c.supply = price - 1; assert.ok(!C.mend(c, hurt.id)); c.supply = price; C.mend(c, hurt.id); assert.equal(hurt.alive, hurt.size); assert.equal(c.supply, 0)
  for (const id of ['works', 'guns', 'slope', 'betrayal']) fight(c, id, true, 2); c.supply = 900; const left = c.roster.find(u => u.alive < u.size && u.alive); if (left) { const was = left.alive; C.mend(c, left.id); assert.equal(left.alive, was) }
})

test('a question can be muted for one side, and only the ones that repeat', () => {
  const entries = [{ unit: 'centurion', size: 1, options: {}, key: 'c', attach: 't' }, { unit: 'tacticalSquad', size: 10, options: {}, key: 't' }], setup = { mission: { ...coreMission('heart', { board: 'sand', map: 'dawn', turns: 4, first: 0 }) }, seed: 'm', armies: [0, 1].map(() => ({ legion: 'ironHands', entries: copy(entries), control: 'human', reactions: 2 })) }
  const s = createBattle(setup); assert.ok(act(s, { type: 'mute', side: 1, key: 'shoot', on: true }).ok); assert.equal(s.sides[1].mute.shoot, true); assert.ok(!s.sides[0].mute.shoot); assert.ok(!act(s, { type: 'mute', side: 1, key: 'charge', on: true }).ok)
})
