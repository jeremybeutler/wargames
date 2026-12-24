/**
 * Scenery pieces. Each builder fills the footprint and height its rules entry declares, so nothing you can see
 * is bigger or smaller than what blocks a shot. Windows are blind: walls block sight in the rules, so no holes.
 * Slots, as painted by SCENERY: armour concrete, armour2 dark steel, trim brass, metal steel, accent painted panel,
 * visor lamp, casing gunmetal, leather rust, glow fire-lit, soil ash, rock basalt, rubber soot, bone plaster,
 * blade bright steel, hazard warning paint, rim black.
 */
import { ShapeUtils, Vector2 } from 'three'
import { Kit, hash } from './kit.js'

const HALF = Math.PI / 2
/** A slab with holes, pushed along z. */
function slab(k, outline, holes, depth, edge = 0.6) {
  const all = [outline, ...holes], flat = all.flat(), n = flat.length, z = depth / 2, verts = [...flat.map(p => [...p, -z]), ...flat.map(p => [...p, z])], faces = [], edges = []
  for (const t of ShapeUtils.triangulateShape(outline.map(p => new Vector2(...p)), holes.map(h => h.map(p => new Vector2(...p))))) { faces.push(t.map(i => i + n), [t[2], t[1], t[0]]); edges.push(0, 0) }
  let o = 0
  all.forEach((loop, l) => { loop.forEach((_, i) => { const a = o + i, b = o + (i + 1) % loop.length; faces.push(l ? [b, a, a + n, b + n] : [a, b, b + n, a + n]); edges.push(edge) }); o += loop.length })
  k.add(verts, faces, edges, 24)
}
const arch = (cx, y0, w, h) => { const p = [[cx - w / 2, y0], [cx + w / 2, y0], [cx + w / 2, y0 + h * 0.55]]; for (let i = 1; i < 4; i += 1) p.push([cx + w / 2 * Math.cos(i / 4 * HALF), y0 + h * (0.55 + 0.45 * Math.sin(i / 4 * HALF))]); p.push([cx, y0 + h]); for (let i = 3; i > 0; i -= 1) p.push([cx - w / 2 * Math.cos(i / 4 * HALF), y0 + h * (0.55 + 0.45 * Math.sin(i / 4 * HALF))]); p.push([cx - w / 2, y0 + h * 0.55]); return p }
const lamp = (k, at, s = 1, slot = 'visor') => k.put({ at, scale: s }, () => { k.put({ slot: 'casing' }, () => k.box(0.2, 0.16, 0.2, { b: 0.04 })); k.put({ at: [0, 0, 0.09], slot }, () => k.box(0.12, 0.08, 0.05, { b: 0.015 })) })
const rivets = (k, w, h, z, step = 0.5) => k.fine(() => { for (let x = -w / 2; x <= w / 2 + 0.01; x += step) for (const y of [-h / 2, h / 2]) k.put({ at: [x, y, z], slot: 'metal' }, () => k.ball(0.035, { n: 5, m: 3 })) })
const heap = (k, w, d, n, size, seed, slot = 'rock') => { for (let i = 0; i < n; i += 1) { const a = hash(seed + i * 1.7) * 6.283, r = Math.sqrt(hash(seed + i * 3.1)), s = size * (0.4 + hash(seed + i * 5.3) ** 2 * 0.9); k.put({ at: [Math.cos(a) * r * w / 2, s * 0.25, Math.sin(a) * r * d / 2], rot: [0, a * 5, 0], slot }, () => k.stone(s, seed + i, { n: 6, m: 3 })) } }
const slabBits = (k, w, d, n, seed, slot = 'armour') => { for (let i = 0; i < n; i += 1) k.put({ at: [(hash(seed + i) - 0.5) * w, 0.08 + hash(seed + i * 2) * 0.1, (hash(seed + i * 3) - 0.5) * d], rot: [(hash(seed + i * 4) - 0.5) * 0.7, hash(seed + i * 5) * 6, (hash(seed + i * 6) - 0.5) * 0.7], slot }, () => k.box(0.4 + hash(seed + i * 7) * 0.8, 0.14, 0.3 + hash(seed + i * 8) * 0.5, { b: 0.03 })) }
/** Tracks as a run of plates round a flattened oval in the x-y plane. */
function track(k, len, h, w, n = 26) {
  const r = h / 2, s = len / 2 - r, per = 4 * s + 2 * Math.PI * r
  for (let i = 0; i < n; i += 1) { let t = i / n * per, x, y, a; if (t < 2 * s) { x = -s + t; y = r; a = 0 } else if (t < 2 * s + Math.PI * r) { const q = (t - 2 * s) / r; x = s + Math.sin(q) * r; y = Math.cos(q) * r; a = -q } else if (t < 4 * s + Math.PI * r) { t -= 2 * s + Math.PI * r; x = s - t; y = -r; a = Math.PI } else { const q = (t - 4 * s - Math.PI * r) / r; x = -s - Math.sin(q) * r; y = -Math.cos(q) * r; a = Math.PI - q } k.put({ at: [x, y, 0], rot: [0, 0, a], slot: 'leather' }, () => k.box(per / n * 0.86, 0.12, w, { b: 0.025 })) }
}

