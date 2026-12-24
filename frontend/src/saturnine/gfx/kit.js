/**
 * A small modelling kit. Parts are chamfered solids whose bevels carry a paint "edge highlight", the way a
 * painted miniature does. Every vertex knows its paint slot, bone and baked shadow. Forward is +z, up is +y.
 */
import { BufferAttribute, BufferGeometry, Euler, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three'

export const SLOT = { armour: 0, armour2: 1, trim: 2, metal: 3, accent: 4, visor: 5, casing: 6, leather: 7, glow: 8, soil: 9, rock: 10, rubber: 11, bone: 12, blade: 13, hazard: 14, rim: 15 }
export const BONE = { body: 0, head: 1, right: 2, left: 3, legR: 4, legL: 5, base: 6, spin: 7 }
const TAU = Math.PI * 2, V = (x, y, z) => new Vector3(x, y, z)
export const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

// Shadow baking looks outward at three distances, straight ahead and a little to each side.
const REACH = [1.6, 2.9, 4.6], WEIGHT = [0.1156, 0.0816, 0.0544], SPREAD = [0, 0, 0, 0.385, 0.16, 0, -0.385, 0.16, 0, 0, 0.16, 0.385, 0, 0.16, -0.385]

export class Kit {
  constructor(detail = 1) { this.detail = detail; this.pos = []; this.nor = []; this.data = []; this.m = new Matrix4(); this.slot = 0; this.bone = 0 }
  /** Run fn with a moved, turned or repainted pen. */
  put({ at, rot, scale, slot, bone, m }, fn) {
    const saved = [this.m, this.slot, this.bone]
    this.m = this.m.clone()
    if (m) this.m.multiply(m)
    if (at || rot || scale) this.m.multiply(new Matrix4().compose(V(...(at || [0, 0, 0])), new Quaternion().setFromEuler(new Euler(...(rot || [0, 0, 0]))), Array.isArray(scale) ? V(...scale) : V(scale || 1, scale || 1, scale || 1)))
    if (slot !== undefined) this.slot = typeof slot === 'string' ? SLOT[slot] : slot
    if (bone !== undefined) this.bone = typeof bone === 'string' ? BONE[bone] : bone
    fn(this)
    ;[this.m, this.slot, this.bone] = saved
    return this
  }
  /** Small detail left out of the far-away version. */
  fine(fn) { if (this.detail) fn(this); return this }
  seg(n) { return this.detail ? n : Math.max(5, Math.round(n * 0.55)) }

  /** Add faces: verts [[x,y,z]], faces [[i...]], edge flags per face, crease angle in degrees. */
  add(verts, faces, edges = [], crease = 34) {
    const e = this.m.elements, n = verts.length, P = new Float64Array(n * 3), flip = this.m.determinant() < 0, cos = Math.cos(crease * Math.PI / 180), { pos, nor, data, slot, bone } = this
    let lx = Infinity, ly = Infinity, lz = Infinity, hx = -Infinity, hy = -Infinity, hz = -Infinity
    for (let i = 0; i < n; i += 1) {
      const [x, y, z] = verts[i], u = e[0] * x + e[4] * y + e[8] * z + e[12], v = e[1] * x + e[5] * y + e[9] * z + e[13], w = e[2] * x + e[6] * y + e[10] * z + e[14]
      P[i * 3] = u; P[i * 3 + 1] = v; P[i * 3 + 2] = w
      if (u < lx) lx = u; if (u > hx) hx = u; if (v < ly) ly = v; if (v > hy) hy = v; if (w < lz) lz = w; if (w > hz) hz = w
    }
    // Corners that share a place share smoothing, whatever part of the list they came from.
    const q = Math.min(5e3, 1.2e5 / Math.max(hx - lx, hy - ly, hz - lz, 1e-6)), at = new Map(), spot = new Int32Array(n), touch = []
    for (let i = 0; i < n; i += 1) { const key = (Math.round((P[i * 3] - lx) * q) * 131072 + Math.round((P[i * 3 + 1] - ly) * q)) * 131072 + Math.round((P[i * 3 + 2] - lz) * q); let id = at.get(key); if (id === undefined) { id = touch.length; at.set(key, id); touch.push([]) } spot[i] = id }
    const N = new Float64Array(faces.length * 3)
    for (let f = 0; f < faces.length; f += 1) {
      const F = faces[f], o = F[0] * 3; let x = 0, y = 0, z = 0
      for (let i = 1; i < F.length - 1; i += 1) { const s = F[i] * 3, t = F[i + 1] * 3, ax = P[s] - P[o], ay = P[s + 1] - P[o + 1], az = P[s + 2] - P[o + 2], bx = P[t] - P[o], by = P[t + 1] - P[o + 1], bz = P[t + 2] - P[o + 2]; x += ay * bz - az * by; y += az * bx - ax * bz; z += ax * by - ay * bx }
      const l = (Math.hypot(x, y, z) || 1) * (flip ? -1 : 1); N[f * 3] = x / l; N[f * 3 + 1] = y / l; N[f * 3 + 2] = z / l
      for (const i of F) touch[spot[i]].push(f)
    }
    const vn = []
    for (let f = 0; f < faces.length; f += 1) {
      const F = faces[f], m = F.length, nx = N[f * 3], ny = N[f * 3 + 1], nz = N[f * 3 + 2]; let edge = edges[f] || 0
      // A painted highlight is a thin line: broad bevels only get a hint of it.
      if (edge) { let short = Infinity; for (let i = 0; i < m; i += 1) { const s = F[i] * 3, t = F[(i + 1) % m] * 3, d = Math.hypot(P[s] - P[t], P[s + 1] - P[t + 1], P[s + 2] - P[t + 2]); if (d < short) short = d } edge *= Math.min(1, 0.034 / Math.max(short, 0.001)) }
      for (let i = 0; i < m; i += 1) { let x = 0, y = 0, z = 0; for (const g of touch[spot[F[i]]]) { const a = N[g * 3], b = N[g * 3 + 1], c = N[g * 3 + 2]; if (a * nx + b * ny + c * nz > cos) { x += a; y += b; z += c } } const l = Math.hypot(x, y, z) || 1; vn[i * 3] = x / l; vn[i * 3 + 1] = y / l; vn[i * 3 + 2] = z / l }
      for (let i = 1; i < m - 1; i += 1) for (let j = 0; j < 3; j += 1) { const c = j === 0 ? 0 : (j === 1) !== flip ? i : i + 1, s = F[c] * 3; pos.push(P[s], P[s + 1], P[s + 2]); nor.push(vn[c * 3], vn[c * 3 + 1], vn[c * 3 + 2]); data.push(slot, edge, bone, 1) }
    }
    return this
  }

  /** Chamfered box. top/bottom scale [x, z] at each end; lean shifts the top. */
  box(w, h, d, { b = 0.02, top = [1, 1], bottom = [1, 1], lean = [0, 0] } = {}) {
    const verts = [], c = Math.min(b, w * 0.45, h * 0.45, d * 0.45), id = (sx, sy, sz, a) => ((sx > 0) * 4 + (sy > 0) * 2 + (sz > 0)) * 3 + a
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (let a = 0; a < 3; a += 1) {
      let x = sx * (w / 2 - (a === 0 ? 0 : c)), y = sy * (h / 2 - (a === 1 ? 0 : c)), z = sz * (d / 2 - (a === 2 ? 0 : c))
      const t = y / h + 0.5
      x = x * (bottom[0] + (top[0] - bottom[0]) * t) + lean[0] * t; z = z * (bottom[1] + (top[1] - bottom[1]) * t) + lean[1] * t
      verts.push([x, y, z])
    }
    const faces = [], edges = [], face = (f, e) => { faces.push(f); edges.push(e) }
    const wind = (f, n) => { const [a, bb, cc] = f.map(i => V(...verts[i])); return bb.sub(a).cross(cc.sub(a)).dot(V(...n)) < 0 ? f.reverse() : f }
    for (const s of [-1, 1]) {
      face(wind([id(s, -1, -1, 0), id(s, 1, -1, 0), id(s, 1, 1, 0), id(s, -1, 1, 0)], [s, 0, 0]), 0)
      face(wind([id(-1, s, -1, 1), id(1, s, -1, 1), id(1, s, 1, 1), id(-1, s, 1, 1)], [0, s, 0]), 0)
      face(wind([id(-1, -1, s, 2), id(1, -1, s, 2), id(1, 1, s, 2), id(-1, 1, s, 2)], [0, 0, s]), 0)
      for (const r of [-1, 1]) {
        face(wind([id(s, r, -1, 0), id(s, r, 1, 0), id(s, r, 1, 1), id(s, r, -1, 1)], [s, r, 0]), 1)
        face(wind([id(s, -1, r, 0), id(s, 1, r, 0), id(s, 1, r, 2), id(s, -1, r, 2)], [s, 0, r]), 1)
        face(wind([id(-1, s, r, 1), id(1, s, r, 1), id(1, s, r, 2), id(-1, s, r, 2)], [0, s, r]), 1)
        for (const q of [-1, 1]) face(wind([id(s, r, q, 0), id(s, r, q, 1), id(s, r, q, 2)], [s, r, q]), 1)
      }
    }
    return this.add(verts, faces, edges, 20)
  }
  /** Turned shape: profile [[radius, y, edge]] from bottom to top around y. arc < 1 leaves it open. */
  lathe(profile, n = 14, { arc = 1, crease = 40, from = 0, sx = 1, sz = 1 } = {}) {
    n = this.seg(n)
    const verts = [], faces = [], edges = [], cols = arc < 1 ? n + 1 : n
    for (const [r, y] of profile) for (let i = 0; i < cols; i += 1) { const a = (from + i / n * arc) * TAU; verts.push([Math.sin(a) * r * sx, y, Math.cos(a) * r * sz]) }
    for (let j = 0; j < profile.length - 1; j += 1) for (let i = 0; i < n; i += 1) {
      const k = (i + 1) % cols, a = j * cols + i, b = j * cols + k, c = (j + 1) * cols + k, d = (j + 1) * cols + i, f = []
      for (const v of [a, b, c, d]) if (!f.some(u => Math.hypot(verts[u][0] - verts[v][0], verts[u][1] - verts[v][1], verts[u][2] - verts[v][2]) < 1e-6)) f.push(v)
      if (f.length > 2) { faces.push(f); edges.push(profile[j + 1][2] || 0) }
    }
    return this.add(verts, faces, edges, crease)
  }
  /** Chamfered cylinder along y. */
  cyl(r1, r2, h, { n = 12, b = 0.015, arc, crease } = {}) {
    const c = Math.min(b, h * 0.4, Math.max(r1, r2) * 0.5)
    return this.lathe([[0, -h / 2], [Math.max(0, r1 - c), -h / 2], [r1, -h / 2 + c, 1], [r2, h / 2 - c], [Math.max(0, r2 - c), h / 2, 1], [0, h / 2]], n, { arc, crease })
  }
  ball(r, { n = 14, m = 8, from = 0, to = 1, sx = 1, sy = 1, sz = 1 } = {}) {
    m = this.seg(m)
    const p = []
    for (let i = 0; i <= m; i += 1) { const a = -Math.PI / 2 + (from + (to - from) * i / m) * Math.PI; p.push([Math.cos(a) * r, Math.sin(a) * r * sy]) }
    return this.lathe(p, n, { sx, sz, crease: 60 })
  }
  ring(R, r, { n = 16, k = 6 } = {}) {
    const p = []
    for (let i = 0; i <= k; i += 1) { const a = i / k * TAU; p.push([R + Math.cos(a) * r, Math.sin(a) * r, i % 3 === 1 ? 0.6 : 0]) }
    return this.lathe(p, n, { crease: 70 })
  }
  /** Flat shape pushed along z, with chamfered rims. Points run counter-clockwise. */
  ext(points, depth, b = 0.012) {
    let area = 0
    points.forEach(([x, y], i) => { const [u, v] = points[(i + 1) % points.length]; area += x * v - u * y })
    const pts = area < 0 ? [...points].reverse() : points, n = pts.length, inset = pts.map(([x, y], i) => {
      const [ax, ay] = pts[(i + n - 1) % n], [cx, cy] = pts[(i + 1) % n], l1 = Math.hypot(x - ax, y - ay) || 1, l2 = Math.hypot(cx - x, cy - y) || 1
      let nx = -(y - ay) / l1 - (cy - y) / l2, ny = (x - ax) / l1 + (cx - x) / l2
      const len = Math.hypot(nx, ny) || 1, grow = Math.min(2.2, 2 / (len * len) * len)
      return [x + nx / len * b * grow, y + ny / len * b * grow]
    })
    const z = depth / 2, verts = [...inset.map(p => [...p, -z]), ...pts.map(p => [...p, -z + b]), ...pts.map(p => [...p, z - b]), ...inset.map(p => [...p, z])], faces = [], edges = []
    for (let i = 0; i < n; i += 1) { const k = (i + 1) % n; for (const [lo, e] of [[0, 1], [n, 0], [2 * n, 1]]) { faces.push([lo + i, lo + k, lo + n + k, lo + n + i]); edges.push(e) } }
    for (const t of ShapeUtils.triangulateShape(inset.map(p => new Vector2(...p)), [])) { faces.push([t[2], t[1], t[0]]); edges.push(0); faces.push(t.map(i => i + 3 * n)); edges.push(0) }
    return this.add(verts, faces, edges, 24)
  }
  /** Round tube along a path. */
  tube(path, r, n = 6) {
    n = this.detail ? n : 4
    const pts = path.map(p => V(...p)), verts = [], faces = []
    let up = V(0, 1, 0.01)
    pts.forEach((p, i) => {
      const dir = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize()
      if (Math.abs(dir.dot(up)) > 0.95) up = V(1, 0, 0.01)
      const u = up.clone().cross(dir).normalize(), w = dir.clone().cross(u), rad = Array.isArray(r) ? r[i] : r
      for (let k = 0; k < n; k += 1) { const a = k / n * TAU; const q = p.clone().addScaledVector(u, Math.cos(a) * rad).addScaledVector(w, Math.sin(a) * rad); verts.push([q.x, q.y, q.z]) }
    })
    for (let i = 0; i < pts.length - 1; i += 1) for (let k = 0; k < n; k += 1) { const l = (k + 1) % n; faces.push([i * n + k, i * n + l, (i + 1) * n + l, (i + 1) * n + k]) }
    faces.push(Array.from({ length: n }, (_, k) => n - 1 - k), Array.from({ length: n }, (_, k) => (pts.length - 1) * n + k))
    return this.add(verts, faces, [], 60)
  }
  /** Work in a frame that runs from a to b along +y, x kept level where possible. */
  between(a, b, fn, more = {}) {
    const A = V(...a), B = V(...b), y = B.clone().sub(A), len = y.length()
    y.normalize()
    const front = more.front ? V(...more.front) : V(0, 0, 1), x = y.clone().cross(front)
    if (x.length() < 1e-3) x.set(1, 0, 0)
    x.normalize().negate()
    const z = x.clone().cross(y).normalize(), mid = A.add(B).multiplyScalar(0.5)
    return this.put({ ...more, m: new Matrix4().makeBasis(x, y, z).setPosition(mid) }, () => fn(this, len))
  }
  /** A flat outline laid onto the top of a dome of radius r: heraldry that follows the pauldron. */
  onDome(points, size, r, { lift = 0.006, sx = 1, sy = 1, sz = 1, turn = 0 } = {}) {
    const c = Math.cos(turn), s = Math.sin(turn), map = ([u, v]) => { const a = (u * c - v * s) * size, b = (u * s + v * c) * size, t = Math.hypot(a, b) / r, k = t < 1e-6 ? 1 : Math.sin(t) / t; return [a * k * sx * (1 + lift / r), Math.cos(t) * (r + lift) * sy, -b * k * sz * (1 + lift / r)] }
    const tris = ShapeUtils.triangulateShape(points.map(p => new Vector2(...p)), []), verts = points.map(map)
    return this.add(verts, tris.map(t => { const [a, b, d] = t.map(i => V(...verts[i])); return b.sub(a).cross(d.sub(a)).y < 0 ? [t[2], t[1], t[0]] : t }), tris.map(() => 0.35), 60)
  }
  /** Irregular stone. */
  stone(r, seed = 1, { sy = 0.7, n = 7, m = 4 } = {}) {
    const verts = [], faces = [], cols = n
    for (let j = 0; j <= m; j += 1) for (let i = 0; i < cols; i += 1) { const a = (i + (j % 2) * 0.5) / cols * TAU, b = -Math.PI / 2 + j / m * Math.PI, k = r * (0.72 + hash(seed * 17 + (j === 0 || j === m ? j * 91 : i * 7 + j * 31)) * 0.5); verts.push([Math.cos(b) * Math.sin(a) * k, Math.sin(b) * k * sy, Math.cos(b) * Math.cos(a) * k]) }
    for (let j = 0; j < m; j += 1) for (let i = 0; i < cols; i += 1) { const a = j * cols + i, b = j * cols + (i + 1) % cols; if (j) faces.push(j % 2 ? [a, b, b + cols] : [a, b, a + cols]); if (j < m - 1) faces.push(j % 2 ? [a, b + cols, a + cols] : [b, b + cols, a + cols]); else if (!j) faces.push([a, b + cols, a + cols]) }
    return this.add(verts, faces, faces.map(() => 0.15), 12)
  }

  /** Finish: bake soft shadow from a coarse voxel copy, then hand over a geometry. */
  build({ cell = 0.055, strength = 1 } = {}) {
    const { pos, nor, data } = this, count = pos.length / 3, geometry = new BufferGeometry()
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < pos.length; i += 1) { const a = i % 3; if (pos[i] < min[a]) min[a] = pos[i]; if (pos[i] > max[a]) max[a] = pos[i] }
    if (strength) {
      const [mx, my, mz] = min, sx = Math.ceil((max[0] - mx) / cell) + 3, sy = Math.ceil((max[1] - my) / cell) + 3, sz = Math.ceil((max[2] - mz) / cell) + 3, grid = new Uint8Array(sx * sy * sz), inv = 1 / cell
      const cellAt = (x, y, z) => { const i = Math.floor((x - mx) * inv) + 1, j = Math.floor((y - my) * inv) + 1, l = Math.floor((z - mz) * inv) + 1; return i < 0 || j < 0 || l < 0 || i >= sx || j >= sy || l >= sz ? -1 : (l * sy + j) * sx + i }
      for (let t = 0; t < count; t += 3) {
        const a = t * 3, x = pos[a], y = pos[a + 1], z = pos[a + 2], ux = pos[a + 3] - x, uy = pos[a + 4] - y, uz = pos[a + 5] - z, vx = pos[a + 6] - x, vy = pos[a + 7] - y, vz = pos[a + 8] - z, ox = nor[a] * cell * 0.35, oy = nor[a + 1] * cell * 0.35, oz = nor[a + 2] * cell * 0.35
        const n = Math.min(24, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) * inv * 1.3) + 1)
        for (let i = 0; i <= n; i += 1) for (let j = 0; j <= n - i; j += 1) { const u = i / n, v = j / n, at = cellAt(x + ux * u + vx * v - ox, y + uy * u + vy * v - oy, z + uz * u + vz * v - oz); if (at >= 0) grid[at] = 1 }
      }
      for (let i = 0; i < count; i += 1) {
        const a = i * 3, x = pos[a], y = pos[a + 1], z = pos[a + 2], nx = nor[a], ny = nor[a + 1], nz = nor[a + 2]
        let dark = 0
        for (let r = 0; r < 3; r += 1) { const s = REACH[r] * cell, w = WEIGHT[r]; for (let d = 0; d < 15; d += 3) { const at = cellAt(x + (nx + SPREAD[d]) * s, y + (ny + SPREAD[d + 1]) * s, z + (nz + SPREAD[d + 2]) * s); if (at >= 0 && grid[at]) dark += w } }
        data[i * 4 + 3] = Math.max(0.12, 1 - dark * strength)
      }
    }
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
    geometry.setAttribute('aData', new BufferAttribute(new Float32Array(data), 4))
    geometry.computeBoundingSphere(); geometry.computeBoundingBox()
    return geometry
  }
}
