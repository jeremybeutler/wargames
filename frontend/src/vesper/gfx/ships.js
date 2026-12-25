import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { NOISE, noiseUniforms } from './glsl.js'

/**
 * Warships built from code, one silhouette per fleet. Ships point along +Z and are about 10 units long.
 * Each part carries a paint colour and a "lit" value: 0 plain, 1 plated with windows, 2 glowing glass, 3 engine.
 */
const PLAIN = 0, PLATED = 1, GLASS = 2, DRIVE = 3

class Yard {
  constructor(look) {
    this.parts = []
    this.engines = []
    this.guns = []
    this.paint = new THREE.Color(look.paint); this.second = new THREE.Color(look.second); this.trim = new THREE.Color(look.trim)
    this.glow = new THREE.Color(look.glow); this.drive = new THREE.Color(look.drive)
  }
  add(geometry, color, lit = PLATED, mirror = false) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name)
    const count = g.attributes.position.count, colors = new Float32Array(count * 3), lits = new Float32Array(count).fill(lit)
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.setAttribute('lit', new THREE.BufferAttribute(lits, 1))
    this.parts.push(g)
    if (mirror) {
      const m = g.clone(), p = m.attributes.position
      // Flip across the keel, then swap two corners so faces still point outward.
      for (let i = 0; i < p.count; i += 3) {
        const v = [0, 1, 2].map(k => [-p.getX(i + k), p.getY(i + k), p.getZ(i + k)])
        p.setXYZ(i, ...v[0]); p.setXYZ(i + 1, ...v[2]); p.setXYZ(i + 2, ...v[1])
      }
      this.parts.push(m)
    }
    return this
  }
  box(w, h, d, x, y, z, color = this.paint, lit = PLATED, mirror = x !== 0) {
    return this.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color, lit, mirror)
  }
  /** A hull lofted through rings: [z, half width, half height, centre y]. corner squares off the section (0 round, 1 box). */
  hull(rings, color = this.paint, { sides = 8, corner = 0.55, x = 0, lit = PLATED, mirror = x !== 0 } = {}) {
    const at = ([z, w, h, y = 0], i) => {
      const a = (i + 0.5) / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 + corner * (1 / Math.max(Math.abs(c), Math.abs(s)) - 1)
      return new THREE.Vector3(x + c * w * k, y + s * h * k, z)
    }
    const out = [], tri = (a, b, c) => out.push(...a.toArray(), ...b.toArray(), ...c.toArray())
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < sides; i++) {
      const a = at(rings[r], i), b = at(rings[r], i + 1), c = at(rings[r + 1], i), d = at(rings[r + 1], i + 1)
      tri(a, b, d); tri(a, d, c)
    }
    for (const [ring, front] of [[rings[0], false], [rings.at(-1), true]]) {
      const middle = new THREE.Vector3(x, ring[3] || 0, ring[0])
      for (let i = 0; i < sides; i++) front ? tri(middle, at(ring, i), at(ring, i + 1)) : tri(middle, at(ring, i + 1), at(ring, i))
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
    return this.add(g, color, lit, mirror)
  }
  /** A flat plate cut from an outline of [z, y] points, standing upright; tilt leans it outward like a wing. */
  plate(points, thick, { x = 0, y = 0, z = 0, tilt = 0, color = this.paint, lit = PLATED, mirror = x !== 0 || tilt !== 0 } = {}) {
    const shape = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)))
    const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: thick * 0.35, bevelThickness: thick * 0.35, bevelSegments: 1, curveSegments: 6 })
    g.translate(0, 0, -thick / 2).rotateY(-Math.PI / 2).rotateZ(-tilt).translate(x, y, z)
    return this.add(g, color, lit, mirror)
  }
  tube(r1, r2, length, x, y, z, color = this.paint, lit = PLATED, { sides = 10, mirror = x !== 0, axis = 'z' } = {}) {
    const g = new THREE.CylinderGeometry(r1, r2, length, sides)
    if (axis === 'z') g.rotateX(Math.PI / 2)
    if (axis === 'x') g.rotateZ(Math.PI / 2)
    return this.add(g.translate(x, y, z), color, lit, mirror)
  }
  spire(x, y, z, height, r = 0.12, color = this.trim) {
    this.box(r * 2.2, height * 0.42, r * 2.2, x, y + height * 0.21, z, this.paint)
    this.box(r * 2.6, height * 0.05, r * 2.6, x, y + height * 0.42, z, color, PLAIN)
    const g = new THREE.ConeGeometry(r * 1.25, height * 0.58, 4).rotateY(Math.PI / 4).translate(x, y + height * 0.71, z)
    return this.add(g, color, PLAIN, x !== 0)
  }
  engine(x, y, z, r) {
    this.tube(r * 0.86, r * 1.12, r * 1.7, x, y, z, this.second, PLAIN, { sides: 12 })
    this.tube(r * 0.8, r * 0.8, 0.06, x, y, z - r * 0.86, this.drive, DRIVE, { sides: 12 })
    for (const s of x ? [1, -1] : [1]) this.engines.push(new THREE.Vector3(x * s, y, z - r * 0.9).setComponent(0, x * s), r)
    return this
  }
  turrets(x, y, from, to, count, size = 0.16) {
    for (let i = 0; i < count; i++) {
      const z = from + (to - from) * (count > 1 ? i / (count - 1) : 0)
      this.tube(size, size * 1.2, size * 0.8, x, y, z, this.second, PLAIN, { sides: 8, axis: 'y' })
      this.box(size * 0.16, size * 0.16, size * 2.2, x + size * 0.32, y + size * 0.45, z + size * 1.1, this.trim, PLAIN)
      this.guns.push(new THREE.Vector3(x, y + size, z), new THREE.Vector3(-x, y + size, z))
    }
    return this
  }
  /** Gun ports along the flank. */
  broadside(x, y, from, to, count, size = 0.13) {
    for (let i = 0; i < count; i++) {
      const z = from + (to - from) * i / Math.max(1, count - 1)
      this.box(size * 1.6, size * 1.5, size * 1.5, x, y, z, this.second, PLAIN)
      this.tube(size * 0.34, size * 0.42, size * 2.2, x + Math.sign(x) * size * 1.3, y, z, this.trim, PLAIN, { sides: 6, axis: 'x' })
      this.guns.push(new THREE.Vector3(x + Math.sign(x) * size * 2, y, z), new THREE.Vector3(-x - Math.sign(x) * size * 2, y, z))
    }
    return this
  }
  build() {
    const geometry = mergeGeometries(this.parts)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    const engines = []
    for (let i = 0; i < this.engines.length; i += 2) engines.push({ at: this.engines[i], r: this.engines[i + 1] })
    return { geometry, engines, guns: this.guns }
  }
}