const SOLIDS = {
  wall(k, s, seed) {
    const { w, d, h } = s, n = Math.max(3, Math.round(w / 0.9)), top = []
    for (let i = 0; i <= n; i += 1) top.push([w / 2 - i / n * w, h * (0.7 + hash(seed + i * 2.3) * 0.3) * (i === 0 || i === n ? 0.86 : 1)])
    const outline = [[-w / 2, 0], [w / 2, 0], ...top], holes = [], bays = Math.max(1, Math.floor(w / 1.9)), low = Math.min(...top.map(p => p[1])), wh = low - 1.15
    if (w > 1.7 && wh > 0.9) for (let i = 0; i < bays; i += 1) holes.push(arch((i + 0.5) / bays * w - w / 2, 0.75, Math.min(1, w / bays * 0.52), wh))
    k.put({ slot: 'bone' }, () => slab(k, outline, holes, d * 0.82))
    k.put({ at: [0, low * 0.45, 0], slot: 'rubber' }, () => k.box(w - 0.3, low * 0.8, d * 0.3, { b: 0.02 }))
    holes.forEach((hole, i) => {
      const cx = (hole[0][0] + hole[1][0]) / 2, hw = hole[1][0] - hole[0][0]
      for (const z of [-1, 1]) { for (let j = 2; j < hole.length; j += 1) { const a = hole[j - 1], b = hole[j]; k.between([...a, z * d * 0.41], [...b, z * d * 0.41], (q, len) => q.put({ slot: 'armour' }, () => q.box(0.13, len + 0.06, 0.1, { b: 0.025 }))) } k.put({ at: [cx, 0.7, z * d * 0.43], slot: 'armour' }, () => k.box(hw + 0.34, 0.14, 0.2, { b: 0.03 })) }
      k.fine(() => { for (let j = 0; j < 3; j += 1) if (hash(seed + i * 9 + j) > 0.3) k.put({ at: [cx, 1.05 + j * wh * 0.27, d * 0.2], rot: [0, 0, (hash(seed + i + j * 5) - 0.5) * 0.4], slot: 'leather' }, () => k.box(hw * 0.98, 0.15, 0.06, { b: 0.015 })) })
    })
    k.put({ at: [0, 0.22, 0], slot: 'armour' }, () => k.box(w, 0.44, d, { b: 0.06, top: [1, 0.86] }))
    for (let i = 0; i <= bays; i += 1) { const x = (i / bays - 0.5) * (w - 0.36), t = top[Math.min(n, Math.round((0.5 - x / w) * n))][1]; for (const z of [-1, 1]) k.put({ at: [x, t * 0.4, z * d * 0.36], slot: 'armour' }, () => k.box(0.3, t * 0.8, d * 0.3, { b: 0.05, top: [0.86, 0.5] })) }
    k.put({ at: [w * 0.2, low * 0.93, 0], slot: 'armour' }, () => k.box(w * 0.5, 0.13, d * 0.98, { b: 0.03 }))
    k.fine(() => { for (let i = 0; i < 4; i += 1) k.put({ at: [top[i % top.length][0] * 0.8, top[i % top.length][1] - 0.1, 0], rot: [0.2, 0, (hash(seed + i * 7) - 0.5) * 1.4], slot: 'leather' }, () => k.cyl(0.028, 0.028, 0.7, { n: 5 })) })
  },
  pod(k, s) {
    const { r, h } = s
    k.put({ at: [0, 0.35, 0], slot: 'casing' }, () => k.cyl(r * 0.92, r * 0.8, 0.7, { n: 20, b: 0.12 })); k.put({ at: [0, h * 0.42, 0], slot: 'rubber' }, () => k.cyl(r * 0.66, r * 0.5, h * 0.7, { n: 15 }))
    for (let i = 0; i < 5; i += 1) k.put({ rot: [0, i / 5 * Math.PI * 2, 0] }, () => {
      const p = [[-0.72, 0], [0.72, 0], [0.86, h * 0.34], [0.52, h * 0.7], [-0.52, h * 0.7], [-0.86, h * 0.34]]
      k.put({ at: [0, 0.42, r * 0.82], rot: [-0.16, 0, 0] }, () => { k.put({ slot: 'accent' }, () => k.ext(p, 0.2, 0.05)); k.put({ at: [0, 0, 0.09], slot: 'armour2' }, () => k.ext([[-0.42, h * 0.1], [0.42, h * 0.1], [0.5, h * 0.33], [0.3, h * 0.55], [-0.3, h * 0.55], [-0.5, h * 0.33]], 0.08, 0.03)); k.put({ at: [0, h * 0.36, 0.14], slot: 'trim' }, () => k.ring(0.24, 0.045, { n: 14 })); k.put({ at: [0, h * 0.09, 0.12], slot: 'hazard' }, () => k.box(1.1, 0.2, 0.05, { b: 0.015 })) })
      k.put({ rot: [0, Math.PI / 5, 0] }, () => { k.put({ at: [0, h * 0.42, r * 0.74], rot: [-0.15, 0, 0], slot: 'metal' }, () => k.box(0.26, h * 0.76, 0.34, { b: 0.05, top: [0.8, 0.8] })); k.put({ at: [0, 0.2, r * 0.9], slot: 'metal' }, () => k.box(0.42, 0.4, 0.3, { b: 0.07 })); k.put({ at: [0, h * 0.86, r * 0.4], rot: [-0.12, 0, 0], slot: 'accent' }, () => k.box(0.12, h * 0.24, 0.7, { b: 0.04, top: [1, 0.36] })) })
    })
    k.put({ at: [0, h * 0.82, 0], slot: 'casing' }, () => k.cyl(r * 0.56, r * 0.3, h * 0.2, { n: 15, b: 0.08 })); k.put({ at: [0, h * 0.95, 0], slot: 'metal' }, () => k.cyl(r * 0.24, r * 0.32, h * 0.1, { n: 12, b: 0.04 })); lamp(k, [0, h * 0.75, r * 0.5], 0.9)
  },
  rock(k, s, seed) {
    const { r, h } = s
    k.put({ at: [0, h * 0.3, 0], slot: 'rock' }, () => k.stone(r * 1.02, seed, { sy: h * 0.72 / r, n: 9, m: 6 }))
    for (let i = 0; i < 7; i += 1) { const a = i / 7 * 6.283 + hash(seed + i), q = r * (0.5 + hash(seed + i * 3) * 0.2), t = h * (0.45 + hash(seed + i * 5) * 0.52); k.put({ at: [Math.cos(a) * q, t * 0.42, Math.sin(a) * q], rot: [Math.sin(a) * 0.16, a, -Math.cos(a) * 0.16], slot: 'rock' }, () => k.cyl(r * 0.36, r * 0.24, t, { n: 6, b: 0.09, crease: 20 })) }
    heap(k, r * 2.1, r * 2.1, 9, 0.28, seed + 20)
  },
  hull(k, s, seed) {
    const { w, d, h } = s, tw = 0.62
    for (const z of [-1, 1]) k.put({ at: [0, h * 0.34, z * (d / 2 - tw / 2)] }, () => { track(k, w * 0.98, h * 0.66, tw); k.put({ slot: 'accent' }, () => k.box(w * 0.86, h * 0.42, tw * 0.8, { b: 0.1 })); for (let i = 0; i < 5; i += 1) k.put({ at: [(i / 4 - 0.5) * w * 0.68, -h * 0.13, z * tw * 0.4], rot: [HALF, 0, 0], slot: 'metal' }, () => k.cyl(h * 0.13, h * 0.13, 0.12, { n: 9 })) })
    k.put({ at: [-w * 0.02, h * 0.56, 0], slot: 'accent' }, () => k.box(w * 0.9, h * 0.72, d - tw * 1.7, { b: 0.12, top: [0.86, 0.94], lean: [-0.12, 0] }))
    k.put({ at: [w * 0.4, h * 0.5, 0], rot: [0, 0, -0.5], slot: 'armour2' }, () => k.box(0.24, h * 0.66, d - tw * 2, { b: 0.06 })); k.put({ at: [-w * 0.46, h * 0.46, 0], slot: 'casing' }, () => k.box(0.16, h * 0.6, d * 0.5, { b: 0.05 }))
    k.put({ at: [-w * 0.12, h * 0.93, 0], slot: 'armour2' }, () => k.box(w * 0.34, 0.12, d * 0.4, { b: 0.04 })); k.put({ at: [w * 0.12, h * 0.94, d * 0.13], rot: [0.9, 0, 0], slot: 'accent' }, () => k.cyl(0.36, 0.36, 0.1, { n: 12 }))
    k.put({ at: [w * (hash(seed) - 0.5) * 0.4, h * 0.74, d * 0.17], slot: 'rubber' }, () => k.stone(0.62, seed, { sy: 0.8 })); for (const x of [-0.32, -0.1]) k.put({ at: [w * x, h * 0.8, -d * 0.24], rot: [0, 0, HALF], slot: 'metal' }, () => k.cyl(0.13, 0.13, 0.6, { n: 9 }))
    k.fine(() => { for (let i = 0; i < 6; i += 1) k.put({ at: [(hash(seed + i) - 0.5) * w * 0.8, h * (0.85 + hash(seed + i * 2) * 0.1), (hash(seed + i * 3) - 0.5) * d * 0.5], rot: [hash(i) * 2, hash(i * 2) * 6, 0.4], slot: 'leather' }, () => k.box(0.5, 0.05, 0.26, { b: 0.012 })) })
  },
  crate(k, s) {
    const n = s.n || 1
    for (let j = 0; j < n; j += 1) k.put({ at: [j * 0.16, (j + 0.5) * s.h / n, j * -0.08], rot: [0, j * 0.09, 0] }, () => {
      const h = s.h / n * 0.98; k.put({ slot: j ? 'armour2' : 'accent' }, () => k.box(s.w * 0.96, h, s.d * 0.96, { b: 0.07 })); for (let i = 0; i < 9; i += 1) k.put({ at: [(i / 8 - 0.5) * s.w * 0.82, 0, 0], slot: j ? 'armour2' : 'accent' }, () => k.box(0.17, h * 0.8, s.d * 0.99, { b: 0.04 }))
      for (const x of [-1, 1]) { k.put({ at: [x * s.w * 0.47, 0, 0], slot: 'casing' }, () => k.box(0.2, h, s.d, { b: 0.05 })); for (const z of [-1, 1]) k.put({ at: [x * s.w * 0.44, h * 0.42, z * s.d * 0.42], slot: 'metal' }, () => k.box(0.32, 0.2, 0.26, { b: 0.05 })) }
      k.put({ at: [0, 0.05, s.d * 0.485], slot: 'hazard' }, () => k.box(1, 0.42, 0.06, { b: 0.015 }))
    })
  },
  pipe(k, s, seed) {
    const { w, d, h } = s, r = d * 0.44
    for (const y of [h - r]) k.put({ at: [0, y, 0], rot: [0, 0, HALF] }, () => { k.put({ slot: 'metal' }, () => k.cyl(r, r, w * 0.98, { n: 16, b: 0.03 })); for (let i = 0; i <= 4; i += 1) k.put({ at: [0, (i / 4 - 0.5) * w * 0.94, 0], slot: 'casing' }, () => k.cyl(r * 1.18, r * 1.18, 0.24, { n: 16, b: 0.05 })) })
    for (let i = 0; i < 4; i += 1) k.put({ at: [((i + 0.5) / 4 - 0.5) * w * 0.94, h * 0.28, 0], slot: 'armour' }, () => k.box(0.4, h * 0.56, d * 0.98, { b: 0.08, top: [0.8, 0.7] }))
    k.put({ at: [w * 0.2, 0.3, 0], rot: [0, 0, HALF], slot: 'leather' }, () => k.cyl(0.13, 0.13, w * 0.5, { n: 8 })); k.put({ at: [-w * 0.2, h, 0], slot: 'trim' }, () => { k.cyl(0.1, 0.1, 0.3, { n: 8 }); k.put({ at: [0, 0.18, 0] }, () => k.ring(0.28, 0.045, { n: 14 })) }); void seed
  },
  mast(k, s) {
    const { h, r } = s
    k.put({ at: [0, 0.3, 0], slot: 'armour' }, () => k.cyl(r, r * 0.82, 0.6, { n: 8, b: 0.08 }))
    for (let i = 0; i < 3; i += 1) { const a = i / 3 * 6.283, x = Math.sin(a), z = Math.cos(a); k.put({ slot: 'metal' }, () => k.tube([[x * r * 0.7, 0.5, z * r * 0.7], [x * 0.12, h * 0.97, z * 0.12]], 0.055, 6)) }
    for (let j = 0; j < 11; j += 1) { const y = 0.7 + j * (h - 1.4) / 11, q = r * 0.66 * (1 - j / 12.5); for (let i = 0; i < 3; i += 1) { const a = i / 3 * 6.283, b = (i + 1) / 3 * 6.283; k.put({ slot: 'leather' }, () => k.tube([[Math.sin(a) * q, y, Math.cos(a) * q], [Math.sin(b) * q * 0.93, y + (h - 1.4) / 11, Math.cos(b) * q * 0.93]], 0.022, 4)) } }
    k.put({ at: [0.24, h * 0.8, 0.2], rot: [1.1, 0.7, 0], slot: 'bone' }, () => k.lathe([[0, 0], [0.42, 0.08], [0.62, 0.26, 1], [0.58, 0.26, 1], [0.38, 0.13], [0, 0.05]], 16)); k.put({ at: [0, h - 0.1, 0], slot: 'visor' }, () => k.ball(0.09, { n: 8, m: 5 }))
  },
  bunker(k, s, seed) {
    const { w, d, h } = s
    k.put({ at: [0, h * 0.4, 0], slot: 'armour' }, () => k.box(w, h * 0.8, d, { b: 0.2, top: [0.86, 0.82] })); k.put({ at: [0, h * 0.86, 0], slot: 'armour' }, () => k.box(w * 0.96, h * 0.26, d * 0.94, { b: 0.12, top: [0.86, 0.86] })); k.put({ at: [0, h * 0.97, 0], slot: 'soil' }, () => k.box(w * 0.7, 0.14, d * 0.6, { b: 0.05 }))
    for (const z of [-1, 1]) { k.put({ at: [0, h * 0.58, z * d * 0.425], slot: 'rubber' }, () => k.box(w * 0.62, h * 0.14, 0.24, { b: 0.03 })); k.put({ at: [0, h * 0.69, z * d * 0.45], slot: 'casing' }, () => k.box(w * 0.7, 0.13, 0.34, { b: 0.04 })); lamp(k, [w * 0.36, h * 0.66, z * d * 0.46], z) ; for (const x of [-1, 1]) k.put({ at: [x * w * 0.4, h * 0.36, z * d * 0.44], slot: 'armour' }, () => k.box(0.42, h * 0.72, 0.42, { b: 0.08, top: [0.8, 0.5] })) }
    for (const x of [-1, 1]) k.put({ at: [x * w * 0.485, h * 0.32, 0], slot: x > 0 ? 'hazard' : 'casing' }, () => k.box(0.14, h * 0.56, 1.3, { b: 0.04 })); k.put({ at: [-w * 0.24, h * 1.0, 0], slot: 'metal' }, () => k.cyl(0.18, 0.14, 0.3, { n: 10 })); heap(k, w * 1.1, d * 1.15, 12, 0.26, seed)
  },
  gate(k, s) {
    const { w, d, h } = s
    k.put({ at: [0, h * 0.09, 0], slot: 'armour' }, () => k.box(w * 1, h * 0.18, d, { b: 0.1 })); k.put({ at: [0, h * 0.5, 0], slot: 'armour2' }, () => k.box(w * 0.8, h * 0.72, d * 0.84, { b: 0.12, top: [0.84, 0.84] })); k.put({ at: [0, h * 0.86, 0], slot: 'trim' }, () => k.box(w * 0.94, 0.26, d * 0.94, { b: 0.07 })); k.put({ at: [0, h * 0.94, 0], slot: 'armour' }, () => k.box(w * 0.7, h * 0.12, d * 0.7, { b: 0.08, top: [0.4, 0.4] }))
    for (const z of [-1, 1]) { k.put({ at: [0, h * 0.46, z * d * 0.41], slot: 'hazard' }, () => k.box(w * 0.5, h * 0.3, 0.07, { b: 0.02 })); lamp(k, [0, h * 0.72, z * d * 0.42], z * 1.4) }
  },
  tank(k, s, seed) {
    if (s.shape !== 'raider') { const { r, h } = s; k.put({ at: [0, 0.2, 0], slot: 'armour' }, () => k.cyl(r, r, 0.4, { n: 20, b: 0.08 })); k.put({ at: [0, h * 0.5, 0], slot: 'accent' }, () => k.lathe([[0, -h * 0.42], [r * 0.93, -h * 0.42], [r * 0.93, h * 0.34], [r * 0.7, h * 0.46, 1], [0, h * 0.5]], 22, { crease: 40 })); for (const y of [0.24, 0.5, 0.76]) k.put({ at: [0, h * y, 0], slot: 'casing' }, () => k.cyl(r * 0.97, r * 0.97, 0.12, { n: 22, b: 0.03 })); k.put({ at: [0, h * 0.62, 0], slot: 'hazard' }, () => k.cyl(r * 0.945, r * 0.945, 0.5, { n: 22, b: 0.02 })); k.put({ at: [0, h * 0.5, r * 0.96], slot: 'metal' }, () => { for (const x of [-0.18, 0.18]) k.put({ at: [x, 0, 0] }, () => k.box(0.05, h * 0.9, 0.06, { b: 0.01 })); for (let i = 0; i < 9; i += 1) k.put({ at: [0, (i / 8 - 0.5) * h * 0.84, 0] }, () => k.box(0.36, 0.045, 0.05, { b: 0.01 })) }); return }
    const { w, d, h } = s, tw = 1.05
    for (const z of [-1, 1]) k.put({ at: [0, h * 0.46, z * (d / 2 - tw / 2)] }, () => {
      const p = [[-w * 0.49, -h * 0.2], [-w * 0.4, -h * 0.44], [w * 0.34, -h * 0.44], [w * 0.49, h * 0.02], [w * 0.42, h * 0.3], [-w * 0.36, h * 0.36], [-w * 0.49, h * 0.12]]
      k.put({ slot: 'accent' }, () => k.ext(p.map(([x, y]) => [x * 0.95, y * 0.92]), tw * 0.72, 0.08)); p.forEach((a, i) => { const b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(len / 0.42)); for (let j = 0; j < n; j += 1) { const t = (j + 0.5) / n; k.put({ at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0], rot: [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], slot: 'leather' }, () => k.box(len / n * 0.88, 0.14, tw * 0.94, { b: 0.03 })) } })
      k.put({ at: [w * 0.02, 0, z * tw * 0.3], slot: 'casing' }, () => k.box(1.5, h * 0.4, 0.5, { b: 0.1 })); k.put({ at: [w * 0.2, 0, z * tw * 0.36], rot: [0, 0, HALF], slot: 'metal' }, () => { for (const q of [-0.13, 0.13]) k.put({ at: [q, 0, 0] }, () => k.cyl(0.075, 0.075, 1.8, { n: 8 })) }); rivets(k, w * 0.6, h * 0.5, z * tw * 0.37, 0.7)
    })
    k.put({ at: [-w * 0.04, h * 0.54, 0], slot: 'accent' }, () => k.box(w * 0.88, h * 0.62, d - tw * 1.9, { b: 0.1 })); k.put({ at: [w * 0.38, h * 0.42, 0], rot: [0, 0, -0.42], slot: 'armour2' }, () => k.box(0.24, h * 0.62, d - tw * 2.1, { b: 0.06 })); k.put({ at: [-w * 0.2, h * 0.9, 0], slot: 'armour2' }, () => k.box(w * 0.4, h * 0.16, d * 0.42, { b: 0.08 })); k.put({ at: [w * 0.1, h * 0.88, 0], slot: 'rubber' }, () => k.stone(0.8, seed, { sy: 0.5 }))
    for (const z of [-0.5, 0.5]) k.put({ at: [-w * 0.44, h * 0.8, z], rot: [0, 0, 0.5], slot: 'metal' }, () => k.cyl(0.16, 0.16, 0.9, { n: 9 })); heap(k, w, d, 10, 0.24, seed + 4)
  },
  fortress(k, s, seed) {
    const { w, d, h } = s, bays = Math.round(w / 3.4)
    k.put({ at: [0, h * 0.42, 0], slot: 'rock' }, () => k.box(w, h * 0.84, d * 0.7, { b: 0.1 })); k.put({ at: [0, 0.6, 0], slot: 'armour' }, () => k.box(w, 1.2, d, { b: 0.16, top: [1, 0.84] })); k.put({ at: [0, h * 0.8, 0], slot: 'armour' }, () => k.box(w, 0.5, d * 0.92, { b: 0.12 }))
    for (let i = 0; i < bays; i += 1) {
      const x = ((i + 0.5) / bays - 0.5) * w, bw = w / bays
      k.put({ at: [x, 0, d * 0.31] }, () => { const outer = [[-bw * 0.36, 1.1], [bw * 0.36, 1.1], [bw * 0.36, h * 0.74], [-bw * 0.36, h * 0.74]]; k.put({ slot: 'armour' }, () => slab(k, outer, [arch(0, 1.5, bw * 0.46, h * 0.5)], 0.3)); k.put({ at: [0, h * 0.4, -0.02], slot: 'rubber' }, () => k.box(bw * 0.5, h * 0.52, 0.1, { b: 0.02 })); if (i % 2) { k.put({ at: [0, h * 0.42, 0.14], slot: 'accent' }, () => k.ext([[-0.5, -1.7], [-0.16, -1.3], [0.1, -1.8], [0.5, -1.35], [0.5, 1.6], [-0.5, 1.6]], 0.05, 0.01)); k.put({ at: [0, h * 0.42 + 0.7, 0.19], slot: 'trim' }, () => k.ring(0.26, 0.05, { n: 14 })) } else k.put({ at: [0, h * 0.36, 0.08], slot: 'glow' }, () => k.box(0.14, 1.1, 0.06, { b: 0.02 })) })
      for (const e of [-1]) k.put({ at: [x + e * bw / 2, h * 0.38, d * 0.36], slot: 'armour' }, () => { k.box(0.7, h * 0.76, d * 0.3, { b: 0.1, top: [0.8, 0.5] }) })
      if (hash(seed + i) > 0.22) k.put({ at: [x, h * 0.92, 0], slot: 'armour' }, () => k.box(bw * 0.56, h * 0.16, d * 0.8, { b: 0.12 })); lamp(k, [x + bw / 2 - 0.5, h * 0.72, d * 0.46], 1.3)
    }
    heap(k, w, d * 1.05, 24, 0.4, seed + 9)
  },
  tower(k, s, seed) {
    const { r, h } = s
    k.put({ at: [0, 0.7, 0], slot: 'armour' }, () => k.cyl(r, r * 0.92, 1.4, { n: 8, b: 0.14, crease: 20 })); k.put({ at: [0, h * 0.42, 0], slot: 'rock' }, () => k.cyl(r * 0.84, r * 0.76, h * 0.7, { n: 8, b: 0.1, crease: 20 })); k.put({ at: [0, h * 0.74, 0], slot: 'armour' }, () => k.cyl(r * 0.78, r * 0.94, 0.7, { n: 8, b: 0.1, crease: 20 }))
    for (let i = 0; i < 8; i += 1) { const a = (i + 0.5) / 8 * 6.283, t = hash(seed + i); if (t > 0.3) k.put({ at: [Math.sin(a) * r * 0.76, h * (0.79 + t * 0.09), Math.cos(a) * r * 0.76], rot: [0, a, 0], slot: 'armour' }, () => k.box(r * 0.5, h * 0.2 * t, 0.44, { b: 0.08, top: [0.7 + t * 0.2, 1] })); k.put({ at: [Math.sin(a) * r * 0.8, h * 0.4, Math.cos(a) * r * 0.8], rot: [0, a, 0] }, () => { k.put({ slot: 'armour' }, () => k.box(0.44, h * 0.62, 0.42, { b: 0.08, top: [0.8, 0.6] })) }); k.put({ rot: [0, a + 0.3927, 0] }, () => k.put({ at: [0, h * 0.5, r * 0.73], slot: i % 3 ? 'rubber' : 'glow' }, () => k.box(0.2, 1.3, 0.1, { b: 0.03 }))) }
    heap(k, r * 2.1, r * 2.1, 14, 0.42, seed)
  },
  lander(k, s, seed) {
    const { w, d, h } = s
    k.put({ at: [w * 0.02, h * 0.46, 0], slot: 'accent' }, () => k.box(w * 0.72, h * 0.6, d * 0.72, { b: 0.3, top: [0.9, 0.66] })); k.put({ at: [w * 0.42, h * 0.42, 0], slot: 'accent' }, () => k.box(w * 0.16, h * 0.44, d * 0.6, { b: 0.24, top: [0.5, 0.6], lean: [-0.5, 0] })); k.put({ at: [w * 0.37, h * 0.66, 0], slot: 'rim' }, () => k.box(w * 0.1, h * 0.16, d * 0.4, { b: 0.1, top: [0.6, 0.7], lean: [-0.3, 0] }))
    for (const z of [-1, 1]) { k.put({ at: [-w * 0.24, h * 0.56, z * d * 0.38] }, () => { k.put({ rot: [0, 0, HALF], slot: 'casing' }, () => k.cyl(0.72, 0.6, w * 0.38, { n: 14, b: 0.12 })); k.put({ at: [-w * 0.2, 0, 0], rot: [0, 0, HALF], slot: 'metal' }, () => k.cyl(0.78, 0.62, 0.5, { n: 14, b: 0.08 })); k.put({ at: [w * 0.19, 0, 0], rot: [0, 0, HALF], slot: 'rubber' }, () => k.cyl(0.5, 0.5, 0.1, { n: 12 })) }); k.put({ at: [-w * 0.33, h * 0.86, z * d * 0.24], rot: [z * 0.25, 0, 0], slot: 'accent' }, () => k.ext([[-1.3, -0.9], [0.9, -0.9], [0.1, h * 0.12], [-1.1, h * 0.12]], 0.16, 0.04)); for (const x of [-0.28, 0.24]) { k.put({ slot: 'metal' }, () => k.tube([[x * w, h * 0.3, z * d * 0.26], [x * w, 0.14, z * d * 0.42]], 0.13, 7)); k.put({ at: [x * w, 0.1, z * d * 0.42], slot: 'casing' }, () => k.box(0.8, 0.2, 0.5, { b: 0.06 })) } k.put({ at: [w * 0.1, h * 0.52, z * d * 0.345], slot: 'hazard' }, () => k.box(w * 0.2, 0.26, 0.06, { b: 0.02 })); k.put({ at: [w * 0.06, h * 0.4, z * d * 0.35], slot: 'armour2' }, () => k.box(w * 0.18, h * 0.32, 0.1, { b: 0.03 })) }
    lamp(k, [w * 0.12, h * 0.78, d * 0.3], 1.3); k.put({ at: [0, h * 0.18, 0], slot: 'armour2' }, () => k.box(w * 0.6, h * 0.12, d * 0.5, { b: 0.1 })); heap(k, w * 0.95, d, 12, 0.22, seed)
  },
  stormbird(k, s) {
    const { w, d, h } = s
    k.put({ at: [-0.2, h * 0.42, 0], rot: [0, 0, HALF], slot: 'accent' }, () => k.lathe([[0, -w * 0.38], [1.0, -w * 0.38, 1], [1.52, -w * 0.3], [1.62, 0], [1.5, w * 0.24], [1.02, w * 0.38], [0.44, w * 0.455], [0, w * 0.47]], 14, { sx: 0.92, sz: 1.1, crease: 46 }))
    k.put({ at: [-0.6, h * 0.57, 0], slot: 'accent' }, () => k.box(w * 0.56, h * 0.26, d * 0.42, { b: 0.24, top: [0.86, 0.6] })); k.put({ at: [w * 0.3, h * 0.6, 0], slot: 'rim' }, () => k.box(1.9, 0.7, 1.1, { b: 0.2, top: [0.5, 0.6], lean: [-0.4, 0] })); k.put({ at: [w * 0.3, h * 0.6, 0], slot: 'trim' }, () => { for (const x of [-0.5, 0.1]) k.put({ at: [x, 0.02, 0] }, () => k.box(0.09, 0.72, 1.16, { b: 0.03, top: [1, 0.62] })) })
    for (const z of [-1, 1]) {
      k.put({ at: [-w * 0.09, h * 0.4, z * d * 0.33], rot: [z * 0.16, 0, 0], slot: 'accent' }, () => k.put({ rot: [HALF, 0, 0] }, () => k.ext([[-3.6, -0.7], [2.8, -0.7], [1, 0.9], [-3.2, 0.9]], 0.3, 0.08))); k.put({ at: [-w * 0.22, h * 0.36, z * d * 0.4] }, () => { k.put({ rot: [0, 0, HALF], slot: 'casing' }, () => k.cyl(0.66, 0.56, w * 0.27, { n: 14, b: 0.12 })); k.put({ at: [-w * 0.15, 0, 0], rot: [0, 0, HALF], slot: 'metal' }, () => k.cyl(0.72, 0.56, 0.6, { n: 14, b: 0.08 })); k.put({ at: [-w * 0.168, 0, 0], slot: 'glow' }, () => k.ball(0.36, { n: 10, m: 6 })) })
      k.put({ at: [-w * 0.37, h * 0.72, z * 0.85], rot: [z * 0.3, 0, 0], slot: 'accent' }, () => k.ext([[-1.5, -1.1], [1.6, -1.1], [-0.2, h * 0.27], [-1.4, h * 0.27]], 0.18, 0.05)); k.put({ at: [-w * 0.42, h * 0.82, z * 1.0], rot: [z * 0.3, 0, 0], slot: 'trim' }, () => k.box(0.9, 0.16, 0.24, { b: 0.04 }))
      for (const x of [-0.26, 0.24]) { k.put({ slot: 'metal' }, () => k.tube([[x * w, h * 0.28, z * 0.9], [x * w + 0.2, 0.2, z * 1.6]], 0.17, 7)); k.put({ at: [x * w + 0.2, 0.13, z * 1.6], slot: 'casing' }, () => k.box(1.1, 0.26, 0.6, { b: 0.08 })) }
      k.put({ at: [w * 0.12, h * 0.44, z * 1.72], slot: 'hazard' }, () => k.box(2.2, 0.2, 0.06, { b: 0.02 })); k.put({ at: [w * 0.18, h * 0.32, z * 1.5], rot: [0, 0, HALF], slot: 'metal' }, () => { for (const q of [-0.12, 0.12]) k.put({ at: [q, 0, 0] }, () => k.cyl(0.07, 0.07, 2.4, { n: 7 })) }); k.fine(() => { for (let i = 0; i < 5; i += 1) k.put({ at: [w * (0.05 - i * 0.07), h * 0.53, z * 1.5], slot: 'visor' }, () => k.box(0.22, 0.16, 0.12, { b: 0.03 })) })
    }
    k.put({ at: [-w * 0.05, 0.62, 0], rot: [0, 0, 0.0], slot: 'armour2' }, () => k.box(3.4, 1.1, 2, { b: 0.1, bottom: [1.15, 1.1] })); k.put({ at: [-w * 0.05, 0.72, d * 0.17], slot: 'glow' }, () => k.box(1.7, 0.8, 0.06, { b: 0.03 })); lamp(k, [-w * 0.05, 1.5, d * 0.24], 1.4)
  },
}

