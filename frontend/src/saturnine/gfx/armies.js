/**
 * Every model on the table. Figures that look alike share one instanced mesh; each keeps its own place, stride,
 * recoil and swing. This only ever displays what the rules decided.
 */
import { AdditiveBlending, DoubleSide, DynamicDrawUsage, Euler, GreaterDepth, InstancedBufferAttribute, InstancedMesh, Matrix4, NormalBlending, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three'
import { LEGIONS } from '../data/legions.js'
import { PROFILES } from '../data/units.js'
import { buildMini, miniKey } from './minis.js'
import { miniMaterial } from './paint.js'
import { hash } from './kit.js'

const shelf = new Map() // sculpts are kept between battles
const clamp01 = v => Math.max(0, Math.min(1, v)), ease = t => t * t * (3 - 2 * t)
const turnBy = (from, to, k) => { const d = ((to - from + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return from + d * k }
export const paintFor = (model, legion) => (model.profile === 'apothecary' ? { ...legion.paint, armour: '#cbc6b8', armour2: '#b9b3a4', hazard: 0 } : legion.paint)
export function sculpt(model, legion, pose, detail) {
  const key = `${miniKey(model, legion, pose)}|${detail}`
  if (!shelf.has(key)) shelf.set(key, buildMini(model, legion, pose, detail))
  return shelf.get(key)
}
const poseOf = (model, index) => (['praetor', 'centurion', 'apothecary', 'saturnineDreadnought', 'contemptor', 'araknae'].includes(model.profile) ? 0 : index % 3)

const RING = {
  vertexShader: `attribute vec4 iMark; attribute vec3 iTint; varying vec2 vP; varying vec4 vMark; varying vec3 vTint; void main(){ vP=position.xy*2.; vMark=iMark; vTint=iTint; vec4 w=instanceMatrix*vec4(position.x,0.,-position.y,1.); gl_Position=projectionMatrix*modelViewMatrix*w; gl_Position.z-=.0009*gl_Position.w; }`,
  fragmentShader: `varying vec2 vP; varying vec4 vMark; varying vec3 vTint; uniform float uTime;
  float band(float r,float a,float b){ float e=fwidth(r)*1.2; return smoothstep(a-e,a+e,r)*(1.-smoothstep(b-e,b+e,r)); }
  void main(){ if(vMark.x<.5) discard; float r=length(vP), s=vMark.x, inner=vMark.z, a=atan(vP.y,vP.x); float v=0.;
    if(s<1.5) v=band(r,inner+.03,inner+.09); // quiet: a thin ring
    else if(s<2.5) v=band(r,inner+.03,inner+.13)+band(r,inner+.19,inner+.23)*.8; // chosen: double ring
    else if(s<3.5){ float k=fract(a/6.2832*6.+uTime*.12); v=band(r,inner+.02,inner+.18)*step(k,.62); } // enemy: broken ring
    else if(s<4.5){ float k=abs(fract(a/6.2832*4.+.5)-.5); v=band(r,inner+.02,inner+.12)+band(r,inner-.02,.99)*(1.-smoothstep(.03,.05,k)); } // target: ring with ticks
    else { float k=fract(a/6.2832*14.); v=band(r,inner+.02,inner+.1)*step(k,.4); } // done: dotted
    v*=vMark.y; if(v<.01) discard; gl_FragColor=vec4(vTint*.95,v*.9); }`,
}
const GHOST = {
  vertexShader: `attribute vec4 aData; attribute vec3 iTint; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vTint; void main(){ vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.); vN=normalize(normalMatrix*mat3(instanceMatrix)*normal); vV=-normalize(p.xyz); vP=position; vTint=iTint; gl_Position=projectionMatrix*p; }`,
  fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vTint; uniform float uTime; void main(){ float f=pow(1.-abs(dot(normalize(vN),vV)),1.6); float s=.7+.3*sin(vP.y*30.-uTime*4.); gl_FragColor=vec4(vTint*(.35+f*1.5)*s,.2+f*.6); }`,
}
const XRAY = {
  vertexShader: `attribute vec4 iState; attribute vec3 iTint; varying vec3 vN; varying vec3 vV; varying vec3 vTint; void main(){ vTint=iTint; if(iState.w<.5||iState.w>1.){ gl_Position=vec4(2.,2.,2.,1.); return; } vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.); vN=normalize(normalMatrix*mat3(instanceMatrix)*normal); vV=-normalize(p.xyz); gl_Position=projectionMatrix*p; }`,
  fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vTint; void main(){ float f=pow(1.-abs(dot(normalize(vN),vV)),1.4); gl_FragColor=vec4(vTint*(.12+f*.5),1.); }`,
}

export class Armies {
  constructor(group, shared) { this.group = group; this.shared = shared; this.figures = new Map(); this.buckets = new Map(); this.low = false; this.calm = false; this.busy = 0 }
  async load(state, heightAt, { detail = 1, progress } = {}) {
    this.clear(); this.heightAt = heightAt; const run = this.run = (this.run || 0) + 1
    const wanted = new Map()
    for (const unit of Object.values(state.units)) for (const [i, id] of unit.models.entries()) {
      const m = state.models[id], home = state.units[m.home] || unit, legion = LEGIONS[home.legion || state.sides[m.side].legion], pose = poseOf(m, i + (unit.side ? 1 : 0)), key = miniKey(m, legion, pose) + (m.profile === 'apothecary' ? 'w' : '')
      if (this.figures.has(id)) continue
      if (!wanted.has(key)) wanted.set(key, { m, legion, pose, ids: [] })
      const f = { id, unit: m.unit, side: m.side, r: PROFILES[m.profile].base, tall: PROFILES[m.profile].height, x: m.x, y: m.y, f: m.f, h: 0, seed: hash(id.length * 3.1 + i * 7.7 + (unit.side ? 40 : 0) + parseInt(unit.id.slice(1), 10) * 13), phase: 0, walk: 0, aim: 0, aimFor: 0, kick: 0, swing: 0, swingT: -1, flash: 0, high: 0, wantHigh: 0, dead: 0, shown: Boolean(m.alive && this.onTable(state, m)), mark: 0, markA: 0, tint: [1, 1, 1], ghost: null, w: m.w }
      this.figures.set(id, f); wanted.get(key).ids.push(id)
    }
    let n = 0
    for (const [key, { m, legion, pose, ids }] of wanted) {
      const info = sculpt(m, legion, pose, detail ? 1 : 0); progress?.(n / wanted.size); await new Promise(r => setTimeout(r)); if (this.run !== run) return; const small = sculpt(m, legion, pose, 0); n += 1
      const { material, depth } = miniMaterial(paintFor(m, legion), info, this.shared), count = ids.length
      const anim = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage), stat = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage), tint = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
      const dress = g => { const c = g.clone(); for (const k of ['position', 'normal', 'aData']) c.setAttribute(k, g.attributes[k]); c.setAttribute('iAnim', anim); c.setAttribute('iState', stat); c.setAttribute('iTint', tint); return c }
      const near = dress(info.geometry), far = dress(small.geometry), mesh = new InstancedMesh(near, material, count); mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      const xray = new InstancedMesh(far, new ShaderMaterial({ ...XRAY, blending: AdditiveBlending, depthWrite: false, depthFunc: GreaterDepth }), count); xray.instanceMatrix = mesh.instanceMatrix; xray.frustumCulled = false; xray.visible = false; xray.renderOrder = 1; mesh.renderOrder = 2 // over scenery, then painted over wherever the figure itself shows
      const ghostTint = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage), ghostGeo = small.geometry.clone(); for (const k of ['position', 'normal', 'aData']) ghostGeo.setAttribute(k, small.geometry.attributes[k]); ghostGeo.setAttribute('iTint', ghostTint)
      const ghost = new InstancedMesh(ghostGeo, new ShaderMaterial({ ...GHOST, uniforms: { uTime: this.shared.time }, transparent: true, depthWrite: false }), count); ghost.frustumCulled = false; ghost.visible = false; ghost.renderOrder = 4; ghost.instanceMatrix.setUsage(DynamicDrawUsage)
      this.group.add(mesh, xray, ghost); const bucket = { key, info, mesh, xray, ghost, ghostTint, anim, stat, tint, near, far, ids }; this.buckets.set(key, bucket)
      ids.forEach((id, i) => Object.assign(this.figures.get(id), { bucket, i, muzzle: info.muzzle, muzzles: info.muzzles, heavy: info.heavy, still: info.still }))
    }
    const total = this.figures.size, plane = new PlaneGeometry(1, 1); this.rings = new InstancedMesh(plane, new ShaderMaterial({ ...RING, uniforms: { uTime: this.shared.time }, transparent: true, depthWrite: false, side: DoubleSide, blending: NormalBlending }), total); this.rings.frustumCulled = false; this.rings.renderOrder = 3
    this.ringMark = new InstancedBufferAttribute(new Float32Array(total * 4), 4); this.ringTint = new InstancedBufferAttribute(new Float32Array(total * 3), 3); plane.setAttribute('iMark', this.ringMark); plane.setAttribute('iTint', this.ringTint); this.group.add(this.rings); this.order = [...this.figures.values()]
    this.sync(state); this.update(0.001, 0.5)
  }
  onTable(state, m) { const u = state.units[m.unit]; return Boolean(u && u.placed && !u.reserve && !u.gone) }
  /** Snap everything to the rules state: after loading, skipping or undoing. */
  sync(state) { for (const f of this.figures.values()) { const m = state.models[f.id], on = m.alive && this.onTable(state, m); Object.assign(f, { unit: m.unit, x: m.x, y: m.y, f: m.f, path: null, walk: 0, swingT: -1, swing: 0, kick: 0, aim: 0, aimFor: 0, dead: 0, shown: on, w: m.w, faceTo: null }) } this.dirty = true }
  show(id, on = true) { const f = this.figures.get(id); if (f) { f.shown = on; f.dead = 0 } this.dirty = true }
  /** Walk a model along a table path. Returns seconds. */
  march(id, path, { speed = 8, delay = 0, face, drop = 0 } = {}) {
    const f = this.figures.get(id); if (!f) return 0
    if (!path || path.length < 2) { if (face !== undefined) f.faceTo = face; return 0 }
    const cum = [0]; for (let i = 1; i < path.length; i += 1) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
    f.path = { pts: path, cum, len: cum[cum.length - 1], at: 0, speed, delay, face }; f.dropping = drop; f.shown = true; this.dirty = true
    return delay + f.path.len / speed
  }
  aimAt(id, x, y, hold = 0.8) { const f = this.figures.get(id); if (f) { f.faceTo = Math.atan2(y - f.y, x - f.x); f.aimFor = hold } }
  recoil(id, power = 1) { const f = this.figures.get(id); if (f) f.kick = Math.max(f.kick, power) }
  strike(id, x, y) { const f = this.figures.get(id); if (f) { f.faceTo = Math.atan2(y - f.y, x - f.x); f.swingT = 0 } }
  hurt(id, power = 1) { const f = this.figures.get(id); if (f) f.flash = Math.max(f.flash, power) }
  fall(id, { from, wreck = false } = {}) { const f = this.figures.get(id); if (f && f.shown && !f.dead) { f.dead = 0.001; f.wreck = wreck; f.fallDir = from ? Math.atan2(f.y - from.y, f.x - from.x) : f.f + Math.PI + (f.seed - 0.5) * 2; f.path = null } }
  /** World position of a figure's gun muzzle, or of its chest. */
  point(id, what = 'chest', out = new Vector3()) {
    const f = this.figures.get(id); if (!f) return null
    const p = what === 'muzzle' ? f.muzzle : what === 'left' ? f.muzzles?.left || f.muzzle : [0, f.tall * (what === 'head' ? 0.95 : 0.62), 0], a = Math.PI / 2 - f.f, c = Math.cos(a), s = Math.sin(a)
    return out.set(f.x + p[0] * c + p[2] * s, f.h + p[1], f.y - p[0] * s + p[2] * c)
  }
  setMarks(fn) { for (const f of this.order) { const m = fn(f) || {}; f.mark = m.style || 0; f.markA = m.alpha ?? 1; if (m.tint) f.markTint = m.tint; f.wantHigh = m.high || 0; f.tint = m.tint || f.tint } this.dirty = true }
  setGhosts(spots, tint) {
    const seen = new Set(), m = new Matrix4()
    for (const s of spots || []) { const f = this.figures.get(s.id); if (!f) continue; const b = f.bucket; if (!seen.has(b)) { seen.add(b); b.ghosts = 0 } const i = b.ghosts; b.ghosts += 1; m.makeRotationY(Math.PI / 2 - (s.f ?? f.f)).setPosition(s.x, this.heightAt(s.x, s.y) + 0.02, s.y); b.ghost.setMatrixAt(i, m); b.ghostTint.setXYZ(i, ...(s.tint || tint)) }
    for (const b of this.buckets.values()) { b.ghost.visible = seen.has(b); if (seen.has(b)) { b.ghost.count = b.ghosts; b.ghost.instanceMatrix.needsUpdate = true; b.ghostTint.needsUpdate = true } }
  }
  /** The nearest model under a ray (in table space). */
  hit(ray, pad = 0) {
    let best = null, near = Infinity; const o = ray.origin, d = ray.direction
    for (const f of this.order) {
      if (!f.shown || f.dead) continue
      const r = f.r + pad, dx = o.x - f.x, dz = o.z - f.y, a = d.x * d.x + d.z * d.z, b = dx * d.x + dz * d.z, c = dx * dx + dz * dz - r * r, q = b * b - a * c
      if (q < 0 || a < 1e-9) continue
      const s = Math.sqrt(q), t0 = (-b - s) / a, t1 = (-b + s) / a, y0 = o.y + d.y * t0, y1 = o.y + d.y * t1, lo = f.h - 0.1, hi = f.h + f.tall * 1.05
      if (Math.max(y0, y1) < lo || Math.min(y0, y1) > hi) continue
      const t = Math.max(0, y0 > hi ? (hi - o.y) / d.y : t0); if (t < near) { near = t; best = f }
    }
    return best && { figure: best, t: near }
  }
  moving() { return this.busy > 0 }
  update(dt, level) {
    const far = level > 0.52; if (far !== this.low) { this.low = far; for (const b of this.buckets.values()) b.mesh.geometry = far ? b.far : b.near }
    const m = new Matrix4(), q = new Quaternion(), q2 = new Quaternion(), e = new Euler(), at = new Vector3(), one = new Vector3(), axis = new Vector3(); let busy = 0, xray = false
    this.order?.forEach((f, n) => {
      if (f.path) {
        const p = f.path; busy += 1
        if (p.delay > 0) p.delay -= dt
        else {
          p.at = Math.min(p.len, p.at + p.speed * dt); let i = 1; while (i < p.cum.length - 1 && p.cum[i] < p.at) i += 1
          const a = p.pts[i - 1], b = p.pts[i], span = p.cum[i] - p.cum[i - 1] || 1, t = (p.at - p.cum[i - 1]) / span; f.x = a[0] + (b[0] - a[0]) * t; f.y = a[1] + (b[1] - a[1]) * t
          f.f = turnBy(f.f, Math.atan2(b[1] - a[1], b[0] - a[0]), 1 - Math.exp(-dt * 11)); f.phase += p.speed * dt * (f.heavy > 1 ? 1.5 : f.heavy ? 2.4 : 3.4); f.walk = Math.min(1, f.walk + dt * 7)
          if (f.heavy && Math.floor(f.phase / Math.PI) !== f.stepN) { f.stepN = Math.floor(f.phase / Math.PI); this.onStep?.(f) }
          if (p.at >= p.len) { if (p.face !== undefined) f.faceTo = p.face; f.path = null }
        }
      } else if (f.walk > 0) { f.walk = Math.max(0, f.walk - dt * 5); f.phase += dt * 5; busy += 1 }
      if (f.faceTo !== undefined && f.faceTo !== null && !f.path) { f.f = turnBy(f.f, f.faceTo, 1 - Math.exp(-dt * 9)); if (Math.abs(turnBy(0, f.faceTo - f.f, 1)) < 0.01) { f.f = f.faceTo; f.faceTo = null } busy += 1 }
      f.aimFor = Math.max(0, f.aimFor - dt); f.aim += ((f.aimFor > 0 ? 1 : 0) - f.aim) * (1 - Math.exp(-dt * 10)); f.kick *= Math.exp(-dt * 11); if (f.kick < 0.004) f.kick = 0
      if (f.swingT >= 0) { f.swingT += dt * 2.3; busy += 1; const t = f.swingT; f.swing = t < 0.4 ? -ease(t / 0.4) : t < 0.6 ? -1 + ease((t - 0.4) / 0.2) * 2 : 1 - ease((t - 0.6) / 0.4); if (t >= 1) { f.swingT = -1; f.swing = 0 } }
      f.flash = Math.max(0, f.flash - dt * 3); f.high += (f.wantHigh - f.high) * (1 - Math.exp(-dt * 12)); if (f.wantHigh > 0.5) xray = true
      let lean = 0, gone = 0
      if (f.dead) { f.dead += dt * (f.wreck ? 0.8 : 1.15); busy += 1; const t = clamp01(f.dead / 0.55); lean = f.wreck ? 0.34 * ease(t) : 1.45 * t * t + (f.dead > 0.55 && f.dead < 0.8 ? Math.sin((f.dead - 0.55) * 12.5) * -0.07 : 0); gone = clamp01((f.dead - 0.95) / 0.85); if (gone >= 1) { f.shown = false; f.dead = 0 } }
      f.h = this.heightAt(f.x, f.y); let y = f.h + 0.02; if (f.dropping > 0) { f.dropping = Math.max(0, f.dropping - dt * 26); y += f.dropping; busy += 1 }
      e.set(0, Math.PI / 2 - f.f, 0); q.setFromEuler(e)
      if (lean) { axis.set(Math.sin(f.fallDir), 0, -Math.cos(f.fallDir)); q2.setFromAxisAngle(axis, -lean); q.premultiply(q2); y += f.wreck ? -gone * 0.4 : Math.sin(Math.min(lean, 1.5)) * f.r * 0.55 }
      at.set(f.x, y, f.y); one.setScalar(f.shown ? 1 : 0); m.compose(at, q, one); const b = f.bucket; b.mesh.instanceMatrix.array.set(m.elements, f.i * 16)
      b.anim.array.set([f.phase, f.walk, f.aim, f.kick], f.i * 4); b.stat.array.set([f.swing, f.seed, f.flash, gone > 0 ? 1.0001 + gone : f.high * 0.999], f.i * 4); b.tint.array.set(f.tint, f.i * 3)
      const inner = 0.5 / 0.78; one.setScalar(f.shown && !f.dead && f.mark ? f.r * 2 / inner * 1.0 : 0); q2.identity(); at.y = f.h + 0.07; m.compose(at, q2, one); this.rings.instanceMatrix.array.set(m.elements, n * 16); this.ringMark.array.set([f.mark, f.markA, inner, 0], n * 4); this.ringTint.array.set(f.markTint || f.tint, n * 3)
    })
    for (const b of this.buckets.values()) { b.mesh.instanceMatrix.needsUpdate = true; b.anim.needsUpdate = b.stat.needsUpdate = b.tint.needsUpdate = true; b.xray.visible = xray && !this.calm }
    if (this.rings) { this.rings.instanceMatrix.needsUpdate = true; this.ringMark.needsUpdate = this.ringTint.needsUpdate = true }
    const was = this.busy; this.busy = busy; const changed = busy > 0 || was > 0 || this.dirty; this.dirty = false; return changed
  }
  clear() { this.run = (this.run || 0) + 1; for (const b of this.buckets.values()) { for (const x of [b.mesh, b.xray, b.ghost]) { x.removeFromParent(); x.material.dispose(); x.dispose() } } this.rings?.removeFromParent(); this.rings?.geometry.dispose(); this.rings?.material.dispose(); this.buckets.clear(); this.figures.clear(); this.order = [] }
}