/** Repeats a part along the hull. */
const each = (count, from, to, draw) => { for (let i = 0; i < count; i++) draw(from + (to - from) * (count > 1 ? i / (count - 1) : 0), i) }

const HULLS = {
  // A mourning ship: a long black needle under tall folded sails, with a half sun at its crest.
  morrow(y) {
    y.hull([[-4.2, 0.5, 0.6], [-3, 0.72, 0.85], [0, 0.62, 0.72], [3, 0.36, 0.42], [5.6, 0.05, 0.06]])
    y.hull([[-3.4, 0.4, 0.3, 0.85], [-1, 0.42, 0.36, 0.9], [1.6, 0.22, 0.16, 0.66]], y.second)
    y.plate([[-3.8, 0], [-0.6, 0], [-1.6, 1.5], [-3.4, 3.1], [-4.4, 3.4]], 0.07, { x: 0.34, y: 0.7, tilt: 0.22, color: y.second, lit: PLAIN })
    y.plate([[-3.6, 0], [-0.4, 0], [-1.9, -1.4], [-3.9, -2.1]], 0.07, { x: 0.36, y: -0.4, tilt: -0.5, color: y.second, lit: PLAIN })
    y.plate([[-3.86, 0], [-3.7, 0], [-4.3, 3.36], [-4.46, 3.4]], 0.12, { x: 0.34, y: 0.7, tilt: 0.22, color: y.trim, lit: PLAIN })
    y.box(0.06, 0.06, 6.2, 0.42, 0.42, 1.2, y.trim, PLAIN)
    y.add(new THREE.TorusGeometry(0.62, 0.06, 6, 24, Math.PI).translate(0, 1.2, -0.4), y.trim, PLAIN)
    y.add(new THREE.CircleGeometry(0.5, 20, 0, Math.PI).translate(0, 1.2, -0.4), y.glow, GLASS).add(new THREE.CircleGeometry(0.5, 20, 0, Math.PI).rotateY(Math.PI).translate(0, 1.2, -0.4), y.glow, GLASS)
    each(5, -2.8, 0.9, (z, i) => y.spire(0, 1, z - 0.3, 1.5 - i * 0.2, 0.09))
    y.broadside(0.68, -0.05, -2.6, 1.8, 9, 0.11).turrets(0, 0.62, 2, 3.2, 2, 0.14)
    y.engine(0, -0.05, -4.5, 0.44).engine(0.52, -0.15, -4.1, 0.24)
  },
  // A machine for taking down walls: a split drill prow, crane gantries and slab sides.
  quarry(y) {
    y.hull([[-4, 1.2, 0.95], [-3.4, 1.35, 1.05], [1.8, 1.35, 1.05], [2.5, 1.05, 0.85]], y.paint, { corner: 1 })
    y.box(0.5, 1.5, 4.6, 1.4, 0, -0.8, y.second)
    for (const [z, r] of [[2.9, 0.98], [3.4, 0.8], [3.9, 0.6], [4.4, 0.4], [4.85, 0.2]]) y.tube(r * 0.72, r, 0.42, 0, 0, z, z % 1 > 0.5 ? y.trim : y.second, PLAIN, { sides: 10 })
    each(8, 0, 7, (_, i) => { const a = i / 8 * Math.PI * 2; y.add(new THREE.BoxGeometry(0.1, 0.16, 2.3).rotateX(-0.38).translate(0, 0.72, 3.75).rotateZ(a), y.trim, PLAIN) })
    each(5, -3, 1.4, z => { y.box(0.14, 1.5, 0.14, 0.8, 1.6, z, y.trim, PLAIN); y.box(1.75, 0.14, 0.16, 0, 2.3, z, y.trim, PLAIN) })
    y.box(0.12, 0.12, 4.7, 0.8, 2.3, -0.8, y.trim, PLAIN).box(0.7, 0.5, 0.8, 0, 2.05, -0.2, y.second)
    y.box(1.3, 1.1, 1.3, 0, 1.55, -3.1).box(0.9, 0.7, 0.8, 0, 2.4, -3.2, y.second).box(0.92, 0.12, 0.05, 0, 2.5, -2.78, y.glow, GLASS)
    y.broadside(1.7, 0.3, -2.8, 1.2, 6, 0.2).broadside(1.7, -0.35, -2.5, 0.9, 5, 0.18)
    y.engine(0.68, 0.35, -4.3, 0.44).engine(0.68, -0.5, -4.3, 0.36)
  },
  // Welded from wrecks: five long tines reaching forward, and nothing quite matches.
  harrow(y) {
    y.hull([[-3.8, 0.7, 0.5], [-2.6, 1.05, 0.7], [-0.6, 0.9, 0.6], [0.6, 0.55, 0.4]], y.paint, { sides: 6, corner: 0.3 })
    y.box(4.4, 0.34, 0.8, 0, 0.05, 0.1, y.second)
    y.hull([[0.2, 0.26, 0.22], [3, 0.2, 0.18], [5.4, 0.02, 0.03]], y.paint, { sides: 6 })
    y.hull([[0, 0.22, 0.2, -0.05], [2.6, 0.17, 0.15, -0.15], [4.5, 0.02, 0.02, -0.35]], y.second, { sides: 6, x: 1.02 })
    y.hull([[-0.2, 0.19, 0.18, -0.05], [2, 0.14, 0.14, -0.2], [3.7, 0.02, 0.02, -0.5]], y.paint, { sides: 6, x: 2.02 })
    for (const [x, z] of [[0, 4.2], [1.02, 3.3], [2.02, 2.5]]) y.tube(0.07, 0.15, 0.5, x, x ? -0.18 : 0, z, y.trim, GLASS, { sides: 6 })
    y.box(0.8, 0.8, 1.5, 0.5, 0.75, -2.1, y.paint, PLATED, false).box(0.55, 1.3, 0.6, -0.42, 1, -2.7, y.second, PLATED, false).box(0.3, 0.6, 1.9, -1.05, 0.5, -1.7, y.trim, PLAIN, false)
    y.spire(-0.42, 1.6, -2.7, 1.3, 0.08).box(0.5, 0.1, 0.05, 0.5, 0.95, -1.33, y.glow, GLASS, false)
    y.plate([[-3.4, 0], [-1.6, 0], [-2.8, 1.5], [-3.6, 1.7]], 0.09, { x: 0.9, y: 0.1, tilt: 1.15, color: y.second })
    y.turrets(0.75, 0.62, -1.4, -0.2, 2, 0.17).broadside(2.15, 0.1, -0.1, 0.4, 2, 0.15)
    y.engine(0, 0, -4.05, 0.46).engine(0.8, 0.1, -3.7, 0.3)
  },
  // Built for the deep: a ribbed, rounded hull like a great bell laid on its side, with organ pipes along its back.
  choir(y) {
    y.hull([[-3.9, 0.55, 0.55], [-3.2, 1, 1], [-1.6, 1.28, 1.28], [0.6, 1.36, 1.36], [2.4, 1.1, 1.1], [3.5, 0.62, 0.62], [3.9, 0.2, 0.2]], y.paint, { sides: 18, corner: 0 })
    each(9, -3.1, 2.9, z => { const t = (z + 0.1) / 4.1, r = 1.4 * Math.sqrt(Math.max(0.1, 1 - t * t * 0.72)); y.add(new THREE.TorusGeometry(r, 0.07, 6, 28).translate(0, 0, z), y.trim, PLAIN) })
    each(7, -2.6, 0.8, (z, i) => { const h = 1.5 - Math.abs(i - 2.5) * 0.2; y.tube(0.1, 0.13, h, 0.18, 1.2 + h / 2, z, y.trim, PLAIN, { axis: 'y', sides: 8 }).tube(0.075, 0.075, 0.05, 0.18, 1.22 + h, z, y.glow, GLASS, { axis: 'y', sides: 8 }) })
    each(4, -1.9, 1.9, z => y.tube(0.3, 0.3, 0.14, 1.28, 0, z, y.glow, GLASS, { axis: 'x', sides: 12 }).tube(0.38, 0.38, 0.1, 1.27, 0, z, y.second, PLAIN, { axis: 'x', sides: 12 }))
    y.tube(0.42, 0.62, 0.5, 0, 0, 3.8, y.second, PLAIN, { sides: 16 }).tube(0.36, 0.36, 0.05, 0, 0, 4.06, y.glow, GLASS, { sides: 16 })
    y.plate([[-3.7, 0], [-2.2, 0], [-3.4, 1.2], [-4.2, 1.35]], 0.12, { x: 0.7, y: -0.55, tilt: 2.2, color: y.second })
    y.broadside(1.3, -0.62, -2, 2, 6, 0.13).turrets(0.62, 1.16, 1.2, 1.9, 2, 0.15)
    y.engine(0, 0, -4.15, 0.52).engine(0.66, 0, -3.6, 0.22)
  },
  // A lighthouse under way: a caged lamp amidships, held by flying buttresses between two towers.
  lampwrights(y) {
    y.hull([[-4.2, 0.85, 0.5, -0.3], [-3.4, 1.05, 0.62, -0.3], [2.6, 0.95, 0.56, -0.3], [4, 0.5, 0.42, -0.2], [4.7, 0.16, 0.3, -0.1]], y.paint, { corner: 0.75 })
    y.box(2.3, 0.16, 6.4, 0, 0.3, -0.7, y.trim, PLAIN)
    y.add(new THREE.IcosahedronGeometry(0.62, 4).translate(0, 1.45, 0), y.glow, GLASS)
    each(8, 0, 7, (_, i) => { const a = (i + 0.5) / 8 * Math.PI * 2; y.box(0.08, 1.9, 0.08, Math.cos(a) * 0.86, 1.35, Math.sin(a) * 0.86, y.trim, PLAIN, false) })
    for (const h of [0.5, 2.3]) y.tube(1, 1, 0.12, 0, h, 0, y.trim, PLAIN, { axis: 'y', sides: 16 })
    y.add(new THREE.ConeGeometry(1, 0.8, 8).translate(0, 2.75, 0), y.second, PLAIN).spire(0, 3, 0, 1.1, 0.07)
    y.box(1.1, 2.1, 1.2, 0, 1.35, -2.6).box(0.8, 0.9, 0.9, 0, 2.8, -2.6).spire(0, 3.2, -2.6, 2, 0.17).spire(0.5, 2.3, -2.1, 1.2, 0.09).spire(0.5, 2.3, -3.1, 1.2, 0.09)
    y.box(0.8, 1.2, 0.9, 0, 0.9, 2.2).spire(0, 1.5, 2.2, 1.7, 0.14)
    for (const z of [-1.7, 1.55]) y.add(new THREE.TorusGeometry(0.95, 0.07, 5, 12, Math.PI / 2).rotateY(z < 0 ? -Math.PI / 2 : Math.PI / 2).translate(0.55, 0.5, z), y.trim, PLAIN, true)
    each(7, -3.2, 2.2, z => y.box(0.12, 0.72, 0.2, 1.1, -0.05, z, y.trim, PLAIN))
    y.broadside(1.06, -0.3, -2.9, 2, 8, 0.12)
    y.engine(0.42, -0.3, -4.5, 0.36).engine(0, 0.4, -4.1, 0.22)
  },
  // A falling bird: hooked prow, long wings swept down and back.
  kestrels(y) {
    y.hull([[-3.4, 0.35, 0.34], [-2, 0.62, 0.55], [0.6, 0.6, 0.55], [2.6, 0.4, 0.42, 0.05], [3.7, 0.24, 0.3, 0], [4.5, 0.05, 0.1, -0.45]], y.paint, { corner: 0.3 })
    y.hull([[-1.6, 0.3, 0.2, 0.6], [0.4, 0.34, 0.26, 0.66], [1.7, 0.12, 0.1, 0.5]], y.second)
    y.plate([[1.6, 0], [-1.2, 0], [-2.2, 1.6], [-3.9, 3.7], [-3, 3.5], [-0.6, 1.9]], 0.12, { x: 0.45, y: 0.12, tilt: 1.82, lit: PLAIN })
    y.plate([[1.72, 0], [1.5, 0], [-0.7, 1.9], [-3.05, 3.5], [-3.3, 3.72], [-0.5, 2]], 0.17, { x: 0.45, y: 0.12, tilt: 1.82, color: y.trim, lit: PLAIN })
    each(4, 0, 3, (_, i) => y.plate([[0, 0], [-0.5, 0], [-1.5, 0.95], [-1.25, 1]], 0.07, { x: 1.15 + i * 0.55, y: -0.1 - i * 0.16, z: -1.15 - i * 0.55, tilt: 1.82, color: y.second, lit: PLAIN }))
    y.plate([[-2.4, 0], [-1.3, 0], [-3, 1.1], [-3.9, 1.3]], 0.08, { y: 0.4, color: y.second })
    y.plate([[-3.3, 0], [-2.4, 0], [-3.9, 1.5], [-4.7, 1.7]], 0.08, { x: 0.2, y: 0, tilt: 1.45, color: y.trim, lit: PLAIN })
    y.box(0.2, 0.07, 0.05, 0.2, 0.33, 3.2, y.glow, GLASS).turrets(0.3, 0.56, 1.5, 2.4, 2, 0.12).broadside(0.62, -0.1, -1.2, 1, 5, 0.11)
    y.engine(0.3, 0, -3.6, 0.27).engine(1.5, -0.32, -1.9, 0.2)
  },
  // Grain haulers at war: rows of drums on a spine, behind a prow like a plough.
  ploughshares(y) {
    y.box(0.8, 0.7, 7.6, 0, 0, -0.4, y.second)
    each(4, -2.7, 1.5, z => { y.tube(0.78, 0.78, 1.2, 0.95, 0.15, z, y.paint, PLATED, { sides: 14 }); for (const s of [-0.5, 0.5]) y.tube(0.82, 0.82, 0.1, 0.95, 0.15, z + s, y.trim, PLAIN, { sides: 14 }) })
    each(3, -2, 0.8, z => y.tube(0.62, 0.62, 1, 0, 1, z, y.paint, PLATED, { sides: 14 }).tube(0.66, 0.66, 0.1, 0, 1, z, y.trim, PLAIN, { sides: 14 }))
    y.hull([[2.2, 0.9, 0.8], [3.2, 0.85, 0.75], [3.9, 0.4, 0.8, -0.1]], y.paint, { corner: 0.8 })
    y.plate([[2.4, 0.9], [4.2, 0.6], [5.2, -0.9], [3.6, -1.1], [2.2, -0.7]], 0.12, { x: 0.35, tilt: 0.16, color: y.trim, lit: PLAIN })
    y.box(1, 1, 1.2, 0, 1.25, 2.3).box(0.7, 0.5, 0.8, 0, 1.95, 2.2, y.second).box(0.74, 0.1, 0.05, 0, 2, 2.62, y.glow, GLASS).spire(0, 2.2, 2.1, 1.2, 0.08)
    y.box(1.7, 1.2, 1, 0, 0.1, -3.9).turrets(0.55, 0.8, 2.6, 3, 1, 0.2).broadside(1.72, 0.15, -2.7, 1.5, 4, 0.2)
    y.engine(0.5, 0.3, -4.65, 0.38).engine(0.5, -0.5, -4.65, 0.3)
  },
  // A courier made for speed: slim white-trimmed hull, two long tail streamers and high thin masts.
  swallowtails(y) {
    y.hull([[-2.4, 0.3, 0.26], [-1, 0.5, 0.42], [1.4, 0.44, 0.36], [3.6, 0.2, 0.17], [5.5, 0.02, 0.02]], y.paint, { corner: 0.15, sides: 10 })
    y.hull([[-1.4, 0.22, 0.16, 0.46], [0.5, 0.26, 0.2, 0.46], [2, 0.08, 0.06, 0.34]], y.trim, { sides: 10, corner: 0.1 })
    y.plate([[0.9, 0], [-1.6, 0], [-2.6, 1.9], [-1.7, 1.9], [0, 0.9]], 0.08, { x: 0.3, y: 0.05, tilt: 1.38, lit: PLAIN })
    y.plate([[1.02, 0], [0.8, 0], [-0.1, 0.92], [-1.75, 1.92], [-1.55, 1.98], [0.1, 0.98]], 0.13, { x: 0.3, y: 0.05, tilt: 1.38, color: y.trim, lit: PLAIN })
    y.hull([[-5.8, 0.02, 0.05, 0.36], [-4.4, 0.08, 0.13, 0.22], [-2.6, 0.15, 0.17, 0.05], [-0.6, 0.1, 0.1, 0]], y.paint, { x: 0.86, sides: 6 })
    y.plate([[-2.6, 0], [-4, 0.08], [-6, 1.15], [-5.7, 0.5]], 0.05, { x: 0.86, y: 0.14, tilt: 0.3, color: y.trim, lit: PLAIN })
    y.plate([[-0.2, 0], [-1.1, 0], [-1.7, 1.9], [-1.5, 1.95]], 0.05, { y: 0.55, color: y.trim, lit: PLAIN }).plate([[0.3, 0], [-0.7, 0], [-1.2, -1.3], [-1, -1.35]], 0.05, { y: -0.3, color: y.trim, lit: PLAIN })
    y.box(0.12, 0.05, 0.6, 0.2, 0.56, 1, y.glow, GLASS).broadside(0.5, 0, -0.9, 1.2, 5, 0.09).turrets(0, 0.34, 2.4, 3, 2, 0.1)
    y.engine(0, 0, -2.6, 0.27).engine(0.86, 0.05, -2.9, 0.15)
  },
}

