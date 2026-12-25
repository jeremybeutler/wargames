/**
 * Battlefields, in inches. Rules and renderer both read these, so nothing on screen lies about the rules.
 * Every layout here is an original design for this campaign, not a published Games Workshop map.
 * Side 0 starts toward high y (nearest the camera). See engine/terrain.js for what each list means.
 */
import { ringPoly, boxPoly } from '../engine/geometry.js'
import { cos, hypot, sin } from '../engine/exact.js'

const box = (kind, x, y, w, d, rot, h, name, more) => ({ kind, x, y, w, d, rot, h, name, ...more })
const drum = (kind, x, y, r, h, name, more) => ({ kind, x, y, r, h, name, ...more })
const area = (kind, cls, poly, h, name, more) => ({ kind, cls, poly, h, name, ...more })
const crater = (x, y, r, rot = 0) => ({ ...area('crater', 'light', ringPoly(x, y, r, 12, r * 0.86, rot), 1, 'Shell crater'), x, y, r })
const rubble = (x, y, w, d, rot, name = 'Rubble') => ({ ...area('rubble', 'light', ringPoly(x, y, w / 2, 11, d / 2, rot), 1.2, name), x, y, r: Math.min(w, d) / 2 })
const wreckage = (x, y, w, d, rot, name = 'Burnt-out wreckage') => ({ ...area('wreckage', 'medium', boxPoly({ x, y, w, d, rot }), 3, name), x, y, w, d, rot })
const barricade = (x, y, w, rot) => ({ ...area('barricade', 'medium', boxPoly({ x, y, w, d: 2.2, rot }), 1.2, 'Defence line'), x, y, w, d: 2.2, rot })
const pod = (x, y, rot = 0) => drum('pod', x, y, 1.9, 5.6, 'Drop pod', { rot })
const rock = (x, y, r, h, rot = 0) => drum('rock', x, y, r, h, 'Basalt outcrop', { rot })
const hull = (x, y, rot, legion = 0) => box('hull', x, y, 5.6, 3.4, rot, 2.9, 'Wrecked Rhino', { legion })
const crate = (x, y, rot = 0, n = 1) => box('crate', x, y, 4.4, 2.1, rot, n > 1 ? 4 : 2.1, 'Supply container', { n })
const pipe = (x, y, w, rot) => box('pipe', x, y, w, 1.3, rot, 2, 'Coolant main')

/** Both sides of a line, as one polygon. */
function strip(path, width) {
  const left = [], right = []
  path.forEach(([x, y], i) => {
    const [ax, ay] = path[Math.max(0, i - 1)], [bx, by] = path[Math.min(path.length - 1, i + 1)], len = hypot(bx - ax, by - ay)
    const nx = -(by - ay) / len * width / 2, ny = (bx - ax) / len * width / 2
    left.push([x + nx, y + ny]); right.unshift([x - nx, y - ny])
  })
  return [...left, ...right]
}
const trenchLine = (path, width = 3.4, depth = 0.9) => ({ trench: { path, width, depth }, area: area('trench', 'medium', strip(path, width), 1.2, 'Trench', { path, width }) })

/** A ruined building: medium area terrain with standing walls. `walls` lists pieces of each side as fractions. */
function ruin(x, y, w, d, rot, h, walls, name) {
  const a = rot * Math.PI / 180, c = cos(a), s = sin(a), solids = [], T = 0.55
  const put = (u, v, len, turn, height) => solids.push(box('wall', x + u * c - v * s, y + u * s + v * c, len, T, rot + turn, height, 'Ruined wall', { ruin: name }))
  for (const [side, pieces] of Object.entries(walls)) for (const [from, to, tall = 1] of pieces) {
    const along = side === 'n' || side === 's' ? w : d, mid = ((from + to) / 2 - 0.5) * along, len = (to - from) * along
    if (side === 'n') put(mid, -d / 2, len, 0, h * tall)
    if (side === 's') put(mid, d / 2, len, 0, h * tall)
    if (side === 'w') put(-w / 2, mid, len, 90, h * tall)
    if (side === 'e') put(w / 2, mid, len, 90, h * tall)
    if (side === 'm') put(0, mid * d / along, len, 90, h * tall)
  }
  return { solids, area: { ...area('ruin', 'medium', boxPoly({ x, y, w: w + 0.6, d: d + 0.6, rot }), 3.4, name), x, y, w, d, rot } }
}

