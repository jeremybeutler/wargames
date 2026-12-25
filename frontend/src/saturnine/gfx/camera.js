/**
 * One camera, from the whole table down to a single visor. Zooming in lowers the angle by itself, the way you
 * would crouch beside a table. Any input cancels a cinematic move at once.
 */
import { Plane, Ray, Raycaster, Vector2, Vector3 } from 'three'

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), NEAR = 3.4
export class CameraRig {
  constructor(camera, dom, { onTap, onHover, onMenu } = {}) {
    Object.assign(this, { camera, dom, onTap, onHover, onMenu })
    this.at = { x: 0, z: 0, y: 1, dist: 40, yaw: 0, lean: 0 }; this.goal = { ...this.at }; this.keys = new Set(); this.pointers = new Map(); this.shake = 0; this.far = 90; this.bounds = [30, 20]; this.ground = () => 0; this.blockers = []; this.still = false; this.speed = 1; this.ray = new Raycaster(); this.moved = true
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); (this.off ||= []).push(() => t.removeEventListener(e, f, o)) }
    on(dom, 'pointerdown', e => this.down(e)); on(window, 'pointermove', e => this.drag(e)); on(window, 'pointerup', e => this.up(e)); on(window, 'pointercancel', e => { this.pointers.delete(e.pointerId); this.grab = null })
    on(dom, 'wheel', e => { e.preventDefault(); this.cancel(); this.zoom(Math.exp(clamp(e.deltaY, -160, 160) * 0.0016), e.clientX, e.clientY) }, { passive: false }); on(dom, 'contextmenu', e => e.preventDefault()); on(dom, 'pointerleave', () => this.onHover?.(null))
    on(window, 'blur', () => this.keys.clear())
  }
  dispose() { this.off.forEach(f => f()) }
  /** Forget the table size and frame it all. */
  fit(board, ground) { this.bounds = [board.w / 2, board.h / 2]; this.ground = (x, z) => ground(x + board.w / 2, z + board.h / 2); this.far = Math.max(board.w * 0.98, board.h * 1.5) * 1.12; this.home() ; Object.assign(this.at, this.goal) }
  home(yaw = 0) { this.cancel(); Object.assign(this.goal, { x: this.lead?.[yaw ? 1 : 0] || 0, z: this.bounds[1] * 0.3 * Math.cos(yaw), dist: this.far * 0.62, yaw: this.turnTo(yaw), lean: 0 }) }
  overview() { this.cancel(); Object.assign(this.goal, { x: 0, z: this.bounds[1] * 0.04, dist: this.far, lean: 0.12 }) }
  turnTo(yaw) { const d = ((yaw - this.goal.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return this.goal.yaw + d }
  focus(x, z, dist, { yaw, soft = false, lean } = {}) { if (!soft) this.cancel(); Object.assign(this.goal, { x, z }); if (dist) this.goal.dist = clamp(dist, NEAR, this.far); if (yaw !== undefined) this.goal.yaw = this.turnTo(yaw); if (lean !== undefined) this.goal.lean = lean }
  /** A camera move the game asked for. Ends when the player touches anything. */
  cinema(x, z, dist, more = {}) { if (this.still || this.busy()) return false; this.before ||= { ...this.goal }; this.film = true; this.focus(x, z, dist, { ...more, soft: true }); return true }
  release() { if (this.film && this.before) Object.assign(this.goal, this.before); this.film = false; this.before = null }
  cancel() { this.film = false; this.before = null; this.touched = performance.now() }
  busy() { return this.grab || this.keys.size || performance.now() - (this.touched || -9e9) < 1400 }
  tiltOf(dist, lean) { const t = clamp(Math.log(dist / NEAR) / Math.log(this.far / NEAR), 0, 1); return clamp(0.17 + 0.86 * Math.pow(t, 1.2) + lean, 0.08, 1.5) }
  level() { return clamp(Math.log(this.at.dist / NEAR) / Math.log(this.far / NEAR), 0, 1) }
  zoom(f, cx, cy) {
    const g = this.goal, before = g.dist; g.dist = clamp(g.dist * f, NEAR, this.far); const k = 1 - g.dist / before
    if (cx !== undefined && Math.abs(k) > 1e-4) { const p = this.pick(cx, cy); if (p) { g.x += (p.x - g.x) * k * 0.85; g.z += (p.z - g.z) * k * 0.85 } } this.hold()
  }
  hold() { const g = this.goal; g.x = clamp(g.x, -this.bounds[0] - 1, this.bounds[0] + 1); g.z = clamp(g.z, -this.bounds[1] - 1, this.bounds[1] + 1); g.lean = clamp(g.lean, -0.9, 0.9) }
  pan(dx, dz) { const s = Math.sin(this.goal.yaw), c = Math.cos(this.goal.yaw); this.goal.x += dx * c + dz * s; this.goal.z += -dx * s + dz * c; this.hold() }
  rayAt(cx, cy) { const r = this.dom.getBoundingClientRect(); this.ray.setFromCamera(new Vector2((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2), this.camera); return this.ray.ray }
  /** Where a screen point meets the ground. */
  pick(cx, cy) { return this.meet(this.rayAt(cx, cy)) }
  meet(ray) {
    const p = new Vector3(); if (!(ray instanceof Ray)) return null
    if (ray.direction.y > -0.01) return null
    let t = Math.max(0, (7 - ray.origin.y) / ray.direction.y), last = t
    for (let i = 0; i < 260; i += 1) { ray.at(t, p); if (p.y <= this.ground(p.x, p.z)) { let a = last, b = t; for (let j = 0; j < 10; j += 1) { const m = (a + b) / 2; ray.at(m, p); if (p.y <= this.ground(p.x, p.z)) b = m; else a = m } ray.at(b, p); return p } last = t; t += Math.max(0.12, (p.y - this.ground(p.x, p.z)) * 0.6) }
    return ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), p)
  }
  down(e) {
    this.dom.setPointerCapture?.(e.pointerId); this.pointers.set(e.pointerId, [e.clientX, e.clientY]); this.start = [e.clientX, e.clientY]; this.far2 = 0
    if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; this.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), y: (a[1] + b[1]) / 2 }; this.grab = null; return }
    this.grab = { mode: e.button === 0 ? 'pan' : 'orbit', button: e.button, from: this.pick(e.clientX, e.clientY), last: [e.clientX, e.clientY], drag: false, type: e.pointerType, shift: e.shiftKey }
    if (e.button === 1) { this.grab.mode = 'pan'; e.preventDefault() }
    if (this.onGrab?.(e, this.grab)) this.grab.mode = 'model'
  }
  drag(e) {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, [e.clientX, e.clientY])
    if (this.pointers.size === 2 && this.pinch) { const [a, b] = [...this.pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), n = Math.atan2(b[1] - a[1], b[0] - a[0]), y = (a[1] + b[1]) / 2; this.cancel(); this.zoom(this.pinch.d / Math.max(20, d), (a[0] + b[0]) / 2, y); let da = n - this.pinch.a; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; this.goal.yaw += da; this.pinch = { d, a: n, y }; this.far2 = 99; return }
    const g = this.grab
    if (!g) { if (e.target === this.dom) this.onHover?.([e.clientX, e.clientY]); return }
    const dx = e.clientX - g.last[0], dy = e.clientY - g.last[1]; this.far2 = Math.max(this.far2, Math.hypot(e.clientX - this.start[0], e.clientY - this.start[1]))
    if (!g.drag && this.far2 < (g.type === 'touch' ? 10 : 5)) return
    g.drag = true; g.last = [e.clientX, e.clientY]
    if (g.mode === 'model') { this.onDragModel?.([e.clientX, e.clientY]); return }
    this.cancel()
    if (g.mode === 'orbit') { this.goal.yaw -= dx * 0.0052; this.goal.lean += dy * 0.0042; this.hold() } else { const k = this.at.dist * 2 * Math.tan(this.camera.fov * Math.PI / 360) / this.dom.clientHeight; this.pan(-dx * k, -dy * k / Math.max(0.35, Math.sin(this.tiltOf(this.at.dist, this.at.lean)))) }
  }
  up(e) {
    this.pointers.delete(e.pointerId); if (this.pinch) { if (!this.pointers.size) this.pinch = null; return }
    const g = this.grab; this.grab = null; if (!g) return
    if (g.mode === 'model' && g.drag) { this.onDropModel?.([e.clientX, e.clientY]); return }
    if (!g.drag) { if (g.button === 2) this.onMenu?.([e.clientX, e.clientY], e); else if (g.button === 0) this.onTap?.([e.clientX, e.clientY], e) }
  }
  kick(power) { if (!this.still) this.shake = Math.min(1, this.shake + power) }
  update(dt) {
    const k = this.keys, g = this.goal, a = this.at, v = this.speed * dt * (5 + a.dist * 0.85)
    if (k.size) { this.cancel(); const has = c => k.has(c); this.pan((has('right') - has('left')) * v, (has('down') - has('up')) * v); g.yaw += (has('turnR') - has('turnL')) * dt * 1.9; g.lean += (has('tiltU') - has('tiltD')) * dt * 0.9; if (has('in')) this.zoom(Math.exp(-dt * 1.9)); if (has('out')) this.zoom(Math.exp(dt * 1.9)); this.hold() }
    const ease = 1 - Math.exp(-dt * (this.film ? 2.6 : 9)); let change = 0
    for (const key of ['x', 'z', 'yaw', 'lean']) { const d = (g[key] - a[key]) * ease; a[key] += d; change += Math.abs(d) } const zd = (Math.log(g.dist) - Math.log(a.dist)) * ease; a.dist *= Math.exp(zd); change += Math.abs(zd)
    const eye = this.ground(clamp(a.x, -this.bounds[0], this.bounds[0]), clamp(a.z, -this.bounds[1], this.bounds[1])) + 0.95 * (1 - this.level() * 0.6); a.y += (eye - a.y) * ease
    let tilt = this.tiltOf(a.dist, a.lean), x, y, z
    // Rise over anything solid the lens would otherwise end up inside.
    for (let i = 0; i < 24; i += 1) { const flat = Math.cos(tilt) * a.dist; x = a.x + Math.sin(a.yaw) * flat; z = a.z + Math.cos(a.yaw) * flat; y = a.y + Math.sin(tilt) * a.dist; const inside = Math.abs(x) < this.bounds[0] && Math.abs(z) < this.bounds[1], floor = inside ? this.ground(x, z) + 0.5 : -1; if (y > floor && !this.blockers.some(b => y < b.top + 0.3 && Math.hypot(x - b.x, z - b.z) < b.r + 0.4)) break; tilt += 0.05 }
    this.lift = (this.lift ?? tilt) + (tilt - (this.lift ?? tilt)) * Math.min(1, dt * 12); const flat = Math.cos(this.lift) * a.dist; this.shake *= Math.exp(-dt * 5); const s = this.shake * this.shake * Math.min(1.4, a.dist * 0.02 + 0.12), t = performance.now() * 0.05
    this.camera.position.set(a.x + Math.sin(a.yaw) * flat + Math.sin(t * 1.7) * s, a.y + Math.sin(this.lift) * a.dist + Math.sin(t * 2.3) * s, a.z + Math.cos(a.yaw) * flat); this.camera.lookAt(a.x, a.y, a.z); this.camera.updateMatrixWorld(); this.moved = change > 1e-4 || this.shake > 0.01
  }
}