const built = {}
/** The flagship of a fleet: { geometry, engines, guns }. */
export function shipModel(look) {
  if (built[look.key]) return built[look.key]
  const yard = new Yard(look)
  HULLS[look.key](yard)
  return built[look.key] = yard.build()
}

/** Orbital forts: a stepped tower on a ring, used for garrisons and the walls of Vesper. */
export function stationModel(look) {
  const key = look.key + look.trim
  if (built[key]) return built[key]
  const y = new Yard(look)
  y.tube(1.5, 1.9, 0.9, 0, 0, 0, y.paint, PLATED, { axis: 'y', sides: 12 }).tube(1.05, 1.35, 1.3, 0, 1.05, 0, y.paint, PLATED, { axis: 'y', sides: 12 }).tube(0.7, 0.9, 1.3, 0, 2.3, 0, y.second, PLATED, { axis: 'y', sides: 12 })
  y.tube(1.2, 0.5, 1.2, 0, -1, 0, y.second, PLATED, { axis: 'y', sides: 12 }).tube(0.3, 0.05, 1.4, 0, -2.2, 0, y.trim, PLAIN, { axis: 'y', sides: 8 })
  for (const [r, h] of [[2.02, 0.42], [1.42, 1.66], [0.96, 2.92]]) y.tube(r, r, 0.12, 0, h, 0, y.trim, PLAIN, { axis: 'y', sides: 24 })
  y.add(new THREE.TorusGeometry(2.9, 0.13, 6, 40).rotateX(Math.PI / 2), y.trim, PLAIN)
  each(8, 0, 7, (_, i) => {
    const a = i / 8 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
    y.add(new THREE.BoxGeometry(1.3, 0.14, 0.2).translate(2.3, 0, 0).rotateY(-a), y.second, PLAIN)
    y.add(new THREE.BoxGeometry(0.5, 0.42, 0.5).translate(2.95, 0, 0).rotateY(-a), y.paint, PLATED)
    y.add(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 6).rotateZ(Math.PI / 2).translate(3.5, 0.08, 0).rotateY(-a), y.trim, PLAIN)
    // Recessed docking bays alternate with armored ribs around the gun deck.
    const bay = i % 2 === 0
    y.add(new THREE.BoxGeometry(0.18, bay ? 0.47 : 1.24, bay ? 0.84 : 0.16)
      .translate(1.75, bay ? -0.06 : 0.18, 0).rotateY(-a), y.second, PLAIN)
    if (bay) {
      y.add(new THREE.BoxGeometry(0.06, 0.08, 0.64).translate(1.86, 0.12, 0).rotateY(-a), y.glow, GLASS)
      y.add(new THREE.BoxGeometry(0.7, 0.08, 0.92).translate(2, -0.27, 0).rotateY(-a), y.trim, PLAIN)
    }
    y.guns.push(new THREE.Vector3(c * 3.9, 0.1, s * 3.9))
    if (i % 2) y.spire(c * 1.12, 1.7, s * 1.12, 1.3, 0.09)
  })
  y.spire(0, 2.9, 0, 2.1, 0.16)
  y.add(new THREE.SphereGeometry(0.24, 12, 8).translate(0, 5.05, 0), y.glow, GLASS)
  return built[key] = y.build()
}

