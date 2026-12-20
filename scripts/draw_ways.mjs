/**
 * Draws the roads and rivers armies can travel, for War of the Ring and The Iron Throne.
 *
 *   node scripts/draw_ways.mjs [--preview <folder>] [middle-earth | westeros]
 *
 * The lists below name each road and river and the places (or map % points) it passes. The script
 * finds the line between them: rivers follow the blue paint on the map art; roads look for easy
 * ground, keeping out of the sea and around mountains where they can. Run it again after changing
 * a list or the art. Needs `npm install` in frontend/ (it uses the pngjs package from there).
 *
 * Writes backend/src/main/resources/<map>-ways.json. Coordinates are map percentages.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { PNG } = createRequire(path.join(ROOT, 'frontend/package.json'))('pngjs')
// The working grid: 2048 cells across, and as tall as the map's shape (Middle-earth 2:1, Westeros square).
let W = 2048
let H = 1024
const SEA = 1
const WATER = 2

const MAPS = {
  'middle-earth': {
    art: 'frontend/public/map-assets/middle-earth/map.png',
    terrain: 'terrain/middle-earth.json',
    places: () => read('backend/src/main/resources/map-seed-data.json').middleEarthPlaces,
    roads: {
      'East Road': ['Grey Havens', 'Hobbiton', 'Bree', 'Weathertop', 'Rivendell'],
      'Greenway': ['Fornost', 'Bree', [28.4, 42.5], [23.5, 54], [30.8, 65.6], [38, 63.2], 'Isengard', 'Edoras'],
      'Deeping Road': ['Edoras', 'Helm’s Deep'],
      'Great West Road': ['Edoras', 'Minas Tirith', 'Osgiliath', [64.5, 74.6], [69, 73.6], 'Minas Morgul'],
      'Harad Road': ['Black Gate', [67, 55.8], [60.2, 67], 'Osgiliath', 'Pelargir', 'Umbar'],
      'Old Forest Road': ['Rivendell', [45.5, 28.2], [51.2, 31], [58, 35.5], 'Mirkwood', 'Lake-town', 'Dale', 'Erebor'],
      'Dimrill Road': ['Moria', 'Lothlórien'],
      'Road to Rhûn': ['Black Gate', 'Rhûn'],
      'Sauron’s Road': ['Black Gate', [79.8, 55.6], [83.2, 57], [85.4, 60], 'Barad-dûr'],
    },
    rivers: {
      'Anduin': [[58.4, 11], [51.5, 19], [50.5, 33], [50.1, 48], [52, 52.2], [58, 64], [59.8, 76], [55.8, 87]],
      'Brandywine': [[29, 21.5], [30.2, 26], [26.5, 29.4], [23.3, 25.8]],
      'Lhûn': [[22.8, 26.2], [17, 27], [15.6, 32.5]],
      'Greyflood': [[33, 33.5], [28, 42], [25, 46.6], [20.8, 48.6]],
      'Entwash': [[30.6, 67.2], [37, 61], [43, 54.5], [50.3, 51.6]],
      'Isen': [[27.2, 66.1], [21.8, 74.5], [18.6, 81.5]],
      'Running River': [[72.7, 15], [69.3, 20.8], [75, 25], [80.2, 30], [77.5, 37], [72, 43.8]],
      'Redwater': [[80.6, 30], [83, 25.3], [87, 24.7]],
    },
  },
  westeros: {
    ratio: 1,
    art: 'frontend/public/map-assets/westeros/map.png',
    terrain: 'backend/src/main/resources/westeros-terrain.json',
    mask: 'backend/src/main/resources/westeros-land-mask.png',
    places: () => read('backend/src/main/resources/westeros-map.json').places,
    roads: {
      'Kingsroad': ['Castle Black', 'Winterfell', 'Moat Cailin', 'The Twins', 'Harrenhal', "King's Landing", "Storm's End"],
      'White Harbor Road': ['Moat Cailin', 'White Harbor'],
      'Wolfswood Road': ['Winterfell', 'Deepwood Motte'],
      'Dreadfort Road': ['Winterfell', 'The Dreadfort'],
      'River Road': ['Harrenhal', 'Riverrun', 'Casterly Rock'],
      'High Road': ['Harrenhal', 'The Eyrie'],
      'Goldroad': ['Casterly Rock', 'Stoney Sept', "King's Landing"],
      'Roseroad': ["King's Landing", 'Bitterbridge', 'Highgarden', 'Oldtown'],
      'Ocean Road': ['Casterly Rock', 'Lannisport', 'Highgarden'],
      'Boneway': ["Storm's End", 'Yronwood', 'Sunspear'],
      "Prince's Pass": ['Highgarden', 'Yronwood'],
      'Starfall Road': ['Yronwood', 'Starfall'],
      'Valyrian Road': ['Pentos', 'Norvos', 'Qohor'],
      'Braavos Road': ['Braavos', 'Pentos'],
      'Myr Road': ['Pentos', 'Myr'],
      'Demon Road': ['Volantis', 'Astapor', 'Yunkai', 'Meereen'],
      'Volantene Road': ['Myr', 'Volantis'],
    },
    // Traced on the square map of December 2026: rough bends; the script follows the blue paint.
    rivers: {
      'White Knife': [[31.7, 17.8], [33, 20.4], [34.6, 22.3]],
      'Last River': [[40.7, 24.9], [41.9, 27.1], [39.8, 32.6], [37.3, 36.5], [38.5, 39.6], [37, 42], [37.2, 44.5]],
      'Fever River': [[23, 30.5], [27.9, 31.3], [29.1, 32.9], [33, 35.1], [36.2, 35.5]],
      'Trident': [[36.4, 48.1], [32.5, 51.7], [34.9, 55.2], [35.6, 59.9], [31.7, 62.3]],
      'Blackwater': [[41.1, 52], [40.8, 58], [39.2, 60.7], [35.6, 61.5]],
      'Mander': [[31.7, 62.3], [21.9, 68.6], [16.8, 73.3], [14.4, 74.1]],
      'Honeywine': [[18, 75.3], [26.6, 76.4], [31.7, 77.6]],
    },
  },
}

function read(file) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/^\uFEFF/, ''))
}

/** The art at working size: one averaged colour per cell. */
function loadArt(file) {
  const png = PNG.sync.read(fs.readFileSync(path.join(ROOT, file)))
  const out = new Uint8Array(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.floor(x * png.width / W)
    const sy = Math.floor(y * png.height / H)
    for (let c = 0; c < 3; c++) {
      const at = (dx, dy) => png.data[((Math.min(png.height - 1, sy + dy)) * png.width + Math.min(png.width - 1, sx + dx)) * 4 + c]
      out[(y * W + x) * 3 + c] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4
    }
  }
  return out
}

