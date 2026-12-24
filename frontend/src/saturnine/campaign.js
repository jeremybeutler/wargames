/**
 * The campaign between battles: a roster that carries its losses, supply until the betrayal, and consequences
 * from one mission to the next. All of this is original, not tabletop rules. Pure functions on plain data.
 */
import { CAMPAIGN, enemyFor, ORDER } from './data/missions.js'
import { UNITS, pointsFor } from './data/units.js'
import { NAMES } from './engine/setup.js'
import { next, seedFrom } from './engine/rng.js'
import { cost } from './data/muster.js'

/** People the story names. They are never handed to anyone else. */
const CAST = ['Vael Dakar', 'Atok Heshar', 'Tarvek Ur', 'Ishran Vol']
const copy = v => JSON.parse(JSON.stringify(v)), LEGION = 'salamanders'
/** Supply handed out when a stage opens, on top of battle rewards. Nothing arrives after the betrayal. */
const DRAFT = { works: 320, guns: 200, slope: 170, aid: 170 }
export const BETRAYED = ['betrayal', 'causeway', 'ships']

export const HONOURS = {
  veterans: { name: 'Veterans of the Drop', text: '+1 Leadership, Cool, Willpower and Intelligence, to 10 at most.', fits: u => !UNITS[u.unit].vehicle },
  master: { name: 'Master Sergeant', text: 'The sergeant gains +1 attack, weapon skill and leadership, and may fight challenges.', fits: u => !UNITS[u.unit].character && !UNITS[u.unit].vehicle && UNITS[u.unit].role !== 'War-Engine' },
  paragon: { name: 'Paragon of Battle', text: '+1 attack, weapon skill and ballistic skill.', fits: u => Boolean(UNITS[u.unit].character) && u.unit !== 'apothecary' },
}
export const DOCTRINES = {
  vigil: { name: 'Eternal Vigil', text: 'One more reaction in every enemy turn.', creed: 'We watch. That is the whole of it.' },
  mercy: { name: 'The Anvil Keeps', text: 'More of your fallen are found alive after each battle.', creed: 'Nothing is thrown away on Nocturne.' },
  forge: { name: 'Field Forge', text: 'Replacements and repairs cost a third less, and 90 supply is scavenged after the betrayal.', creed: 'Broken is only a stage of making.' },
}
const RANKS = [5, 12, 22]
export const honoursOwed = u => RANKS.filter(n => u.xp >= n).length - Object.keys(u.honours).length - (u.passed || 0)
export const choicesFor = u => Object.entries(HONOURS).filter(([id, h]) => !u.honours[id] && h.fits(u)).map(([id, h]) => ({ id, ...h }))

