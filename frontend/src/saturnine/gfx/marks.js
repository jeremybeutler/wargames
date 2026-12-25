/** Tactical markings painted on the table: zones, reach, objectives, shell marks, sight. Shapes as well as colour. */
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three'
import { PX } from './ground.js'

export const INK = { gold: '#ffcf6b', amber: '#ff9a3c', bone: '#efe2bd', red: '#ff4a32', blue: '#6fb7ff', green: '#8fe08a', dim: '#a89c82', violet: '#c79aff' }
/** A hex colour as linear light, for anything drawn in the 3D scene. */
export const rgb = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)

/** Outline a set of grid cells as smooth loops (marching squares on a blurred mask). */
export function outline(cells, cols, rows, cell) {
  const mask = new Float32Array((cols + 2) * (rows + 2)), W = cols + 2; for (const at of cells) mask[(((at / cols) | 0) + 1) * W + (at % cols) + 1] = 1
  const f = new Float32Array(mask.length); for (let j = 1; j <= rows; j += 1) for (let i = 1; i <= cols; i += 1) { let s = 0; for (let b = -1; b < 2; b += 1) for (let a = -1; a < 2; a += 1) s += mask[(j + b) * W + i + a] * (a && b ? 1 : a || b ? 2 : 4); f[j * W + i] = s / 16 }
  const next = new Map(), key = (i, j, side) => (j * W + i) * 2 + side, spot = new Map(), L = 0.45
  const cut = (i, j, side) => { const k = key(i, j, side); if (!spot.has(k)) { const a = f[j * W + i], b = side ? f[(j + 1) * W + i] : f[j * W + i + 1], t = (L - a) / (b - a || 1); spot.set(k, side ? [(i - 1) * cell, (j - 1 + t) * cell] : [(i - 1 + t) * cell, (j - 1) * cell]) } return k }
  const link = (a, b) => { if (next.has(a)) next.get(a).push(b); else next.set(a, [b]) }
  for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= cols; i += 1) {
    const c = (f[j * W + i] > L ? 1 : 0) | (f[j * W + i + 1] > L ? 2 : 0) | (f[(j + 1) * W + i + 1] > L ? 4 : 0) | (f[(j + 1) * W + i] > L ? 8 : 0); if (!c || c === 15) continue
    const T = () => cut(i, j, 0), R = () => cut(i + 1, j, 1), B = () => cut(i, j + 1, 0), E = () => cut(i, j, 1)
    ;({ 1: () => link(E(), T()), 2: () => link(T(), R()), 3: () => link(E(), R()), 4: () => link(R(), B()), 5: () => { link(E(), T()); link(R(), B()) }, 6: () => link(T(), B()), 7: () => link(E(), B()), 8: () => link(B(), E()), 9: () => link(B(), T()), 10: () => { link(T(), R()); link(B(), E()) }, 11: () => link(B(), R()), 12: () => link(R(), E()), 13: () => link(R(), T()), 14: () => link(T(), E()) })[c]()
  }
  const loops = []; while (next.size) { const start = next.keys().next().value, loop = []; let at = start; do { loop.push(spot.get(at)); const n = next.get(at); if (!n) break; const to = n.pop(); if (!n.length) next.delete(at); at = to } while (at !== start && loop.length < 20000); if (loop.length > 5) loops.push(loop) }
  return loops
}