/** SEA for open water (and lakes), WATER for thin water: rivers. */
function findWater(art, maskFile) {
  const blue = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) {
    const [r, g, b] = [art[i * 3], art[i * 3 + 1], art[i * 3 + 2]]
    blue[i] = b > r + 28 && b > g - 12 && g > r + 12 ? 1 : 0
  }
  const result = new Uint8Array(W * H)
  if (maskFile) {
    const mask = PNG.sync.read(fs.readFileSync(path.join(ROOT, maskFile)))
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (Math.floor(y * mask.height / H) * mask.width + Math.floor(x * mask.width / W)) * 4
      result[y * W + x] = mask.data[i] === 0 ? SEA : blue[y * W + x] ? WATER : 0
    }
    return result
  }
  // Open water is where a 23-cell square is nearly all blue; grow it back to the shore.
  const total = new Uint32Array((W + 1) * (H + 1))
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    total[(y + 1) * (W + 1) + x + 1] = blue[y * W + x] + total[y * (W + 1) + x + 1] + total[(y + 1) * (W + 1) + x] - total[y * (W + 1) + x]
  }
  const share = (x, y, r, grid) => {
    const [x0, y0, x1, y1] = [Math.max(0, x - r), Math.max(0, y - r), Math.min(W, x + r + 1), Math.min(H, y + r + 1)]
    return (grid[y1 * (W + 1) + x1] - grid[y0 * (W + 1) + x1] - grid[y1 * (W + 1) + x0] + grid[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0))
  }
  const open = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    open[y * W + x] = share(x, y, 11, total) > 0.93 || x < W * 0.03 || x > W * 0.98 ? 1 : 0
  }
  const grown = new Uint32Array((W + 1) * (H + 1))
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    grown[(y + 1) * (W + 1) + x + 1] = open[y * W + x] + grown[y * (W + 1) + x + 1] + grown[(y + 1) * (W + 1) + x] - grown[y * (W + 1) + x]
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    result[y * W + x] = share(x, y, 13, grown) > 0 && (blue[y * W + x] || open[y * W + x]) ? SEA : blue[y * W + x] ? WATER : 0
  }
  return result
}