export function newCampaign({ difficulty = 'veteran', seed = String(Date.now()) } = {}) {
  const c = { v: 1, legion: LEGION, difficulty, seed, rng: seedFrom(seed), names: NAMES[LEGION].filter(n => !CAST.includes(n)), step: 0, branch: null, roster: [], supply: 0, doctrine: null, done: [], dead: 0, news: [], count: 0, ended: null }
  for (const entry of CAMPAIGN.planetfall.player.fixed) recruit(c, { ...entry, who: { captain: 'Vael Dakar', line: 'Atok Heshar', vets: 'Tarvek Ur' }[entry.key] }, true)
  c.captain = c.roster.find(u => u.unit === 'centurion').id
  return c
}
/** Add a unit to the roster. Free for gifts and the starting force. */
export function recruit(c, entry, free = false) {
  const type = UNITS[entry.unit], price = free ? 0 : pointsFor(entry); if (price > c.supply) return null
  const who = entry.who || c.names.shift() || 'Unnamed', same = c.roster.filter(u => u.unit === entry.unit).length
  const u = { id: entry.key || `u${(c.count += 1)}`, unit: entry.unit, size: entry.size || type.min, options: copy(entry.options || {}), attach: entry.attach || null, leader: type.character || type.vehicle || type.role === 'War-Engine' ? null : who,
    name: entry.name || (type.character ? who : type.vehicle || type.role === 'War-Engine' ? `${type.role === 'War-Engine' ? `Honoured ${who.split(' ').pop()}` : `${type.name} ${['I', 'II', 'III', 'IV'][same] || same + 1}`}` : `${type.short || type.name} ${who.split(' ').pop()}`),
    legion: entry.legion || null, honours: {}, xp: 0, kills: 0, battles: 0, alive: 0, field: true }
  u.alive = u.size; c.supply -= price; c.roster.push(u); return u
}
export const entryOf = u => ({ key: u.id, unit: u.unit, size: u.size, options: u.options, name: u.name, leader: u.leader, legion: u.legion, honours: u.honours, attach: u.attach, strength: u.alive < u.size ? u.alive : undefined })
export const worth = u => cost(entryOf(u))
export const least = u => (UNITS[u.unit].min >= 10 ? 3 : UNITS[u.unit].min >= 5 ? 2 : 1)
export const fit = u => u.alive >= least(u)
export const fielded = c => c.roster.filter(u => u.field && fit(u))
export const fieldPoints = c => fielded(c).reduce((n, u) => n + worth(u), 0)
const discount = c => (c.doctrine === 'forge' ? 0.67 : 1)
/** What it costs to bring a unit back to strength. */
export const mendCost = (c, u) => { const missing = u.size - u.alive, type = UNITS[u.unit]; return missing <= 0 ? 0 : Math.round((type.perModel ? missing * type.perModel : type.points * 0.35) * discount(c)) }
export const betrayed = c => c.done.some(d => d.id === 'betrayal')
export function mend(c, id) { const u = c.roster.find(x => x.id === id), price = mendCost(c, u); if (!price || price > c.supply || (betrayed(c) && c.doctrine !== 'forge')) return false; c.supply -= price; u.alive = u.size; return true }
/** Fold what is left of one squad into another of the same kind. */
export function merge(c, from, to) { const a = c.roster.find(u => u.id === from), b = c.roster.find(u => u.id === to); if (!a || !b || a === b || a.unit !== b.unit || b.alive >= b.size) return false; const n = Math.min(a.alive, b.size - b.alive); a.alive -= n; b.alive += n; if (!a.alive) dismiss(c, from); return n }
export function dismiss(c, id) { c.roster = c.roster.filter(u => u.id !== id); for (const u of c.roster) if (u.attach === id) u.attach = null }
export function retune(c, id, options) { const u = c.roster.find(x => x.id === id), before = pointsFor({ unit: u.unit, size: u.size, options: u.options }), after = pointsFor({ unit: u.unit, size: u.size, options }), diff = Math.max(0, after - before); if (diff > c.supply || (diff && betrayed(c))) return false; c.supply -= diff; u.options = copy(options); return true }
export function honour(c, id, which) { const u = c.roster.find(x => x.id === id); if (honoursOwed(u) < 1) return false; if (which) u.honours[which] = 1; else u.passed = (u.passed || 0) + 1; return true }

/** Sensible purchases and choices for someone who only wants to play. */
const WISH = [['tacticalSquad', 10, { vexilla: true }], ['saturnineTerminators', 3, {}], ['supportSquad', 5, { main: 'plasmaGun' }], ['saturnineDreadnought', 1, {}], ['heavySquad', 5, { main: 'autocannon' }], ['breacherSquad', 10, { sergeant: 'thunderHammer' }], ['contemptor', 1, {}], ['supportSquad', 5, { main: 'flamer' }], ['veteranSquad', 5, { main: 'disintegratorRifle' }]]
export function muster(c, mission) {
  for (const u of [...c.roster].sort((a, b) => worth(b) - worth(a))) mend(c, u.id)
  if (!betrayed(c)) for (const [unit, size, options] of WISH) { const entry = { unit, size, options }; if (c.roster.filter(u => u.unit === unit).length < (unit === 'tacticalSquad' ? 2 : 1) && pointsFor(entry) <= c.supply && c.roster.reduce((n, u) => n + worth(u), 0) + pointsFor(entry) <= mission.limit + 60) recruit(c, entry) }
  pick(c, mission); return c
}
/** Choose who goes: captain and line first, then whatever fits. */
export function pick(c, mission) {
  let left = mission.limit || 9999; const rank = u => (u.id === c.captain ? 0 : UNITS[u.unit].role === 'Troops' ? 1 : UNITS[u.unit].character ? 3 : 2)
  for (const u of [...c.roster].sort((a, b) => rank(a) - rank(b) || worth(b) - worth(a))) { u.field = fit(u) && worth(u) <= left; if (u.field) left -= worth(u) }
  for (const u of c.roster) if (UNITS[u.unit].character && !c.roster.some(h => h.id === u.attach && h.field)) { const host = c.roster.find(h => h.field && !UNITS[h.unit].character && ['Troops', 'Elites'].includes(UNITS[h.unit].role) && !c.roster.some(o => o !== u && o.attach === h.id)); u.attach = host?.id || null }
}