/** Loose scatter for area terrain. It never stands higher than knee height except where the rules say it does. */
const AREAS = {
  crater(k, a, seed) { for (let i = 0; i < 15; i += 1) { const t = i / 15 * 6.283 + hash(seed + i), r = a.r * (0.82 + hash(seed + i * 2) * 0.2), s = 0.14 + hash(seed + i * 3) ** 2 * 0.36; k.put({ at: [Math.cos(t) * r, 0.02, Math.sin(t) * r], slot: 'rock', up: 1 }, () => k.stone(s, seed + i, { n: 6, m: 3 })) } },
  rubble(k, a, seed) { heap(k, a.r * 1.9, a.r * 1.7, 26, 0.36, seed); slabBits(k, a.r * 1.7, a.r * 1.5, 9, seed + 40); k.fine(() => { for (let i = 0; i < 6; i += 1) k.put({ at: [(hash(seed + i) - 0.5) * a.r * 1.4, 0.2, (hash(seed + i * 2) - 0.5) * a.r * 1.2], rot: [hash(i) * 0.9, hash(i * 3) * 6, 1.2 + hash(i * 5) * 0.4], slot: 'leather' }, () => k.cyl(0.035, 0.035, 1.1, { n: 5 })) }) },
  wreckage(k, a, seed) {
    for (let i = 0; i < 4; i += 1) { const x = (i / 3 - 0.5) * a.w * 0.72, h = 1.3 + hash(seed + i) * 1.1, z = a.d * 0.36; k.put({ slot: 'leather' }, () => k.tube([[x, 0, -z], [x + 0.1, h * 0.7, -z * 0.86], [x + 0.2, h, -z * 0.3], ...(hash(seed + i * 3) > 0.45 ? [[x + 0.1, h * 0.8, z * 0.7], [x, 0, z]] : [[x + 0.24, h * 0.96, z * 0.05]])], 0.1, 6)) }
    for (let i = 0; i < 13; i += 1) k.put({ at: [(hash(seed + i * 2) - 0.5) * a.w * 0.9, 0.12 + hash(seed + i) * 0.14, (hash(seed + i * 3) - 0.5) * a.d * 0.86], rot: [(hash(seed + i * 4) - 0.5) * 1, hash(seed + i * 5) * 6, (hash(seed + i * 6) - 0.5) * 0.9], slot: ['armour2', 'accent', 'leather', 'casing'][i % 4] }, () => k.box(0.6 + hash(seed + i * 7) * 1.1, 0.09, 0.4 + hash(seed + i * 8) * 0.7, { b: 0.025 })); heap(k, a.w * 0.9, a.d * 0.9, 12, 0.22, seed + 60)
  },
  barricade(k, a, seed) {
    const n = Math.max(2, Math.round(a.w / 2.1))
    for (let i = 0; i < n; i += 1) k.put({ at: [((i + 0.5) / n - 0.5) * a.w, 0, (i % 2 ? 0.1 : -0.1)], rot: [0, (hash(seed + i) - 0.5) * 0.16, 0] }, () => {
      const w = a.w / n * 0.9; k.put({ at: [0, 0.4, 0], slot: 'armour2' }, () => k.box(w, 0.8, 0.26, { b: 0.06, top: [0.94, 0.7] })); k.put({ at: [0, 0.78, 0], slot: 'metal' }, () => k.box(w * 0.8, 0.14, 0.24, { b: 0.04 })); k.put({ at: [0, 0.4, 0.13], slot: i % 2 ? 'hazard' : 'accent' }, () => k.box(w * 0.5, 0.36, 0.05, { b: 0.015 }))
      for (const x of [-1, 1]) k.put({ at: [x * w * 0.4, 0.2, 0.24], rot: [0.5, 0, 0], slot: 'casing' }, () => k.box(0.12, 0.6, 0.1, { b: 0.02 })); k.fine(() => { for (let j = 0; j < 4; j += 1) k.put({ at: [(j / 3 - 0.5) * w * 0.86, 0.11, -0.32], rot: [0, hash(seed + j) * 0.5, 0], slot: 'soil' }, () => k.box(0.44, 0.2, 0.28, { b: 0.08 })) })
    })
  },
  ruin(k, a, seed) {
    const { w, d } = a, nx = Math.floor(w / 1.3), nz = Math.floor(d / 1.3)
    for (let i = 0; i < nx; i += 1) for (let j = 0; j < nz; j += 1) if (hash(seed + i * 7 + j * 13) > 0.24) k.put({ at: [(i + 0.5 - nx / 2) * 1.3, 0.025, (j + 0.5 - nz / 2) * 1.3], rot: [(hash(seed + i + j) - 0.5) * 0.04, 0, (hash(seed + i * 2 + j) - 0.5) * 0.04], slot: (i + j) % 2 ? 'armour' : 'rock' }, () => k.box(1.22, 0.09, 1.22, { b: 0.03 }))
    k.put({ at: [-w * 0.28, 0, d * 0.22] }, () => { heap(k, w * 0.32, d * 0.3, 12, 0.34, seed); slabBits(k, w * 0.32, d * 0.3, 5, seed + 9, 'bone') }); k.put({ at: [w * 0.3, 0, -d * 0.26] }, () => heap(k, w * 0.3, d * 0.3, 10, 0.3, seed + 5))
    k.put({ at: [w * 0.14, 0.34, d * 0.1], rot: [0.05, 0.7, 0.22], slot: 'leather' }, () => k.box(w * 0.42, 0.2, 0.24, { b: 0.04 })); for (const [x, z, h] of [[-0.12, -0.1, 1.1], [0.2, 0.3, 0.7]]) k.put({ at: [x * w, 0, z * d] }, () => { k.put({ at: [0, 0.12, 0], slot: 'armour' }, () => k.cyl(0.42, 0.36, 0.24, { n: 10 })); k.put({ at: [0, h / 2, 0], slot: 'bone' }, () => k.cyl(0.27, 0.25, h, { n: 10, b: 0.03 })) })
  },
}