function roadCosts(water, terrain) {
  const cost = new Float32Array(W * H).fill(1)
  const price = { mountain: 5, volcanic: 1.6, forest: 2.2, snow: 1.1 }
  for (const region of terrain.regions) {
    const value = price[region.terrainType]
    if (!value) continue
    const radius = H * region.brushSize / 200 + 1
    const points = region.points.map(p => [p.x / 100 * W, p.y / 100 * H])
    for (let i = 0; i < points.length; i++) {
      const a = points[i]
      const b = points[Math.min(i + 1, points.length - 1)]
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2))
      for (let s = 0; s <= steps; s++) {
        const cx = a[0] + (b[0] - a[0]) * s / steps
        const cy = a[1] + (b[1] - a[1]) * s / steps
        for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(H - 1, cy + radius); y++) {
          for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(W - 1, cx + radius); x++) {
            if (Math.hypot(x - cx, y - cy) <= radius) cost[y * W + x] = Math.max(cost[y * W + x], value)
          }
        }
      }
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    if (water[i] === SEA) cost[i] = Infinity
    else if (water[i] === WATER) cost[i] = 6
    else {
      for (let d = 2; d <= 6; d += 2) { // Keep a little way off the shore.
        if ([[d, 0], [-d, 0], [0, d], [0, -d]].some(([dx, dy]) => water[(y + dy) * W + x + dx] === SEA)) { cost[i] += 2.5; break }
      }
    }
  }
  return cost
}

function riverCosts(water) {
  const cost = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    if (water[i] === SEA) { cost[i] = 2.5; continue }
    if (water[i] !== WATER) { cost[i] = 14; continue }
    const around = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => water[(y + dy) * W + x + dx]).length
    cost[i] = 1 + (4 - around) * 0.4 // Prefer midstream.
  }
  return cost
}

/** Cheapest path between two cells (Dijkstra on an 8-way grid). */
function trace(cost, from, to) {
  const start = cell(from)
  const goal = cell(to)
  const best = new Float64Array(W * H).fill(Infinity)
  const back = new Int32Array(W * H).fill(-1)
  const heap = [[0, start]]
  best[start] = 0
  const push = item => {
    let i = heap.push(item) - 1
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p }
  }
  const pop = () => {
    const top = heap[0]
    const last = heap.pop()
    if (heap.length) {
      heap[0] = last
      for (let i = 0; ;) {
        let m = i
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c
        if (m === i) break
        ;[heap[m], heap[i]] = [heap[i], heap[m]]
        i = m
      }
    }
    return top
  }
  while (heap.length) {
    const [value, at] = pop()
    if (at === goal) break
    if (value > best[at]) continue
    const x = at % W
    const y = (at - x) / W
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || x + dx < 0 || x + dx >= W || y + dy < 0 || y + dy >= H) continue
      const next = (y + dy) * W + x + dx
      const step = next === goal || value === 0 ? Math.min(cost[next], 20) : cost[next]
      const total = value + step * Math.hypot(dx, dy)
      if (total < best[next]) { best[next] = total; back[next] = at; push([total, next]) }
    }
  }
  if (back[goal] < 0) throw new Error(`No way from ${from} to ${to}`)
  const cells = []
  for (let at = goal; at >= 0; at = back[at]) cells.unshift([at % W, Math.floor(at / W)])
  return cells
}
const cell = ([x, y]) => Math.min(H - 1, Math.round(y / 100 * H)) * W + Math.min(W - 1, Math.round(x / 100 * W))

function simplify(points, eps) {
  if (points.length < 3) return points
  const [a, b] = [points[0], points[points.length - 1]]
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const norm = Math.hypot(dx, dy)
  let far = 0
  let at = 0
  for (let i = 1; i < points.length - 1; i++) {
    const d = norm ? Math.abs(dx * (points[i][1] - a[1]) - dy * (points[i][0] - a[0])) / norm : Math.hypot(points[i][0] - a[0], points[i][1] - a[1])
    if (d > far) { far = d; at = i }
  }
  if (far <= eps) return [a, b]
  return [...simplify(points.slice(0, at + 1), eps).slice(0, -1), ...simplify(points.slice(at), eps)]
}

/** Rounds the corners, keeping both ends (Chaikin). */
function soften(points) {
  for (let turn = 0; turn < 2 && points.length > 2; turn++) {
    const next = [points[0]]
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]]
      if (i > 0) next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25])
      if (i < points.length - 2) next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75])
    }
    next.push(points[points.length - 1])
    points = next
  }
  return points
}