const done = (c, id) => c.done.find(d => d.id === id)
export const stage = c => ORDER[c.step]
/** The mission ids open now: one, or two at the fork. */
export const open = c => { const s = stage(c); return s ? (Array.isArray(s) ? s : [s]) : [] }
/** A mission as this campaign has shaped it: { mission, notes: [{ good, text }] }. */
export function shaped(c, id) {
  const m = copy(CAMPAIGN[id]), notes = [], won = key => done(c, key)?.win, lost = key => done(c, key) && !done(c, key).win; m.noLine = true
  if (id === 'guns') {
    if (won('works')) { m.strikes.from = 2; notes.push({ good: true, text: 'The outer works are down. You reach the shelf before the first salvo is laid: no shells on turn 1.' }) }
    if (lost('works')) { m.enemy.entries.push({ unit: 'supportSquad', size: 5, options: { main: 'plasmaGun' }, name: 'Trench Reserve', reserve: { turn: 2, sure: true } }); notes.push({ good: false, text: 'You went round the trench, so its garrison is free. A plasma squad arrives on turn 2.' }) }
  }
  if (id === 'slope' || id === 'aid') {
    if (won('guns')) { m.strikes = { side: 0, name: 'Captured batteries', from: 1, to: 2, count: 2, size: 5, s: 6, ap: 4 }; notes.push({ good: true, text: 'Your gunners have turned a battery round. Two salvos fall on the enemy, before your turns 2 and 3.' }) }
    if (lost('guns')) { m.strikes = { side: 1, name: 'Fortress guns', from: 1, to: 4, count: 1, size: 5, s: 6, ap: 4 }; notes.push({ good: false, text: 'The guns of Urgall still fire. One shell falls on you each turn.' }) }
  }
  if (id === 'betrayal' && won('aid')) { m.objectives.forEach(o => { o.vp[0] += 1 }); notes.push({ good: true, text: 'The walking wounded are already moving stores. Each dump burned is worth 1 more point.' }) }
  if (id === 'betrayal' && won('slope')) { m.enemy.entries = m.enemy.entries.filter(e => e.name !== 'Reaver Despoilers'); notes.push({ good: true, text: 'You broke their best squad in the breach. Fewer pursuers.' }) }
  if (id === 'causeway') {
    if (won('betrayal')) { const p = m.enemy.entries.find(e => e.reserve?.zone === 'behind'); p.reserve.turn = 3; notes.push({ good: true, text: 'With the dumps burning, the pursuit is a turn late.' }) }
    if (lost('betrayal')) { m.strikes = { side: 1, name: 'Your own shells', from: 1, to: 3, count: 2, size: 5, s: 6, ap: 4 }; notes.push({ good: false, text: 'They have your ammunition. Shells fall on marked ground for the first three turns.' }) }
  }
  if (id === 'ships') {
    if ((done(c, 'causeway')?.away || 0) >= 3) { m.strikes.from = 3; notes.push({ good: true, text: 'You came off the causeway quickly. Their mortars are a turn behind.' }) }
    if (lost('causeway')) { m.strikes.count = 3; notes.push({ good: false, text: 'They followed your tracks. Three mortars instead of two.' }) }
  }
  return { mission: m, notes }
}
/** Open the current stage: hand over supply once, and pick a force. */
export function arrive(c) { const ids = open(c), key = ids[0]; if (!key || c.arrived === key) return; c.arrived = key; const draft = DRAFT[key] || 0; c.supply += draft; c.draft = draft; for (const u of c.roster) { u.gone = null } if (CAMPAIGN[key].limit) pick(c, CAMPAIGN[key]) }
export const armyFor = (c, id) => ({ legion: c.legion, control: 'human', difficulty: c.difficulty, reactions: c.doctrine === 'vigil' ? 3 : 2, entries: (CAMPAIGN[id].limit ? fielded(c) : c.roster).map(entryOf) })

/** Everything needed to begin a campaign battle. `people` says which sides have somebody commanding them. */
export function battleFor(c, id, people = [true, false]) {
  c.tries = (c.tries || 0) + 1; const { mission } = shaped(c, id), who = i => (people[i] ? 'human' : 'ai')
  return { mission, armies: [{ ...armyFor(c, id), control: who(0) }, { ...enemyFor(mission, c.difficulty), control: who(1), difficulty: c.difficulty }], seed: `${c.seed}:${id}:${c.tries}` }
}