/** Plating, soot, edge wear and lit windows are painted in the shader, so hulls stay sharp at any distance. */
export function shipMaterial(look, { instanced = false } = {}) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.46, flatShading: true })
  const uniforms = { ...noiseUniforms(), uGlow: { value: new THREE.Color(look.glow) }, uDrive: { value: new THREE.Color(look.drive) }, uTime: { value: 0 }, uPower: { value: 1 }, uBurn: { value: 0 }, uHeat: { value: 1 } }
  material.userData.uniforms = uniforms
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float lit;varying float vLit;varying vec3 vAt,vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit=lit;vAt=position;vUp=normal;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}
varying float vLit;varying vec3 vAt,vUp;uniform vec3 uGlow,uDrive;uniform float uTime,uPower,uBurn,uHeat;
float box2(vec2 p,vec2 b,float e){vec2 d=abs(p)-b;return (1.-smoothstep(-e,e,d.x))*(1.-smoothstep(-e,e,d.y));}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 face=abs(normalize(cross(dFdx(vAt),dFdy(vAt))));
vec2 plane=face.x>.6?vAt.zy:face.y>.6?vAt.zx:vAt.xy;
float px=max(fwidth(plane.x),fwidth(plane.y));
float near=1.-smoothstep(.02,.12,px);
// Plates of mixed sizes: big sections, some of them split again, with thin seams instead of a brick pattern.
float side=face.x>.6?1.:face.y>.6?2.:3.;
vec2 big=plane*vec2(.62,1.15)+vec2(.31,.17)*side;vec3 r=hash3(vec3(floor(big),side)+9.);
vec2 cut=vec2(r.x>.55?3.:r.x>.25?2.:1.,r.y>.6?3.:r.y>.3?2.:1.),fine=fract(big)*cut;vec3 r2=hash3(vec3(floor(big)*7.+floor(fine),side+20.));
vec2 gapA=min(fract(big),1.-fract(big))/vec2(.62,1.15),gapB=min(fract(fine),1.-fract(fine))/(vec2(.62,1.15)*cut);
float seam=max(1.-smoothstep(.006,.016+px,min(gapA.x,gapA.y)),.55*(1.-smoothstep(.003,.01+px,min(gapB.x,gapB.y))));
float bolts=(1.-smoothstep(.012,.02+px,length(gapB-.045)))*step(.4,r2.z);
float grime=fbm(vAt*1.7,4),streak=fbm(vec3(vAt.z*7.,vAt.y*.8,vAt.x*7.),4);
diffuseColor.rgb*=mix(1.,.9+.13*r.z+.12*r2.x,near)*(1.-.5*seam*near)*(1.-.25*bolts*near);
diffuseColor.rgb*=.94+.42*grime;
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.42,smoothstep(.02,.42,streak)*.55);
diffuseColor.rgb*=.62+.38*smoothstep(-1.2,.7,vAt.y);
float windows=0.;
if(vLit>.5&&vLit<1.5&&face.y<.6){vec2 w=plane*vec2(9.,6.5);vec3 k=hash3(vec3(floor(w),4.));vec2 q=fract(w)-.5;
  float deck=step(.42,hash3(vec3(floor(w.y),7.,2.)).x)*step(.3,hash3(vec3(floor(w.x*.17),floor(w.y),5.)).y);
  windows=box2(q,vec2(.2,.27),px*4.5)*step(.38,k.x)*deck;windows=mix(deck*.13,windows,1.-smoothstep(.02,.07,px));windows*=.4+.75*k.y;}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=vLit<.5?clamp(.72+(r2.y-.5)*.08*near-grime*.15,.4,1.):clamp(roughnessFactor+(r2.y-.5)*.3*near+seam*.2*near-grime*.3,.22,1.);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float edgeLight=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
