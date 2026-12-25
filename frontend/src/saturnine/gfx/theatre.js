/** The command table: Isstvan V's Urgall Depression as a relief map, with your own men standing where you are. */
import { barricade, board, box, crate, crater, drum, fire, hull, pod, rock, rubble, ruin, smoke, trenchLine, wreckage } from '../data/boards.js'
import { CAMPAIGN, ORDER } from '../data/missions.js'
import { modelsFor, UNITS } from '../data/units.js'
import { rgb } from './marks.js'

const W = 64, H = 44
/** Table position of a mission. */
export const spotOf = id => ({ x: CAMPAIGN[id].at[0] * W, y: CAMPAIGN[id].at[1] * H })
const TABLE = board('theatre', 'The Urgall Depression', W, H, {
  hills: [{ x: 48, y: 1, rx: 22, ry: 13, h: 3.4, edge: 0.55 }, { x: 34, y: 14, rx: 9, ry: 6, h: 1.7, edge: 0.5 }, { x: 4, y: 8, rx: 15, ry: 15, h: 3, edge: 0.7 }, { x: 0, y: 40, rx: 10, ry: 11, h: 2.4, edge: 0.7 }, { x: 63, y: 24, rx: 7, ry: 9, h: 1.9, edge: 0.7 }, { x: 34, y: 46, rx: 20, ry: 6, h: 1.8, edge: 0.7 }, { x: 60, y: 43, rx: 12, ry: 9, h: 1.3, edge: 0.6 }],
  ruins: [ruin(6.4, 27.4, 5.4, 4.6, 12, 2.6, { n: [[0, 0.6]], w: [[0, 0.7]], e: [[0.4, 1, 0.6]] }, 'Relay post'), ruin(33.5, 25.4, 6, 4.6, -12, 2.8, { n: [[0, 0.5]], e: [[0, 0.6]] }, 'Foundry')],
  trenches: [trenchLine([[14, 20.4], [18.6, 22.2], [24, 21.4], [29, 23.2]], 2.4, 0.8)],
  solids: [drum('mast', 7.4, 26.2, 0.6, 7, 'Relay mast'), pod(12.6, 36, 20), pod(4.4, 34.2, 70), pod(20.2, 39.4, 130), pod(29.4, 39, 10), box('gate', 20.8, 19, 1.5, 1.5, 0, 3.4, 'Gate'), box('bunker', 14.4, 18.4, 3.6, 2.8, 8, 1.9, 'Bunker'), box('bunker', 28.4, 20.6, 3.6, 2.8, -10, 1.9, 'Bunker'),
    box('fortress', 48, 3.2, 30, 3.4, 0, 6.4, 'Fortress wall'), drum('tower', 33.6, 4.4, 2.3, 8, 'Tower'), drum('tower', 61.6, 5, 2.2, 7.4, 'Tower'), box('bunker', 30.4, 12.6, 3, 2.6, 0, 2, 'Battery'), box('bunker', 37.6, 12.6, 3, 2.6, 0, 2, 'Battery'), box('lander', 36.4, 33.8, 6.4, 5, 24, 2.6, 'Lander', { legion: 0 }), crate(41.6, 35, 60), crate(24.6, 37, 80, 2), crate(27.6, 35.2, 12),
    hull(45.4, 22.8, 30, 0), hull(50.8, 25.4, -14, 1), hull(41, 23, 80, 0), box('stormbird', 58, 32, 13, 9.6, 200, 5, 'Stormbird', { legion: 0 }), rock(17, 7.4, 2.4, 4.4, 30), rock(11.6, 13.2, 1.8, 3, 100), rock(61.4, 17, 2, 3.6, 60), rock(26.6, 6.6, 1.7, 2.8, 10), rock(49.6, 40.4, 1.9, 2.8, 200)],
  areas: [crater(12.8, 24.6, 1.8), crater(19, 31.2, 2.2, 1), crater(27.6, 28.6, 1.9, 2), crater(43.4, 15.4, 1.7, 3), crater(52.6, 14.2, 1.8, 4), crater(33.6, 38.4, 1.7, 1), crater(52, 33, 1.6, 2), rubble(47.6, 7.4, 6, 3, 0, 'The breach'), wreckage(47.8, 28.2, 5, 3.2, 10), barricade(42.4, 29.4, 5, 24), barricade(35.6, 29.2, 5, -14)],
  decor: [fire(45.6, 22.6, 0.8), fire(47.8, 28.2, 0.8), fire(35.4, 4.4, 1), fire(31, 11.6, 0.6), smoke(50.6, 25.2, 1.1), smoke(48, 6.4, 1.4), smoke(19.4, 31, 0.8), smoke(5.4, 27, 0.8), { kind: 'road', path: [[8, 32], [16, 28], [22, 24], [24, 17], [34, 18], [46, 10]] }, { kind: 'beacon', x: 52.4, y: 36.4 }],
})