/** Paints everything onto the table's overlay canvas. */
export class Overlay {
  constructor(table) { this.table = table; this.c = table.pen; this.last = '' }
  begin() { const { c } = this; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); c.setTransform(PX, 0, 0, PX, 0, 0); c.lineJoin = c.lineCap = 'round' }
  end() { this.table.overlay.needsUpdate = true }
  path(poly) { const { c } = this; c.beginPath(); poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath() }
  hatch(color, alpha, gap = 1.1) { const { c } = this, { w, h } = this.table.board; c.save(); c.clip(); c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = 0.1; c.beginPath(); for (let i = -h; i < w + h; i += gap) { c.moveTo(i, 0); c.lineTo(i + h, h) } c.stroke(); c.restore() }
  zone(poly, color, { alpha = 0.12, hatch = false, dash = null, width = 0.16 } = {}) { const { c } = this; this.path(poly); c.fillStyle = color; c.globalAlpha = alpha; c.fill(); if (hatch) { this.hatch(color, 0.32) ; this.path(poly) } c.globalAlpha = 0.85; c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); c.globalAlpha = 1 }
  loops(loops, color, { alpha = 0.16, dash = null, width = 0.14 } = {}) { const { c } = this; c.beginPath(); for (const loop of loops) { loop.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath() } c.globalAlpha = alpha; c.fillStyle = color; c.fill('evenodd'); c.globalAlpha = 0.95; c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); c.globalAlpha = 1 }
  circle(x, y, r, color, { width = 0.1, dash = null, alpha = 0.9, fill = 0 } = {}) { const { c } = this; c.beginPath(); c.arc(x, y, r, 0, 7); if (fill) { c.globalAlpha = fill; c.fillStyle = color; c.fill() } c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); c.globalAlpha = 1 }
  /** hold: null, 'mine', 'theirs' or 'contested'. Mine is a solid ring, theirs is spiked, contested is split. */
  objective(o, hold, colors, idle) {
    const { c } = this, col = hold === 'mine' ? colors.mine : hold === 'theirs' ? colors.theirs : hold === 'contested' ? INK.amber : INK.bone, r = 3
    this.circle(o.x, o.y, r, col, { width: hold ? 0.16 : 0.09, dash: hold === 'contested' ? [0.9, 0.55] : hold ? null : [0.22, 0.4], alpha: idle ? 0.35 : 0.9, fill: hold ? 0.09 : 0.03 })
    c.strokeStyle = col; c.lineWidth = 0.13; c.globalAlpha = idle ? 0.3 : 0.9
    for (let i = 0; i < 8; i += 1) { const a = i / 8 * 6.283 + 0.3927; if (hold === 'theirs') { c.beginPath(); c.moveTo(o.x + Math.cos(a - 0.09) * r, o.y + Math.sin(a - 0.09) * r); c.lineTo(o.x + Math.cos(a) * (r + 0.55), o.y + Math.sin(a) * (r + 0.55)); c.lineTo(o.x + Math.cos(a + 0.09) * r, o.y + Math.sin(a + 0.09) * r); c.stroke() } else if (i % 2 && hold !== 'contested') { c.beginPath(); c.moveTo(o.x + Math.cos(a) * (r - 0.35), o.y + Math.sin(a) * (r - 0.35)); c.lineTo(o.x + Math.cos(a) * (r + 0.1), o.y + Math.sin(a) * (r + 0.1)); c.stroke() } }
    c.globalAlpha = 1
  }
  shell(m) { this.circle(m.x, m.y, m.size / 2, INK.red, { width: 0.16, dash: [0.55, 0.3], fill: 0.2 }); const { c } = this; c.strokeStyle = INK.red; c.lineWidth = 0.14; c.beginPath(); for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { c.moveTo(m.x + a * m.size * 0.3, m.y + b * m.size * 0.3); c.lineTo(m.x + a * m.size * 0.62, m.y + b * m.size * 0.62) } c.stroke() }
  grid(step = 6) { const { c } = this, { w, h } = this.table.board; c.globalAlpha = 0.3; c.strokeStyle = INK.bone; c.lineWidth = 0.06; c.beginPath(); for (let x = step; x < w; x += step) { c.moveTo(x, 0); c.lineTo(x, h) } for (let y = step; y < h; y += step) { c.moveTo(0, y); c.lineTo(w, y) } c.stroke(); c.globalAlpha = 1 }
  /** Shade what cannot be seen. seen(i, j) for one-inch squares. */
  sight(seen, color) { const { c } = this, { w, h } = this.table.board; c.fillStyle = color; c.globalAlpha = 0.2; for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) if (seen(i, j)) c.fillRect(i, j, 1, 1); c.globalAlpha = 1 }
}

