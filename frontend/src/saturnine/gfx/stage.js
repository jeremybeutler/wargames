/**
 * The living table. The interface hands it a battle state to show, a view to mark up, and events to act out.
 * It never decides anything: skip every animation and the battle is exactly the same.
 */
import { Color, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { BOARDS } from '../data/boards.js'
import { LEGIONS } from '../data/legions.js'
import { segmentPoly } from '../engine/geometry.js'
import { terrain } from '../engine/terrain.js'
import { Armies } from './armies.js'
import { CameraRig } from './camera.js'
import { Effects } from './effects.js'
import { buildTable } from './ground.js'
import { Kit } from './kit.js'
import { INK, Overlay, rgb, Strips } from './marks.js'
import { QUALITY, Scenery } from './scene.js'

export const PACE = { full: 0.85, standard: 1.25, fast: 2.8 }
const wait = s => new Promise(r => setTimeout(r, s * 1000))
const MOVE_SPEED = { move: 8.5, rush: 12, setup: 9, charge: 14, pile: 9, pursue: 13, consolidate: 8, disengage: 11, fall: 12, reposition: 9 }

export class Stage {
  constructor(canvas, { quality = 1, sound, calm = false, particles = true, onFrame, onTap, onMenu, onHover } = {}) {
    this.canvas = canvas; this.scenery = new Scenery(canvas, { quality }); this.camera = this.scenery.camera; this.sound = sound || (() => {}); this.onFrame = onFrame; this.pace = PACE.standard; this.skipping = false; this.particles = particles
    this.rig = new CameraRig(this.camera, canvas, { onTap: (p, e) => onTap?.(this.probe(...p), e), onMenu: (p, e) => onMenu?.(this.probe(...p), e), onHover: p => { this.pointer = p; this.pointerMoved = true } }); this.onHover = onHover; this.setCalm(calm)
    this.scenery.onRumble = (power, angle) => this.sound('distant', { x: this.board ? this.board.w / 2 + Math.cos(angle) * 40 : 0, y: this.board ? this.board.h / 2 + Math.sin(angle) * 40 : 0, power })
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(canvas.parentElement || canvas); this.resize(); this.cost = []; this.loop = this.loop.bind(this)
  }
  setCalm(on) { this.calm = on; this.rig.still = on; this.scenery.calm = on; this.scenery.shared.mood.value.x = on ? 0 : 1 }
  setQuality(level) { this.scenery.setQuality(level); this.scenery.scale = 1 }
  resize() { const box = (this.canvas.parentElement || this.canvas).getBoundingClientRect(); if (box.width && box.height) this.scenery.resize(box.width, box.height); this.nudge = true }

  async load(state, { progress = () => {}, mood = 'ash' } = {}) {
    this.stop(); this.unload(); this.state = state; const turn = this.turn = (this.turn || 0) + 1, stale = () => this.turn !== turn // closed, or asked for another table, while loading
    const board = this.board = state.table || BOARDS[state.board]; this.scenery.setMood(mood); progress(0.05, 'Laying out the table'); await wait(0.02); if (stale()) return
    this.table = buildTable(board, this.scenery.renderer, this.scenery.shared, { quality: QUALITY[this.scenery.level].detail, tints: state.sides.map(s => LEGIONS[s.legion].paint).map(p => `#${new Color(p.armour).lerp(new Color('#3a3632'), 0.35).getHexString()}`) }); this.group = this.table.group; this.heightAt = this.table.heightAt; this.scenery.scene.add(this.group); this.scenery.frame(board, this.heightAt); this.t = terrain(board)
    progress(0.35, 'Painting the armies'); await wait(0.02); if (stale()) return
    this.armies = new Armies(this.group, this.scenery.shared); this.armies.calm = this.calm; await this.armies.load(state, this.heightAt, { detail: this.scenery.level, progress: f => progress(0.35 + f * 0.55, 'Painting the armies') }); if (stale()) return
    this.effects = new Effects(this.group, this.scenery.shared, { heightAt: this.heightAt, sound: (n, o) => this.sound(n, o), flash: (at, p, s, c, r) => this.scenery.flash([at[0] - board.w / 2, at[1], at[2] - board.h / 2], this.calm ? p * 0.4 : p, s, c, r), shake: p => this.rig.kick(p) }); this.effects.ambient(board.decor.map(d => ({ ...d, lift: this.t.solids.reduce((h, s) => (Math.hypot(s.x - d.x, s.y - d.y) < (s.r || Math.min(s.w, s.d) / 2) ? s.h * 0.8 : h), 0.25) })), this.particles ? 1 : 0.3)
    this.armies.onStep = f => { const p = { x: f.x, y: f.h + 0.1, z: f.y }; this.effects.dust(p, f.heavy > 1 ? 0.7 : 0.35, 1); this.sound(f.heavy > 1 ? 'stomp' : 'tread', { x: f.x, y: f.y, power: f.heavy > 1 ? 0.9 : 0.4 }); if (f.heavy > 1) this.rig.kick(0.1) }
    this.strips = new Strips(this.group, this.heightAt, this.scenery.shared); this.reach = new Strips(this.group, this.heightAt, this.scenery.shared, 2400); this.overlay = new Overlay(this.table); this.tokens(state)
    this.rig.fit(board, this.heightAt); this.rig.blockers = this.table.solids.filter(s => s.solid.h > 3).map(s => ({ x: s.solid.x - board.w / 2, z: s.solid.y - board.h / 2, r: s.solid.r || Math.min(s.solid.w, s.solid.d) / 2, top: s.top })); progress(0.95, 'Lighting the sky'); await wait(0.02); if (stale()) return; this.scenery.renderer.compile(this.scenery.scene, this.camera); this.scenery.renderer.shadowMap.needsUpdate = true; this.start(); progress(1, ''); return true
  }
  /** Objective markers: little brass cogitator posts, numbered by shape not colour. */
  tokens(state) {
    const k = new Kit(1); k.put({ at: [0, 0.12, 0], slot: 'casing' }, () => k.cyl(0.52, 0.44, 0.24, { n: 8, b: 0.05, crease: 20 })); k.put({ at: [0, 0.27, 0], slot: 'trim' }, () => k.cyl(0.36, 0.33, 0.1, { n: 8, b: 0.03 })); k.put({ at: [0, 0.62, 0], slot: 'metal' }, () => k.cyl(0.09, 0.07, 0.7, { n: 8 })); k.put({ at: [0, 1.06, 0] }, () => { k.put({ slot: 'trim' }, () => { k.put({ rot: [Math.PI / 2, 0, 0] }, () => k.ring(0.27, 0.05, { n: 18 })); for (let i = 0; i < 4; i += 1) k.put({ rot: [0, 0, i * Math.PI / 2 + 0.785] }, () => k.put({ at: [0, 0.34, 0] }, () => k.box(0.08, 0.12, 0.07, { b: 0.02, top: [0.5, 1] }))) }); k.put({ slot: 'glow' }, () => k.ball(0.17, { n: 12, m: 8 })) }); const g = k.build({ cell: 0.08 })
    this.posts = state.objectives.map(o => { const mat = new MeshStandardMaterial({ color: '#8b7440', metalness: 0.75, roughness: 0.42 }), mesh = new Mesh(g, mat); mat.onBeforeCompile = s => { s.uniforms.uLit = mat.userData.lit; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aData; flat varying float vSlot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlot=aData.x;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat varying float vSlot; uniform vec3 uLit;').replace('#include <color_fragment>', 'if(vSlot>5.5&&vSlot<6.5) diffuseColor.rgb=vec3(.03); if(vSlot>2.5&&vSlot<3.5) diffuseColor.rgb=vec3(.3);').replace('#include <emissivemap_fragment>', 'if(vSlot>7.5&&vSlot<8.5) totalEmissiveRadiance+=uLit*(.55+.3*vNormal.z);') }; mat.userData.lit = { value: new Color(INK.bone) }; mesh.position.set(o.x, this.heightAt(o.x, o.y), o.y); mesh.castShadow = true; this.group.add(mesh); return { id: o.id, mesh, lit: mat.userData.lit.value, x: o.x, y: o.y } })
  }
  unload() { if (!this.table) return; this.armies?.clear(); this.effects?.dispose(); this.strips?.dispose(); this.reach?.dispose(); this.posts?.forEach((p, i) => { p.mesh.removeFromParent(); p.mesh.material.dispose(); if (!i) p.mesh.geometry.dispose() }); this.table.dispose(); this.table = null }
  dispose() { this.turn = -1; this.stop(); this.unload(); this.watch.disconnect(); this.rig.dispose(); this.scenery.dispose() }
  start() { if (this.running) return; this.running = true; this.then = performance.now(); requestAnimationFrame(this.loop) }
  stop() { this.running = false }

  loop(now) {
    if (!this.running) return; requestAnimationFrame(this.loop); if (document.hidden || this.paused) { this.then = now; return }
    const gap = (now - this.then) / 1000, quiet = !this.rig.moved && !this.armies.moving() && !this.effects.jobs.length && !this.pointerMoved && !this.rig.grab; if (quiet && !this.nudge && gap < 0.03) return
    this.then = now; const dt = Math.min(0.05, gap), t0 = performance.now(); this.nudge = false; this.tick(dt); this.watchCost(gap, performance.now() - t0, quiet)
  }
  tick(dt) {
    const s = this.scenery; this.rig.update(dt); s.shared.focus.value.set(this.rig.at.x, 0, this.rig.at.z); const changed = this.armies.update(dt * Math.max(1, this.pace * 0.8), this.rig.level()); this.effects.update(dt * Math.max(1, this.pace * 0.7)); if (changed) s.renderer.shadowMap.needsUpdate = true
    this.seeThrough(dt); if (this.pointerMoved && this.pointer) { this.pointerMoved = false; this.onHover?.(this.probe(...this.pointer)) } s.tick(dt); s.render(); this.onFrame?.(this)
  }
  /** Drop resolution when frames run long, and raise it again when there is room. */
  watchCost(gap, cpu, quiet) { if (quiet || gap > 0.25) return; this.cost.push(gap); if (this.cost.length < 40) return; const mid = [...this.cost].sort((a, b) => a - b)[20]; this.cost = []; this.frame = mid * 1000; const s = this.scenery; if (mid > 0.03 && s.scale > 0.62) { s.scale = Math.max(0.6, s.scale - 0.12) } else if (mid < 0.0175 && s.scale < 1) s.scale = Math.min(1, s.scale + 0.06); void cpu }
  /** Fade scenery standing between the lens and what the player is looking at. */
  seeThrough(dt) {
    const c = this.camera.position, cx = c.x + this.board.w / 2, cy = c.z + this.board.h / 2, want = new Set(), eyes = (this.watching || []).map(id => this.armies.figures.get(id)).filter(f => f?.shown).slice(0, 14).map(f => [f.x, f.y, f.h + f.tall * 0.4]); if (this.rig.level() < 0.62) eyes.push([this.rig.at.x + this.board.w / 2, this.rig.at.z + this.board.h / 2, this.rig.at.y])
    for (const [x, y, h] of eyes) for (const s of this.table.solids) { if (want.has(s) || c.y <= h) continue; const k = Math.min(1, (s.top - h) / (c.y - h)); if (k <= 0) continue; if (segmentPoly(this.t.solids[s.index].poly, x, y, x + (cx - x) * k, y + (cy - y) * k) < 0.1) want.add(s) }
    for (const s of this.table.solids) { const to = want.has(s) ? (this.rig.at.dist < 18 ? 1 : 0.72) : 0, v = s.fade.value; if (Math.abs(v - to) > 0.004) s.fade.value = v + (to - v) * (1 - Math.exp(-dt * 9)) }
  }

  // ---------------------------------------------------------------- pointing
  toTable(p) { return p && { x: p.x + this.board.w / 2, y: p.z + this.board.h / 2, h: p.y } }
  probe(cx, cy) {
    const ray = this.rig.rayAt(cx, cy).clone(), at = this.toTable(this.rig.meet(ray)); ray.origin.x += this.board.w / 2; ray.origin.z += this.board.h / 2
    const hit = this.armies.hit(ray, 0.12), ground = at && Math.hypot(at.x - ray.origin.x, at.h - ray.origin.y, at.y - ray.origin.z), inside = at && at.x >= 0 && at.y >= 0 && at.x <= this.board.w && at.y <= this.board.h
    const model = hit && (!ground || hit.t < ground + 1.2) ? hit.figure.id : null; return { model, unit: model ? this.armies.figures.get(model).unit : null, at: inside ? at : null, client: [cx, cy] }
  }
  /** Screen position of a table point: [x, y, inFront]. */
  screen(x, y, up = 0, out = new Vector3()) { out.set(x - this.board.w / 2, this.heightAt(x, y) + up, y - this.board.h / 2).project(this.camera); const [w, h] = this.scenery.size; return [(out.x * 0.5 + 0.5) * w, (0.5 - out.y * 0.5) * h, out.z < 1] }
  centre(unit) { let n = 0, x = 0, y = 0, tall = 0, r = 0; for (const f of this.armies.order) if (f.unit === unit && f.shown && !f.dead) { n += 1; x += f.x; y += f.y; tall = Math.max(tall, f.tall) } if (!n) return null; x /= n; y /= n; for (const f of this.armies.order) if (f.unit === unit && f.shown) r = Math.max(r, Math.hypot(f.x - x, f.y - y) + f.r); return { x, y, tall, r, n } }
  focusUnit(id, close = false) { const c = this.centre(id); if (c) this.rig.focus(c.x - this.board.w / 2, c.y - this.board.h / 2, close ? Math.max(5.5, c.r * 3.4) : Math.min(this.rig.goal.dist, 30)) }
  /** Bring a place into view, but only if it is not already comfortably visible. */
  attend(points, { dist, force = false, yaw, foot = 0 } = {}) { // foot: the share of the screen at the bottom that a panel is about to cover
    if (!points.length || (this.follow === false && !force)) return; const [w, h] = this.scenery.size, m = Math.min(w, h) * 0.13; if (!force && points.every(p => { const [x, y, ok] = this.screen(p.x, p.y, 0.8); return ok && x > m && x < w - m && y > m * 0.9 && y < h - Math.max(m * 1.7, foot * h) })) return
    const far = dist || 0, low = foot * 0.42, a = this.rig.goal.yaw, x0 = Math.min(...points.map(p => p.x)), x1 = Math.max(...points.map(p => p.x)), y0 = Math.min(...points.map(p => p.y)), y1 = Math.max(...points.map(p => p.y)); const d = far || Math.min(this.rig.far * 0.72, Math.max(this.rig.goal.dist, 17, Math.hypot(x1 - x0, y1 - y0) * 1.9 + 12)); this.rig.cinema((x0 + x1) / 2 - this.board.w / 2 + Math.sin(a) * d * low, (y0 + y1) / 2 - this.board.h / 2 + Math.cos(a) * (0.6 + d * low), d, { yaw })
  }

  // ---------------------------------------------------------------- acting out events
  hurry() { this.skipping = true }
  async pause(s) { let left = s / this.pace; while (left > 0 && !this.skipping) { await wait(Math.min(left, 0.06)); left -= 0.06 } }
  marchAll(e) {
    let end = 0; const speed = (MOVE_SPEED[e.kind] || 9) * this.pace, ids = Object.keys(e.paths); if (!ids.length) return 0
    ids.forEach((id, i) => { end = Math.max(end, this.armies.march(id, e.paths[id], { speed: speed * (0.95 + (i % 4) * 0.03), delay: (i % 5) * 0.05 / this.pace, face: e.faces?.[id] })) }); for (const [id, f] of Object.entries(e.faces || {})) if (!e.paths[id]) { const fig = this.armies.figures.get(id); if (fig) fig.faceTo = f } this.sound('march', { ...this.where(ids), power: Math.min(1, ids.length / 10), span: end }); return end
  }
  where(ids) { const f = ids.map(id => this.armies.figures.get(id)).filter(Boolean); return { x: f.reduce((s, a) => s + a.x, 0) / (f.length || 1), y: f.reduce((s, a) => s + a.y, 0) / (f.length || 1) } }
  spots(ids) { return ids.map(id => this.armies.figures.get(id)).filter(Boolean).map(f => ({ x: f.x, y: f.y })) }
  unitIds(id) { return this.armies.order.filter(f => f.unit === id && f.shown && !f.dead).map(f => f.id) }
  /** Act out one event. Resolves when the next one may begin. */
  async perform(e) {
    if (this.skipping || !this.armies) return
    const A = this.armies, X = this.effects, p = this.pace
    if (e.t === 'move') { const ends = Object.values(e.paths).map(q => q[q.length - 1]); this.attend([...this.spots(Object.keys(e.paths)), ...ends.map(([x, y]) => ({ x, y }))]); const t = this.marchAll(e); await this.pause(Math.max(0, (t - 0.12) * p)); return }
    if (e.t === 'fire') {
      const foes = this.unitIds(e.to), ids = e.shooters.filter(id => A.figures.get(id)?.shown); if (!foes.length && !e.marks.length) return
      this.attend([...this.spots(ids), ...this.spots(foes)]); const mid = foes.length ? this.where(foes) : { x: e.marks[0].x, y: e.marks[0].y }
      ids.forEach((id, i) => { const f = foes.length ? A.figures.get(foes[i % foes.length]) : mid, spray = e.flames?.find(q => q.id === id), s = A.figures.get(id); if (spray) A.aimAt(id, s.x + Math.cos(spray.angle) * 5, s.y + Math.sin(spray.angle) * 5, 1.3); else A.aimAt(id, f.x, f.y, 1.2) }); await this.pause(0.24)
      const shooters = ids.map((id, i) => { const f = A.figures.get(id), left = f.muzzles?.left && i === 0 && /plasma/.test(e.look) && f.muzzles.right; return { id, from: A.point(id, left ? 'left' : 'muzzle') } }).filter(s => s.from), aim = i => { const id = foes[i % Math.max(1, foes.length)], v = id ? A.point(id, 'chest') : X.ground(mid, 0.5); v.x += (Math.random() - 0.5) * 0.7; v.y += (Math.random() - 0.5) * 0.6; v.z += (Math.random() - 0.5) * 0.7; return v }
      const kick = ['heavybolt', 'autocannon', 'las', 'plasmaheavy', 'accelerator', 'missile'].includes(e.look) ? 1.2 : 0.8, t = X.volley(e.look, shooters, aim, { shots: e.shots, marks: e.marks, onKick: s => A.recoil(s.id, kick), pace: p }); await this.pause(Math.min(2.4, t * p) * 0.8); return
    }
    if (e.t === 'melee' || e.t === 'strike') {
      const mine = (e.models || [e.from]).filter(id => A.figures.get(id)?.shown), foes = e.t === 'strike' ? [e.to] : this.unitIds(e.to); if (!foes.length || !mine.length) return; this.attend(this.spots([...mine, ...foes]), { dist: 15 })
      mine.forEach((id, i) => X.later(i * 0.055 / p + (i % 3) * 0.03, () => { const f = A.figures.get(id); if (!f) return; let best = null, near = 99; for (const o of foes) { const g = A.figures.get(o); if (!g?.shown) continue; const d = Math.hypot(g.x - f.x, g.y - f.y); if (d < near) { near = d; best = g } } if (!best) return; A.strike(id, best.x, best.y); if (near < 4.5 && i < Math.max(2, e.hits)) X.later(0.22 / p, () => { const at = A.point(best.id, 'chest'); if (at) { at.x += (f.x - best.x) * 0.35; at.z += (f.y - best.y) * 0.35; X.clash(at, e.look) } }) })); await this.pause(0.55 + Math.min(0.5, mine.length * 0.055)); return
    }
    if (e.t === 'wounded') { A.hurt(e.model, 1); const at = A.point(e.model); if (at) X.spark(at, 5, [1, 0.6, 0.3], 2); return }
    if (e.t === 'healed') { const at = A.point(e.model); if (at) for (let i = 0; i < 5; i += 1) X.puff('light', at, [(Math.random() - 0.5) * 0.5, 0.9, (Math.random() - 0.5) * 0.5], { size: 0.12, life: 0.9, color: [0.6, 1, 0.65] }); return }
    if (e.t === 'casualties') {
      const from = this.lastFrom && this.where(this.unitIds(this.lastFrom)); e.models.forEach((id, i) => X.later(i * 0.07 / p, () => { const f = A.figures.get(id); if (!f) return; const big = f.heavy > 1; A.fall(id, { from: Number.isFinite(from?.x) ? from : null, wreck: big }); const at = A.point(id); if (big) { X.explode(at, 2.4); X.later(0.3, () => X.explode(A.point(id, 'head') || at, 1.8)) } else { X.dust(at, 0.4, 2); this.sound('fall', { x: f.x, y: f.y, power: 0.5 }) } })); await this.pause(0.5 + Math.min(0.6, e.models.length * 0.06)); return
    }
    if (e.t === 'explosion' || e.t === 'strikeLands') { const at = X.ground(e, 0.3); this.attend([{ x: e.x, y: e.y }]); if (e.t === 'strikeLands') { this.sound('incoming', { x: e.x, y: e.y, power: 0.8 }); X.rocket(at.clone().add(new Vector3(-7, 34, -9)), at, 60 * p, () => X.explode(at, e.size + 1)); await this.pause(1.05) } else { X.explode(at, e.size); await this.pause(0.5) } return }
    if (e.t === 'arrive') {
      const ids = this.state.units[e.unit].models, { w, h } = this.board; this.attend(ids.map(id => this.state.models[id])); let t = 0
      ids.forEach((id, i) => { const m = this.state.models[id], f = A.figures.get(id); if (!f) return; Object.assign(f, { x: m.x, y: m.y, f: m.f, unit: m.unit, shown: true, dead: 0 }); if (e.via === 'edge') { const d = [[m.x, [-2 - i % 3, m.y]], [w - m.x, [w + 2 + i % 3, m.y]], [m.y, [m.x, -2 - i % 3]], [h - m.y, [m.x, h + 2 + i % 3]]].sort((a, b) => a[0] - b[0])[0][1]; f.x = d[0]; f.y = d[1]; t = Math.max(t, A.march(id, [d, [m.x, m.y]], { speed: 10 * p, delay: i * 0.05, face: m.f })) } else { f.dropping = 24 + i * 1.6; t = Math.max(t, 1.2); X.later(1 / p, () => X.dust(X.ground(m, 0.1), 0.8, 3)) } }); this.sound('arrive', { ...this.where(ids), power: 1 }); await this.pause(t * p); return
    }
    if (e.t === 'gone') { const ids = this.unitIds(e.unit); if (e.how !== 'destroyed') for (const id of ids) A.show(id, false); return }
    if (e.t === 'target') { this.lastFrom = e.unit; return }
    if (e.t === 'charge') { this.lastFrom = e.unit; this.attend(this.spots([...this.unitIds(e.unit), ...this.unitIds(e.target)])); this.sound('charge', { ...this.where(this.unitIds(e.unit)), power: 0.9 }); return }
    if (e.t === 'misfire') { for (const id of e.models) { const at = A.point(id, 'muzzle'); if (at) { X.puff('light', at, [0, 0, 0], { size: 1.2, grow: 1.5, life: 0.2, color: [0.5, 0.78, 1] }); X.spark(at, 10, [0.6, 0.85, 1], 3); A.hurt(id, 1) } } await this.pause(0.3); return }
    if (e.t === 'challenge' && e.models && e.stage === 'accepted') { const ids = Object.values(e.models), [a, b] = ids.map(id => A.figures.get(id)); if (a && b) { a.faceTo = Math.atan2(b.y - a.y, b.x - a.x); b.faceTo = Math.atan2(a.y - b.y, a.x - b.x); const near = v => { const d = (v - this.rig.goal.yaw) % (Math.PI * 2); return Math.abs(d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d) }, side = -a.faceTo; this.attend(this.spots(ids), { dist: 8.5, force: true, yaw: near(side) < near(side + Math.PI) ? side : side + Math.PI }) } await this.pause(0.6) }
  }
  /** After a batch: settle on exactly what the rules say. */
  settle(state) { this.state = state; this.skipping = false; this.armies.sync(state); this.nudge = true }
}
export { INK, rgb }