const people = (state, side, unit, spots, legion) => {
  const id = `${side ? 'b' : 'a'}${Object.keys(state.units).length + 1}`, models = modelsFor(unit).slice(0, spots.length); state.units[id] = { id, side, type: unit.unit, models: [], placed: true, reserve: null, gone: null, legion }
  models.forEach((m, i) => { const mid = `${id}m${i}`; state.models[mid] = { id: mid, unit: id, home: id, side, ...m, x: spots[i][0], y: spots[i][1], f: spots[i][2] ?? -Math.PI / 2, w: 1, alive: true }; state.units[id].models.push(mid) }); return id
}
const wedge = (x, y, n, gap, f, dir = 1) => Array.from({ length: n }, (_, i) => { const row = i < 1 ? 0 : i < 3 ? 1 : i < 6 ? 2 : 3, first = [0, 1, 3, 6][row], wide = [1, 2, 3, 4][row]; return [x + (i - first - (wide - 1) / 2) * gap, y + row * gap * 0.92 * dir, f] })

/** A state for the stage: your force at `here`, the enemy at every battle now open. */
export function theatreState({ here, targets = [], roster = [], legion = 'salamanders' }) {
  const state = { board: 'theatre', table: TABLE, sides: [{ legion }, { legion: 'sonsOfHorus' }], units: {}, models: {}, objectives: Object.values(CAMPAIGN).map(m => ({ id: m.id, ...spotOf(m.id) })), strikes: [], turn: 0 }
  const lead = roster.find(u => UNITS[u.unit].character), squad = roster.find(u => UNITS[u.unit].role === 'Troops'), big = roster.find(u => UNITS[u.unit].role === 'War-Engine') || roster.find(u => u.unit === 'saturnineTerminators'), at = here || { x: 4, y: 38 }, x = Math.max(4, at.x - 3.4), y = Math.min(H - 5, at.y + 3)
  if (squad) people(state, 0, { unit: squad.unit, size: squad.size, options: squad.options }, wedge(x, y, Math.min(6, squad.alive || squad.size), 1.5, -0.7), squad.legion); if (lead) people(state, 0, { unit: lead.unit, options: lead.options }, [[x + 1.5, y - 1.5, -0.7]], lead.legion); if (big) people(state, 0, { unit: big.unit, size: big.size, options: big.options }, [[x - 3.4, y + 0.6, -0.7]], big.legion)
  for (const id of targets) { const m = CAMPAIGN[id], s = spotOf(id), e = m.enemy.entries[0]; people(state, 1, { unit: e.unit, size: e.size, options: e.options }, wedge(s.x + 2.4, s.y - 2, 3, 1.5, Math.PI / 2, -1), e.legion || m.enemy.legion) }
  return state
}

/** Draw the way travelled and the way open. `done`: ids in order, `next`: ids open now. */
export function drawWay(stage, done, next, focus) {
  const s = stage.strips, land = { x: 3.6, y: 40.4 }, stops = [land, ...done.map(spotOf)], bend = (a, b, k = 0.12) => Array.from({ length: 13 }, (_, i) => { const t = i / 12, dx = b.x - a.x, dy = b.y - a.y, w = Math.sin(t * Math.PI) * k; return [a.x + dx * t - dy * w, a.y + dy * t + dx * w] }), trim = p => p.slice(1, -1); s.clear()
  for (let i = 1; i < stops.length; i += 1) s.line(trim(bend(stops[i - 1], stops[i], i % 2 ? 0.12 : -0.12)), rgb('#c9954a'), { width: 0.16, alpha: 0.85, lift: 0.14 })
  for (const id of next) { const path = trim(bend(stops[stops.length - 1], spotOf(id), -0.1)); s.line(path, rgb(id === focus ? '#ffd98a' : '#b08a4e'), { width: id === focus ? 0.2 : 0.13, style: 1, lift: 0.14 }); s.arrow(path, rgb(id === focus ? '#ffd98a' : '#b08a4e'), { width: 0.18 }) }
  s.commit(); const o = stage.overlay; o.begin(); for (const step of ORDER.flat()) { const p = spotOf(step), won = done.includes(step), open = next.includes(step); o.circle(p.x, p.y, open ? 2.3 : 1.7, open ? '#ffd98a' : won ? '#c9954a' : '#cfc3a8', { width: open ? 0.16 : 0.08, dash: open || won ? null : [0.3, 0.35], alpha: open ? 1 : 0.6, fill: open ? 0.16 : 0.05 }) } o.end(); stage.nudge = true
}
