/**
 * A tray of real tumbling dice. The rules have already rolled: each die is thrown so that it must land on its
 * given face, then the successes gather on one side and the failures on the other.
 */
import { AmbientLight, Color, CylinderGeometry, DirectionalLight, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, BufferAttribute, PerspectiveCamera, Quaternion, Scene, SRGBColorSpace, Vector3, WebGLRenderer, Euler } from 'three'
import { Kit } from './kit.js'

const MAX = 60, UP = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [-Math.PI / 2, 0, 0], 5: [Math.PI / 2, 0, 0], 3: [0, 0, Math.PI / 2], 4: [0, 0, -Math.PI / 2] }
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] }
const ease = t => 1 - (1 - t) ** 3
function dieGeometry(body, pip) {
  const k = new Kit(1); k.put({ slot: 0 }, () => k.box(1, 1, 1, { b: 0.13 }))
  // Lay pips on the top face of a die turned so that face is up.
  for (const [value, spots] of Object.entries(PIPS)) { const turn = new Quaternion().setFromEuler(new Euler(...UP[value])).invert(), e = new Euler().setFromQuaternion(turn); k.put({ rot: [e.x, e.y, e.z] }, () => { for (const [x, z] of spots) k.put({ at: [x * 0.24, 0.5, z * 0.24], slot: 1 }, () => k.cyl(0.092, 0.092, 0.03, { n: 10, b: 0.004 })) }) }
  const g = k.build({ strength: 0 }), d = g.attributes.aData, c = new Float32Array(d.count * 3), a = new Color(body), b = new Color(pip), hi = a.clone().lerp(new Color('#ffffff'), 0.4)
  for (let i = 0; i < d.count; i += 1) { const q = d.getX(i) > 0.5 ? b : a.clone().lerp(hi, d.getY(i) > 0 ? 0.6 : 0); c.set([q.r, q.g, q.b], i * 3) } g.setAttribute('color', new BufferAttribute(c, 3)); return g
}
export class DiceTray {
  constructor(canvas, { sound = () => {} } = {}) {
    this.canvas = canvas; this.sound = sound; this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true }); this.renderer.outputColorSpace = SRGBColorSpace; this.renderer.setClearColor(0, 0)
    this.scene = new Scene(); this.camera = new PerspectiveCamera(26, 2.6, 0.1, 80); this.scene.add(new AmbientLight('#c9b99c', 1.5)); const key = new DirectionalLight('#ffe9c8', 3.4); key.position.set(-4, 9, 5); this.scene.add(key); const rim = new DirectionalLight('#7f9fd8', 1.4); rim.position.set(6, 3, -5); this.scene.add(rim)
    const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.02 }); this.sets = [['#e6dcc0', '#231c16'], ['#5d1712', '#f0dfba']].map(([a, b]) => { const m = new InstancedMesh(dieGeometry(a, b), mat, MAX); m.instanceMatrix.setUsage(DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.setColorAt(0, new Color(1, 1, 1)); this.scene.add(m); return m })
    this.shade = new InstancedMesh(new CylinderGeometry(0.62, 0.62, 0.01, 16), new MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.32, depthWrite: false }), MAX); this.shade.count = 0; this.shade.frustumCulled = false; this.scene.add(this.shade); this.dice = []; this.resize()
  }
  resize() { const w = this.canvas.clientWidth || 340, h = this.canvas.clientHeight || 120; this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix() }
  /** Rows of slots centred on the tray, and the camera distance that shows them all. */
  layout(n, split) {
    const wide = this.camera.aspect, rows = n <= 7 ? 1 : n <= 18 ? 2 : n <= 36 ? 3 : 4, cols = Math.ceil(n / rows) + (split ? 1 : 0), pitch = 1.34, span = Math.max(cols * pitch, rows * pitch * wide * 0.74, 5.2)
    this.camera.position.set(0, span / wide / Math.tan(0.227) * 0.52 + 1.5, span / wide * 0.42 + 1.1); this.camera.lookAt(0, 0, 0.05); return { rows, cols, pitch }
  }
  /** Throw dice. ok marks successes; without it nothing is sorted. Resolves once they can be read. */
  roll(values, ok, side = 0, { pace = 1, skip = () => false } = {}) {
    this.done?.(); const shown = values.slice(0, MAX), n = shown.length; if (!n) return Promise.resolve()
    const { rows, cols, pitch } = this.layout(n, Boolean(ok) && n > 1), at = i => { const row = i % rows, col = Math.floor(i / rows); return [(col - (Math.ceil(n / rows) - 1) / 2) * pitch, (row - (rows - 1) / 2) * pitch] }, order = shown.map((_, i) => i); if (ok) order.sort((a, b) => (ok[b] ? 1 : 0) - (ok[a] ? 1 : 0) || shown[b] - shown[a])
    const wins = ok ? ok.slice(0, MAX).filter(Boolean).length : n, slot = new Map(order.map((die, k) => { const win = !ok || ok[die], i = win ? k : k - wins, total = Math.ceil(wins / rows) + Math.ceil((n - wins) / rows), gap = ok && wins && wins < n ? 0.75 : 0, col = Math.floor(i / rows) + (win ? 0 : Math.ceil(wins / rows)), x = (col - (total - 1) / 2) * pitch + (win ? -gap / 2 : gap / 2); return [die, [x, (i % rows - (rows - 1) / 2) * pitch]] }))
    this.dice = shown.map((v, i) => { const spin = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), [x, z] = at(i); return { v, side, win: !ok || Boolean(ok[i]), judged: Boolean(ok), from: [-cols * 0.9 - 4 - Math.random() * 3, 3 + Math.random() * 2, (Math.random() - 0.5) * 4], land: [x + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.2], home: slot.get(i), spin, turns: 9 + Math.random() * 8, wait: i / n * 0.22, yaw: (Math.random() - 0.5) * 0.7, face: new Quaternion().setFromEuler(new Euler(...UP[v])) } })
    this.sets.forEach((m, i) => { m.count = i === side ? n : 0 }); this.shade.count = n; this.sound('dice', { ui: true, power: Math.min(1, 0.4 + n / 20) }); const T = { fall: 0.62, sort: 0.3 }
    return new Promise(resolve => {
      const t0 = performance.now(); let over = false; const finish = () => { if (!over) { over = true; if (this.done === finish) this.done = null; resolve() } }; this.done = finish
      const step = () => { if (over) return; const quick = skip() || pace > 2.4, t = quick ? 9 : (performance.now() - t0) / 1000 * pace; this.draw(t, T); if (t > T.fall + 0.25 + T.sort) finish(); else requestAnimationFrame(step) }; step()
    })
  }
  draw(t, T) {
    const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), yaw = new Quaternion(), up = new Vector3(0, 1, 0), c = new Color()
    this.dice.forEach((d, i) => {
      const k = Math.max(0, Math.min(1, (t - d.wait) / T.fall)), e = ease(k), after = Math.max(0, Math.min(1, (t - T.fall - 0.25) / T.sort)), j = after * after * (3 - 2 * after), hop = k < 1 ? Math.abs(Math.cos(k * Math.PI * 2.5)) * (1 - k) ** 1.6 * 3.4 : 0
      const x = d.from[0] + (d.land[0] - d.from[0]) * e, z = d.from[2] + (d.land[1] - d.from[2]) * e; p.set(x + (d.home[0] - x) * j, 0.5 + hop + (d.judged && d.win ? 0.16 * j : 0), z + (d.home[1] - z) * j); yaw.setFromAxisAngle(up, d.yaw * (1 - j * 0.7)); q.setFromAxisAngle(d.spin, d.turns * (1 - e) ** 1.4); q.multiply(yaw).multiply(d.face); s.setScalar(d.judged && !d.win ? 1 - 0.16 * j : 1); m.compose(p, q, s); const set = this.sets[d.side]; set.setMatrixAt(i, m)
      if (!d.judged) c.setRGB(1, 1, 1); else if (d.win) c.setRGB(1 + 0.55 * j, 1 + 0.32 * j, 1 - 0.1 * j); else c.setScalar(1 - 0.62 * j); set.setColorAt(i, c); m.makeScale(s.x, 1, s.x).setPosition(p.x + hop * 0.2, 0.01, p.z + hop * 0.12); this.shade.setMatrixAt(i, m)
    })
    for (const x of [...this.sets, this.shade]) { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true } this.renderer.render(this.scene, this.camera)
  }
  clear() { this.done?.(); this.dice = []; for (const x of [...this.sets, this.shade]) x.count = 0; this.renderer.render(this.scene, this.camera) }
  dispose() { this.done?.(); this.sets.forEach(s => s.geometry.dispose()); this.renderer.dispose() }
}