totalEmissiveRadiance+=(vec3(.10,.14,.22)*edgeLight+uGlow*windows*1.45)*uPower;
if(vLit>2.5)totalEmissiveRadiance+=mix(uDrive,vec3(1.),.2)*(3.4+.7*sin(uTime*31.+vAt.x*9.))*uPower;
else if(vLit>1.5){float rimmed=.55+.75*pow(1.-abs(dot(normal,normalize(vViewPosition))),1.5);totalEmissiveRadiance+=uGlow*uGlow*rimmed*(1.25+.5*fbm(vAt*4.+uTime*.2,3))*uPower;diffuseColor.rgb*=.2;}
if(uBurn>0.){float b=smoothstep(1.-uBurn,1.2-uBurn*.7,fbm(vAt*1.3+vec3(0.,-uTime*.05,0.),5)+.6);diffuseColor.rgb*=1.-b*.85;totalEmissiveRadiance+=vec3(1.,.26,.05)*pow(b*(1.-b)*4.,1.+3.*(1.-uHeat))*1.75*uHeat*(.7+.3*sin(uTime*9.+vAt.z*5.));}`)
  }
  material.customProgramCacheKey = () => 'vesper-ship' + instanced
  return material
}

/** Soft light for metal to reflect: a warm side, a cold side and dark space. */
export function spaceLight(renderer) {
  const scene = new THREE.Scene()
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: 'varying vec3 vN;void main(){vN=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vN;void main(){vec3 n=normalize(vN);vec3 c=vec3(.03,.035,.06);
      c+=vec3(2.6,2.2,1.7)*pow(max(0.,dot(n,normalize(vec3(-.7,.5,.6)))),14.);c+=vec3(.16,.26,.55)*pow(max(0.,dot(n,normalize(vec3(.9,-.1,-.5)))),2.);
      c+=vec3(.3,.14,.34)*pow(max(0.,dot(n,normalize(vec3(.1,-.9,.3)))),3.);gl_FragColor=vec4(c,1.);}` })))
  const generator = new THREE.PMREMGenerator(renderer), map = generator.fromScene(scene, 0.02).texture
  generator.dispose()
  return map
}