export function solidProp(solid, detail = 1) { const k = new Kit(detail), seed = solid.x * 1.3 + solid.y * 2.1; (SOLIDS[solid.kind] || SOLIDS.rock)(k, solid, seed); return k.build({ cell: Math.max(0.16, Math.max(solid.w || solid.r * 2, solid.h) / 60), strength: 1 }) }
/** All loose scatter in one geometry. `ground` seats every piece on the table. */
export function scatter(board, ground, detail = 1) {
  const k = new Kit(detail)
  board.areas.forEach((a, i) => {
    const seed = i * 11.3 + 3, start = k.pos.length
    if (AREAS[a.kind]) k.put({ at: [a.x, 0, a.y], rot: [0, -(a.rot || 0) * Math.PI / 180, 0] }, () => AREAS[a.kind](k, a, seed))
    if (a.kind === 'trench') trench(k, a, seed)
    seat(k, start, ground)
  })
  const start = k.pos.length
  for (let i = 0; i < board.w * board.h / 9; i += 1) { const x = hash(i * 1.13) * board.w, y = hash(i * 2.71 + 9) * board.h, s = 0.05 + hash(i * 3.3) ** 4 * 0.24; k.put({ at: [x, s * 0.2, y], rot: [0, i, 0], slot: 'rock' }, () => k.stone(s, i, { n: 5, m: 3 })) }
  for (const d of board.decor) if (d.kind === 'wire') wire(k, d.path); else if (d.kind === 'beacon') k.put({ at: [d.x, 0, d.y] }, () => { k.put({ at: [0, 0.1, 0], slot: 'casing' }, () => k.cyl(0.34, 0.26, 0.2, { n: 10 })); k.put({ at: [0, 0.9, 0], slot: 'metal' }, () => k.cyl(0.05, 0.05, 1.5, { n: 6 })); k.put({ at: [0, 1.7, 0], slot: 'visor' }, () => k.ball(0.14, { n: 9, m: 6 })) })
  seat(k, start, ground)
  return k.build({ cell: 0.3, strength: 0.8 })
}
/** Drape loose pieces over the ground below them. */
function seat(k, from, ground) { for (let i = from; i < k.pos.length; i += 3) k.pos[i + 1] += ground(k.pos[i], k.pos[i + 2]) }
function trench(k, a, seed) {
  for (let i = 1; i < a.path.length; i += 1) {
    const [ax, ay] = a.path[i - 1], [bx, by] = a.path[i], len = Math.hypot(bx - ax, by - ay), n = Math.round(len / 0.62), rot = -Math.atan2(by - ay, bx - ax), nx = -(by - ay) / len, ny = (bx - ax) / len
    for (let j = 0; j < n; j += 1) { const t = (j + 0.5) / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t; if (hash(seed + j * 3 + i) > 0.14) k.put({ at: [x, 0.05, y], rot: [0, rot + (hash(seed + j) - 0.5) * 0.12, 0], slot: 'leather' }, () => k.box(0.44, 0.07, 1.5, { b: 0.015 })); for (const s of [-1, 1]) if (hash(seed + j * 5 + s + i) > 0.2) k.put({ at: [x + nx * s * a.width * 0.62, 0.13, y + ny * s * a.width * 0.62], rot: [0, rot + (hash(seed + j * 7) - 0.5) * 0.3, 0], slot: 'soil' }, () => k.box(0.6, 0.27, 0.38, { b: 0.11 })) }
  }
}
function wire(k, path) {
  for (let i = 1; i < path.length; i += 1) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], len = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / len, dy = (by - ay) / len, turns = Math.round(len / 0.42), pts = []
    for (let j = 0; j <= turns * 7; j += 1) { const t = j / 7 * 0.42, a = j / 7 * 6.283; pts.push([ax + dx * t - dy * Math.cos(a) * 0.24, 0.27 + Math.sin(a) * 0.24, ay + dy * t + dx * Math.cos(a) * 0.24]) }
    k.put({ slot: 'metal' }, () => k.tube(pts, 0.014, 3)); for (let t = 0; t <= len; t += 1.9) k.put({ at: [ax + dx * t, 0.32, ay + dy * t], rot: [0.12, 0, 0.1], slot: 'leather' }, () => k.cyl(0.035, 0.03, 0.8, { n: 5 }))
  }
}