/** Crisp lines laid over the ground: measured paths, range arcs. Rebuilt on every hover, so kept small. */
export class Strips {
  constructor(group, heightAt, shared, max = 5200) {
    this.heightAt = heightAt; this.max = max; this.pos = new BufferAttribute(new Float32Array(max * 3), 3); this.col = new BufferAttribute(new Float32Array(max * 4), 4); this.tex = new BufferAttribute(new Float32Array(max * 3), 3)
    const g = new BufferGeometry(); g.setAttribute('position', this.pos); g.setAttribute('aColor', this.col); g.setAttribute('aTex', this.tex); const index = []; for (let i = 0; i + 3 < max; i += 4) index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3); g.setIndex(index)
    this.mesh = new Mesh(g, new ShaderMaterial({ uniforms: { uTime: shared.time }, transparent: true, depthWrite: false, side: DoubleSide, vertexShader: 'attribute vec4 aColor; attribute vec3 aTex; varying vec4 vC; varying vec3 vT; void main(){ vC=aColor; vT=aTex; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z-=.0014*gl_Position.w; }', fragmentShader: 'varying vec4 vC; varying vec3 vT; uniform float uTime; void main(){ float d=abs(vT.y); float e=fwidth(vT.y); float a=1.-smoothstep(1.-e*1.5,1.,d); if(vT.z>.5&&vT.z<1.5) a*=step(fract(vT.x/.7-uTime*.9),.62); if(vT.z>1.5) a*=step(fract(vT.x/.5),.45); if(a<.01) discard; gl_FragColor=vec4(vC.rgb*1.35,vC.a*a); }' }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; group.add(this.mesh); this.clear()
  }
  clear() { this.n = 0; this.mesh.geometry.setDrawRange(0, 0) }
  /** style: 0 solid, 1 marching dashes, 2 dots. */
  line(points, color, { width = 0.1, alpha = 0.95, style = 0, lift = 0.09 } = {}) {
    const pts = []; for (let i = 1; i < points.length; i += 1) { const [a, b] = [points[i - 1], points[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / 0.45)); for (let k = i > 1 ? 1 : 0; k <= n; k += 1) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]) }
    let run = 0; for (let i = 1; i < pts.length; i += 1) {
      if (this.n + 4 > this.max) return; const a = pts[i - 1], b = pts[i], p = pts[Math.max(0, i - 2)], q = pts[Math.min(pts.length - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, na = side(p, b), nb = side(a, q)
      for (const [v, nn, s, t] of [[a, na, 1, run], [a, na, -1, run], [b, nb, 1, run + len], [b, nb, -1, run + len]]) { const x = v[0] + nn[0] * s * width, y = v[1] + nn[1] * s * width; this.pos.setXYZ(this.n, x, this.heightAt(x, y) + lift, y); this.col.setXYZW(this.n, ...color, alpha); this.tex.setXYZ(this.n, t, s, style); this.n += 1 } run += len
    }
  }
  arc(x, y, r, color, opts = {}) { const n = Math.max(24, Math.round(r * 5)), { w, h } = opts; let run = []; const flush = () => { if (run.length > 1) this.line(run, color, opts); run = [] }; for (let i = 0; i <= n; i += 1) { const a = i / n * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (px < 0 || py < 0 || px > w || py > h) flush(); else run.push([px, py]) } flush() }
  arrow(path, color, opts = {}) { const b = path[path.length - 1], a = path[path.length - 2]; if (!a) return; const f = Math.atan2(b[1] - a[1], b[0] - a[0]), s = (opts.width || 0.1) * 5.5; for (const t of [2.55, -2.55]) this.line([b, [b[0] + Math.cos(f + t) * s, b[1] + Math.sin(f + t) * s]], color, { ...opts, style: 0 }) }
  commit() { this.mesh.geometry.setDrawRange(0, this.n / 4 * 6); for (const a of [this.pos, this.col, this.tex]) a.needsUpdate = true }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
const side = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] }