/** Take a finished battle back into the campaign. Returns the report shown afterwards. */
export function conclude(c, id, state) {
  const m = CAMPAIGN[id], win = state.result.winner === 0, chance = Math.min(0.9, (win ? 0.6 : 0.42) + (m.heal ? 0.2 : 0) + (c.doctrine === 'mercy' ? 0.15 : 0)), units = []
  let away = 0
  for (const u of c.roster) {
    const b = Object.values(state.units).find(x => x.side === 0 && x.key === u.id); if (!b) continue
    const models = Object.values(state.models).filter(x => x.home === b.id), began = u.alive, standing = models.filter(x => x.alive).length, wiped = b.gone === 'destroyed', left = Math.min(began, wiped ? 0 : standing), fallen = began - left
    let found = 0; for (let i = 0; i < fallen; i += 1) if (next(c) < (wiped ? chance * 0.75 : chance)) found += 1
    const type = UNITS[u.unit]; if (type.character && fallen) found = 1 // officers are carried off the field, always
    if (type.role === 'War-Engine' || type.vehicle) found = 0
    if (b.gone === 'withdrawn') away += 1
    const r = b.record || {}, gain = 1 + Math.min(4, Math.floor((r.kills || 0) / 3)) + (r.held ? 1 : 0) + (b.gone === 'withdrawn' ? 1 : 0) + (win ? 1 : 0); u.alive = left + found; u.battles += 1; u.xp += gain; u.kills += r.kills || 0; c.dead += type.role === 'War-Engine' || type.vehicle ? 0 : fallen - found
    units.push({ id: u.id, name: u.name, unit: u.unit, began, left, found, dead: fallen - found, kills: r.kills || 0, held: r.held || 0, gain, away: b.gone === 'withdrawn', scarred: type.character && fallen > 0, owed: honoursOwed(u) > 0 && choicesFor(u).length > 0 })
  }
  const reward = m.rewards[win ? 'win' : 'loss'] + (c.doctrine === 'forge' && BETRAYED.includes(id) ? 90 : 0), gifts = []; c.supply += reward
  const gift = m.gift?.any || (win && m.gift?.win); if (gift) { const g = recruit(c, gift, true); if (g && gift.name) g.name = gift.name; if (m.gift.win) g.legion = 'ironHands'; gifts.push({ id: g.id, name: g.name, text: m.gift.text }) }
  c.done.push({ id, win, vp: state.result.vp, turn: state.result.turn, away, lost: units.reduce((n, u) => n + u.dead, 0) }); c.step += 1; c.battle = null; if (c.step >= ORDER.length) c.ended = ending(c, state)
  return { id, win, draw: state.result.winner === null, vp: state.result.vp, why: state.result.why, text: win ? m.win : m.loss, units, reward, gifts, doctrine: id === 'guns' && !c.doctrine, ended: c.ended }
}
/** The last tally: who got off the shelf. */
export function ending(c, state) {
  const mine = Object.values(state.units).filter(u => u.side === 0), off = mine.filter(u => u.gone === 'withdrawn' || (u.joinedTo && state.units[u.joinedTo]?.gone === 'withdrawn')), men = off.reduce((n, u) => n + Object.values(state.models).filter(m => m.home === u.id && m.alive).length, 0), captain = off.some(u => u.key === c.captain)
  const tier = men >= 25 ? 3 : men >= 12 ? 2 : men >= 1 ? 1 : 0
  return { men, units: off.map(u => u.name), captain, dead: c.dead, tier, title: ['No one left to tell it', 'A handful', 'The ember', 'The forge still burns'][tier],
    text: ['The Stormbird lifted without you. Somewhere on the shelf the beacon ran until its cell died. The Fourth Legion logged the area as clear.',
      `${men} got aboard. It is not a company. It is barely a squad. It is ${men} more than the Warmaster allowed for.`,
      `${men} Salamanders came off Isstvan V in a stolen berth, and every one of them could say the names of ten who had not. They would, too, at every opportunity, for the rest of a long war.`,
      `${men} warriors of the Eighteenth walked down the ramp at the other end. Someone in the hangar started to cheer and thought better of it. They had their banner. They had their dead by name. They had a list.`][tier] + (captain ? '' : ' Captain Dakar was not among them. The Legion lists him as holding the ramp.') }
}