function draw(key, previewFolder) {
  const map = MAPS[key]
  H = Math.round(W * (map.ratio || 0.5))
  const art = loadArt(map.art)
  const water = findWater(art, map.mask)
  const costs = { road: roadCosts(water, read(map.terrain)), river: riverCosts(water) }
  const places = new Map(map.places().map(place => [place.name, [place.x, place.y]]))
  const ways = []
  const problems = []
  for (const [kind, list] of [['road', map.roads], ['river', map.rivers]]) {
    for (const [name, stops] of Object.entries(list)) {
      const at = stops.map(stop => {
        const point = typeof stop === 'string' ? places.get(stop) : stop
        if (!point) throw new Error(`${name}: no place called ${stop}`)
        return point
      })
      let points = []
      for (let i = 1; i < at.length; i++) {
        const leg = trace(costs[kind], at[i - 1], at[i]).map(([x, y]) => [x / W * 100, y / H * 100])
        if (kind === 'road' || i === 1) leg[0] = at[i - 1]
        if (kind === 'road' || i === at.length - 1) leg[leg.length - 1] = at[i]
        points.push(...(points.length ? leg.slice(1) : leg))
      }
      // Rivers are smoothed as one line; a road keeps exactly to each place it serves.
      const px = points.map(([x, y]) => [x / 100 * W, y / 100 * H])
      const pieces = []
      if (kind === 'road') {
        let from = 0
        for (let i = 1; i < at.length; i++) {
          if (typeof stops[i] !== 'string' && i < at.length - 1) continue
          const to = px.findIndex((p, n) => n > from && Math.hypot(p[0] - at[i][0] / 100 * W, p[1] - at[i][1] / 100 * H) < 0.01)
          pieces.push(px.slice(from, to + 1))
          from = to
        }
      } else pieces.push(px)
      const line = pieces.flatMap((piece, i) => simplify(soften(simplify(piece, kind === 'road' ? 2.2 : 1.4)), 0.3).slice(i ? 1 : 0))
        .map(([x, y]) => [+(x / W * 100).toFixed(3), +(y / H * 100).toFixed(3)])
      if (kind === 'road') {
        const wet = line.slice(1).filter((p, i) => {
          for (let s = 0; s <= 8; s++) {
            const q = [line[i][0] + (p[0] - line[i][0]) * s / 8, line[i][1] + (p[1] - line[i][1]) * s / 8]
            if (water[cell(q)] === SEA) return true
          }
          return false
        })
        if (wet.length) problems.push(`${name} touches the sea near ${wet.slice(0, 3).map(p => p.join(',')).join(' and ')}`)
        // Later roads join this one where they can, rather than running beside it.
        for (let i = 0; i < line.length; i++) costs.road[cell(line[i])] = Math.min(costs.road[cell(line[i])], 0.5)
        for (let i = 1; i < px.length; i++) costs.road[Math.round(px[i][1]) * W + Math.round(px[i][0])] = Math.min(0.55, costs.road[Math.round(px[i][1]) * W + Math.round(px[i][0])])
      }
      ways.push({ name, kind, places: stops.filter(stop => typeof stop === 'string'), points: line })
    }
  }
  const body = ways.map(way => '    ' + JSON.stringify(way)).join(',\n')
  const out = `backend/src/main/resources/${key}-ways.json`
  fs.writeFileSync(path.join(ROOT, out), `{\n  "mapKey": "${key}",\n  "source": "Generated by scripts/draw_ways.mjs",\n  "ways": [\n${body}\n  ]\n}\n`)
  console.log(`${out}: ${ways.length} ways, ${ways.reduce((n, way) => n + way.points.length, 0)} points`)
  problems.forEach(problem => console.log('  CHECK', problem))
  if (previewFolder) preview(key, art, ways, places, previewFolder)
}

function preview(key, art, ways, places, folder) {
  const png = new PNG({ width: W, height: H })
  for (let i = 0; i < W * H; i++) { for (let c = 0; c < 3; c++) png.data[i * 4 + c] = art[i * 3 + c]; png.data[i * 4 + 3] = 255 }
  const dot = (x, y, r, color) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const [px, py] = [Math.round(x + dx), Math.round(y + dy)]
      if (dx * dx + dy * dy > r * r || px < 0 || py < 0 || px >= W || py >= H) continue
      color.forEach((value, c) => { png.data[(py * W + px) * 4 + c] = value })
    }
  }
  for (const layer of [0, 1]) for (const way of ways) for (let i = 1; i < way.points.length; i++) {
    const [a, b] = [way.points[i - 1], way.points[i]].map(p => [p[0] / 100 * W, p[1] / 100 * H])
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))
    for (let s = 0; s <= n; s++) dot(a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n, layer ? 1 : 3, !layer ? [20, 12, 6] : way.kind === 'road' ? [255, 214, 92] : [120, 235, 255])
  }
  for (const [x, y] of places.values()) { dot(x / 100 * W, y / 100 * H, 5, [0, 0, 0]); dot(x / 100 * W, y / 100 * H, 3, [255, 255, 255]) }
  fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(path.join(folder, `${key}-ways.png`), PNG.sync.write(png))

}

const args = process.argv.slice(2)
const flag = args.indexOf('--preview')
const folder = flag >= 0 ? args.splice(flag, 2)[1] : null
for (const key of args.length ? args : Object.keys(MAPS)) draw(key, folder)