function board(id, name, w, h, { ruins = [], trenches = [], solids = [], areas = [], hills = [], decor = [], ...more }) {
  return { id, name, w, h, hills, trenches: trenches.map(t => t.trench), solids: [...solids, ...ruins.flatMap(r => r.solids)],
    areas: [...areas, ...ruins.map(r => r.area), ...trenches.map(t => t.area)], decor, ...more }
}
const fire = (x, y, s = 1) => ({ kind: 'fire', x, y, s })
const smoke = (x, y, s = 1) => ({ kind: 'smoke', x, y, s })

const list = [
  board('sand', 'The Black Sand', 48, 40, {
    blurb: 'Loose volcanic ash around a wrecked relay post. Little cover, long views, and nowhere to hide a drop pod.',
    hills: [{ x: 24, y: 3, rx: 25, ry: 9, h: 1.8, edge: 0.7 }, { x: 3, y: 22, rx: 9, ry: 11, h: 1.5, edge: 0.8 }, { x: 46, y: 27, rx: 8, ry: 9, h: 1.3, edge: 0.8 }],
    ruins: [ruin(24, 18.5, 10, 8, 7, 4.2, { n: [[0, 0.42], [0.72, 1, 0.6]], w: [[0, 0.62]], e: [[0.45, 1, 0.8]], s: [[0, 0.22, 0.5]] }, 'Relay post')],
    solids: [drum('mast', 25.6, 17.6, 0.7, 11, 'Relay mast'), pod(9, 33, 20), pod(39, 34, 75), hull(38.5, 13, 24, 1), rock(8, 12, 1.9, 3.4, 40), rock(42.5, 21.5, 1.5, 2.6, 10), crate(14.5, 25.5, 28)],
    areas: [crater(12.5, 19.5, 3), crater(34.5, 24, 3.1, 40), crater(17, 9.5, 2.6, 80), crater(31, 8.5, 2.8), barricade(24, 27.8, 9, -4), rubble(40, 28.5, 6, 4, 20)],
    decor: [fire(38.5, 13, 1.2), smoke(38.5, 13, 1.2), smoke(9, 33, 0.7), fire(25, 20.5, 0.6)] }),

  board('works', 'The Outer Works', 60, 44, {
    blurb: 'A zig-zag trench with two bunkers and one gate. The dead ground on the left is slow; the right is quick and well covered by fire.',
    hills: [{ x: 30, y: 2, rx: 34, ry: 9, h: 2.2, edge: 0.75 }, { x: 5, y: 31, rx: 10, ry: 8, h: 1.7, edge: 0.8 }, { x: 53, y: 28, rx: 10, ry: 6, rot: 20, h: 1.5, edge: 0.8 }],
    trenches: [trenchLine([[3, 15], [13, 12.5], [21, 15.5], [27, 14]]), trenchLine([[33, 14], [39, 15.5], [47, 12.5], [57, 15]])],
    ruins: [ruin(13, 27, 8, 7, -12, 3.8, { n: [[0, 0.55]], e: [[0.3, 1, 0.7]], w: [[0, 0.3], [0.62, 1]] }, 'Pump house'), ruin(45, 29, 9, 7, 14, 4.4, { w: [[0, 0.7]], s: [[0.35, 1]], n: [[0.6, 1, 0.6]] }, 'Ore office')],
    solids: [box('bunker', 9, 7.5, 6, 4.6, -10, 3.2, 'Trench bunker'), box('bunker', 51, 7.5, 6, 4.6, 10, 3.2, 'Trench bunker'), box('gate', 26.2, 9.5, 1.6, 2.4, 0, 5.5, 'Gate pier'), box('gate', 33.8, 9.5, 1.6, 2.4, 0, 5.5, 'Gate pier'),
      hull(30, 22, 72, 0), hull(24.5, 33.5, -18, 0), rock(37.5, 22.5, 1.6, 2.8), rock(4, 22, 1.8, 3.2, 60), pod(36, 38, 10), crate(20.5, 6.5, 80)],
    areas: [crater(22, 24.5, 3.1), crater(37, 28.5, 2.8, 30), crater(30, 32, 2.6, 70), crater(52, 21.5, 2.7), crater(10, 20.5, 2.5, 15), barricade(30, 16.8, 6, 0), wreckage(41.5, 6.5, 7, 4.5, -8, 'Collapsed store')],
    decor: [fire(30, 22, 1.3), smoke(30, 22, 1.4), smoke(41.5, 6.5, 0.9), fire(24.5, 33.5, 0.8), { kind: 'wire', path: [[4, 18.2], [13, 16], [21, 19], [26, 18]] }, { kind: 'wire', path: [[34, 18], [39, 19], [47, 16], [56, 18.4]] }] }),

  board('guns', 'The Guns of Urgall', 72, 48, {
    blurb: 'Three batteries on a stone shelf. Pipes and slag cover the way in on the flanks; the centre is a street with nowhere to stand.',
    hills: [{ x: 36, y: 5, rx: 42, ry: 13, h: 3, edge: 0.3, square: true }, { x: 5, y: 34, rx: 11, ry: 8, h: 1.6, edge: 0.8 }, { x: 68, y: 33, rx: 10, ry: 9, h: 1.7, edge: 0.8 }],
    ruins: [ruin(20, 27, 10, 10, 6, 5, { n: [[0, 0.35], [0.6, 1, 0.7]], e: [[0, 0.45]], w: [[0.3, 1, 0.8]], s: [[0.55, 1]] }, 'Slag foundry'), ruin(53, 26.5, 10, 9, -9, 4.6, { n: [[0.25, 0.8]], w: [[0, 0.55]], e: [[0.5, 1, 0.6]], s: [[0, 0.35]] }, 'Smelter hall'),
      ruin(36.5, 21.5, 6, 6, 0, 3.6, { w: [[0, 0.6]], n: [[0.4, 1]] }, 'Weigh station')],
    solids: [pipe(8, 21.5, 11, -14), pipe(64, 20.5, 11, 16), pipe(36, 31, 9, 4), drum('tank', 31, 38.5, 1.9, 4.2, 'Fuel tank'), drum('tank', 45, 36.5, 1.9, 4.2, 'Fuel tank'), hull(28, 19.5, 100, 0), hull(61, 36, 34, 0), rock(12, 37, 1.9, 3.4), crate(44, 15.8, 10, 2), crate(25, 11.5, -12),
      box('bunker', 47.5, 5, 6, 4.4, 0, 3.2, 'Fire control bunker'), pod(22, 41, 30), pod(52, 42, 80)],
    areas: [crater(36, 26.5, 3), crater(11, 28.5, 3, 40), crater(62, 28, 3, 10), crater(43, 42, 2.6), barricade(14, 14.6, 8, -3), barricade(36, 13.6, 8, 0), barricade(58, 14.6, 8, 3), rubble(29.5, 32.5, 6, 4, 20, 'Slag heap'), rubble(45, 31, 6, 4.4, -30, 'Slag heap')],
    decor: [smoke(31, 38.5, 1), fire(28, 19.5, 1.2), smoke(28, 19.5, 1.3), smoke(20, 26, 0.8), fire(54, 27, 0.7), smoke(61, 36, 1)] }),

  board('slope', 'The Long Slope', 56, 48, {
    blurb: 'Terraces cut into the crater wall, climbing to a breach in the fortress. Every step up is a better place to shoot from.',
    hills: [{ x: 28, y: 6, rx: 36, ry: 11, h: 4.6, edge: 0.26, square: true }, { x: 28, y: 14, rx: 34, ry: 11, h: 2.3, edge: 0.22, square: true }, { x: 7, y: 36, rx: 11, ry: 7, h: 1.6, edge: 0.8 }, { x: 50, y: 37, rx: 9, ry: 7, h: 1.5, edge: 0.8 }],
    ruins: [ruin(14, 21, 8, 6, 5, 3.8, { n: [[0, 0.7]], w: [[0, 0.5]], e: [[0.5, 1, 0.6]] }, 'Lower revetment'), ruin(43, 20.5, 8, 6, -7, 3.8, { n: [[0.3, 1]], e: [[0, 0.5]], w: [[0.5, 1, 0.6]] }, 'Upper revetment')],
    solids: [box('fortress', 11.5, 3, 21, 3, 0, 8, 'Fortress wall'), box('fortress', 44.5, 3, 21, 3, 0, 8, 'Fortress wall'), drum('tower', 23, 3.6, 2.4, 11, 'Broken tower'), drum('tower', 33, 3.6, 2.4, 11, 'Broken tower'),
      hull(28, 28, 95, 0), rock(4.5, 27, 2, 3.6), rock(51.5, 28, 2, 3.6, 70), rock(21, 37, 1.6, 3), crate(35.5, 35.5, 30), hull(41, 32, -35, 0), pod(12, 43, 15)],
    areas: [barricade(17, 12, 9, 3), barricade(39, 12, 9, -3), crater(28, 20.5, 3), crater(21, 29.5, 2.8, 30), crater(34, 27, 2.6), crater(47, 29, 2.4, 50), rubble(28, 6.2, 7, 5, 0, 'The breach'), rubble(9.5, 31.5, 5, 4, 10)],
    decor: [fire(28, 28, 1.1), smoke(28, 28, 1.2), smoke(28, 4, 1.4), fire(25.4, 6, 0.8), fire(41, 32, 0.8)] }),

  board('aid', 'The Apothecarion', 52, 44, {
    blurb: 'A dressing station between grounded landers. The wounded cannot be moved far, and there are three ways in.',
    hills: [{ x: 26, y: 1, rx: 30, ry: 9, h: 2, edge: 0.8 }, { x: 49, y: 20, rx: 8, ry: 10, h: 1.7, edge: 0.8 }, { x: 2, y: 25, rx: 8, ry: 9, h: 1.7, edge: 0.8 }],
    ruins: [ruin(26, 30.5, 11, 8, 0, 3.8, { s: [[0, 0.38], [0.64, 1]], w: [[0.35, 1]], e: [[0.35, 1]], n: [[0, 0.24, 0.6], [0.78, 1, 0.6]] }, 'Dressing station')],
    solids: [pod(12.5, 33, 0), pod(40, 33.5, 40), box('lander', 26, 40.6, 12, 4.4, 0, 6, 'Grounded lander'), hull(15, 19, 38, 0), hull(38, 20, -28, 1), crate(20.5, 24.5, 8), crate(32.5, 24.8, -14), rock(26, 13.5, 2, 3.6), rock(7, 14, 1.7, 3), rock(45.5, 11.5, 1.8, 3.2), crate(7.5, 38.5, 85, 2), crate(45, 38.5, 95, 2)],
    areas: [barricade(26, 22.6, 7, 0), barricade(9.5, 26.6, 6, 24), barricade(43, 26.6, 6, -24), crater(26, 17.8, 2.4), crater(19, 9.5, 2.9, 20), crater(33.5, 9, 2.8, 60), rubble(45, 30, 5, 4, 0), rubble(6.5, 31.8, 5, 4, 0)],
    decor: [smoke(38, 20, 1.2), fire(38, 20, 1), smoke(15, 19, 1), { kind: 'beacon', x: 26, y: 35.6 }] }),

  board('dropsite', 'The Drop Site', 72, 48, {
    blurb: 'Your own landing zone. The trench faces the fortress because no one expected to need one facing the other way.',
    hills: [{ x: 36, y: 0, rx: 42, ry: 8, h: 2.4, edge: 0.8 }, { x: 14, y: 48, rx: 18, ry: 8, h: 2.6, edge: 0.6 }, { x: 58, y: 48, rx: 18, ry: 8, h: 2.6, edge: 0.6 }],
    trenches: [trenchLine([[14, 18.5], [24, 16], [33, 18.5]]), trenchLine([[39, 18.5], [48, 16], [58, 18.5]])],
    ruins: [ruin(36, 28, 9, 8, 0, 4, { w: [[0, 0.62]], e: [[0.38, 1]], n: [[0.3, 0.75]], s: [[0, 0.3], [0.68, 1]] }, 'Command post')],
    solids: [pod(18, 27, 0), pod(54, 27, 50), pod(27, 37, 20), pod(46, 37.5, 90), box('lander', 9, 32, 11, 4.4, 72, 6, 'Burning lander'), box('lander', 63.5, 32.5, 11, 4.4, 106, 6, 'Grounded lander'), hull(24, 24.5, 12, 0), hull(48, 25, -14, 0), crate(30, 33.6, 0), crate(42.5, 33.2, 90, 2), hull(36, 9.5, 85, 1), rock(17, 9, 1.8, 3.2), rock(56, 9, 1.8, 3.2)],
    areas: [barricade(27.5, 30.8, 6, 90), barricade(44.8, 28.8, 6, 90), barricade(36, 35.6, 8, 0), crater(36, 14.2, 2.8), crater(25, 10, 2.6), crater(47, 10.5, 2.6), crater(20, 34, 2.8, 30), crater(53, 34, 2.7), wreckage(36, 42.4, 8, 5, 6, 'Shattered pods')],
    decor: [fire(9, 32, 1.6), smoke(9, 32, 1.8), fire(36, 42.4, 0.9), smoke(36, 42.4, 1.2), smoke(63.5, 32.5, 0.8), { kind: 'beacon', x: 36, y: 26 }] }),

  board('causeway', 'Causeway of Wrecks', 72, 42, {
    blurb: 'One raised road through a field of dead armour. Speed is on the road and safety is off it.',
    hills: [{ x: 36, y: 21, rx: 46, ry: 6.4, h: 1.3, edge: 0.3, square: true }, { x: 20, y: 2, rx: 14, ry: 7, h: 2.2, edge: 0.7 }, { x: 54, y: 41, rx: 14, ry: 7, h: 2.2, edge: 0.7 }],
    ruins: [ruin(26, 9.5, 8, 7, -6, 4.2, { s: [[0, 0.6]], e: [[0.2, 0.8]], w: [[0, 0.4]] }, 'Toll house'), ruin(46.5, 33, 9, 7, 10, 4.4, { n: [[0.35, 1]], w: [[0, 0.65]], e: [[0.5, 1, 0.7]] }, 'Way station')],
    solids: [hull(19, 21.5, 82, 0), hull(31.5, 19, 24, 0), hull(41.5, 23, -62, 1), hull(53, 20, 96, 0), box('tank', 36.5, 12, 7.5, 4.2, 18, 3.8, 'Dead Land Raider', { shape: 'raider' }), box('tank', 24, 32, 7.5, 4.2, -24, 3.8, 'Dead Land Raider', { shape: 'raider' }), box('tank', 59.5, 10.5, 7.5, 4.2, 58, 3.8, 'Dead Land Raider', { shape: 'raider' }), rock(12, 9, 1.8, 3.2), rock(34, 38, 1.8, 3.2), rock(63, 32, 2, 3.5), crate(10.5, 31.5, 60)],
    areas: [crater(14.5, 15, 2.6), crater(36, 27.8, 2.9), crater(48, 14.5, 2.8), crater(60, 24.8, 2.6), wreckage(15, 34, 7, 5, 20), wreckage(46.5, 6, 7, 5, -10), rubble(27, 25.2, 5, 4, 0), barricade(57.5, 18, 6, 90), barricade(57.5, 25, 5, 90)],
    decor: [fire(19, 21.5, 1), smoke(19, 21.5, 1.3), fire(36.5, 12, 1.3), smoke(36.5, 12, 1.6), smoke(59.5, 10.5, 1.2), fire(24, 32, 0.9), smoke(24, 32, 1), { kind: 'road', y: 21, width: 8.6 }] }),

  board('ships', 'The Last Ships', 72, 48, {
    blurb: 'A basalt shelf just wide enough for one Stormbird. Everything that will ever leave this valley leaves from here.',
    hills: [{ x: 36, y: 42, rx: 25, ry: 11, h: 2.6, edge: 0.28, square: true }, { x: 6, y: 14, rx: 12, ry: 9, h: 2, edge: 0.7 }, { x: 66, y: 14, rx: 12, ry: 9, h: 2, edge: 0.7 }],
    trenches: [trenchLine([[20, 26], [29, 24.5], [36, 26], [43, 24.5], [52, 26]], 3.2, 0.8)],
    ruins: [ruin(15, 32, 8, 7, 10, 4.2, { n: [[0, 0.6]], w: [[0.2, 0.9]], e: [[0.6, 1, 0.6]] }, 'Survey hut'), ruin(57.5, 32, 8, 7, -10, 4.2, { n: [[0.4, 1]], e: [[0.1, 0.8]], w: [[0.6, 1, 0.6]] }, 'Signal hut')],
    solids: [box('stormbird', 36, 43, 17, 6.4, 0, 7, 'Stormbird'), hull(26, 16, 40, 0), hull(47, 15, -20, 1), box('tank', 36, 11, 7.5, 4.2, 8, 3.8, 'Dead Land Raider', { shape: 'raider' }), rock(16, 22, 1.7, 3), rock(56, 22, 1.7, 3), pod(10, 41, 10), pod(62.5, 41, 60), crate(24.6, 35, 80), crate(47.4, 35, 100)],
    areas: [barricade(29.5, 32.6, 6, 0), barricade(42.5, 32.6, 6, 0), crater(36, 19.5, 3), crater(20, 12, 2.7, 30), crater(53.5, 9.5, 2.8), crater(9.5, 25, 2.8), crater(63, 25.5, 2.7), rubble(43.5, 20, 5, 4, 0)],
    decor: [fire(36, 11, 1.2), smoke(36, 11, 1.6), smoke(26, 16, 1), fire(47, 15, 0.8), { kind: 'beacon', x: 36, y: 36.5 }] }),
]
export const BOARDS = Object.fromEntries(list.map(item => [item.id, item]))
/** Rectangles written as zones: x0, y0, x1, y1. */
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]

export { barricade, board, box, crate, crater, drum, fire, hull, pipe, pod, rock, rubble, ruin, smoke, trenchLine, wreckage }
