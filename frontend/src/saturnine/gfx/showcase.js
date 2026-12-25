/** The display plinth: a squad under a lamp, turned by hand. Used by the armoury and datasheets. */
import { ACESFilmicToneMapping, CylinderGeometry, DirectionalLight, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, SpotLight, TorusGeometry, Vector2, Vector3, WebGLRenderer } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { LEGIONS } from '../data/legions.js'
import { modelsFor, PROFILES } from '../data/units.js'
import { paintFor, sculpt } from './armies.js'
import { miniMaterial } from './paint.js'

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export class Showcase {
  constructor(canvas, { calm = false } = {}) {
    this.canvas = canvas; this.calm = calm; const r = this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1.12
    const s = this.scene = new Scene(), pm = new PMREMGenerator(r); this.env = pm.fromScene(new RoomEnvironment(), 0.04); s.environment = this.env.texture; s.environmentIntensity = 0.32; pm.dispose()
    const key = new SpotLight('#ffe3ba', 260, 40, 0.62, 0.7, 1.7); key.position.set(-4.4, 9.4, 6.4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; const rim = new DirectionalLight('#86a9e8', 2); rim.position.set(5, 5, -7); const fill = new DirectionalLight('#ff9b52', 0.8); fill.position.set(6, 1.6, 4); s.add(key, key.target, rim, fill); this.key = key
    this.table = new Group(); s.add(this.table); this.men = new Group(); this.table.add(this.men); const wood = new MeshStandardMaterial({ color: '#211b16', roughness: 0.55, metalness: 0.1 }), brass = new MeshStandardMaterial({ color: '#8c6a34', roughness: 0.34, metalness: 0.9 })
    this.disc = new Mesh(new CylinderGeometry(1, 1.05, 0.3, 64), wood); this.disc.receiveShadow = true; this.band = new Mesh(new TorusGeometry(1, 0.012, 8, 96), brass); this.band.rotation.x = Math.PI / 2; this.table.add(this.disc, this.band)
    this.camera = new PerspectiveCamera(26, 1, 0.1, 80); this.yaw = -0.45; this.spin = 0; this.zoom = 1; this.lift = 0.24; this.shared = { time: { value: 0 }, mood: { value: new Vector2(calm ? 0 : 1, 0) }, tilt: { value: 0 }, focus: { value: new Vector3() } }; this.size = 2
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); (this.off ||= []).push(() => t.removeEventListener(e, f, o)) }
    on(canvas, 'pointerdown', e => { this.held = [e.clientX, e.clientY]; canvas.setPointerCapture?.(e.pointerId); this.touched = true }); on(window, 'pointermove', e => { if (!this.held) return; this.yaw += (e.clientX - this.held[0]) * 0.009; this.lift = clamp(this.lift + (e.clientY - this.held[1]) * 0.004, 0.03, 1.1); this.held = [e.clientX, e.clientY] }); on(window, 'pointerup', () => { this.held = null }); on(canvas, 'wheel', e => { e.preventDefault(); this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.0012), 0.8, 4.2) }, { passive: false }); on(canvas, 'dblclick', () => { this.zoom = this.zoom > 1.5 ? 1 : 2.6 })
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(canvas.parentElement); this.resize(); this.running = true; this.then = performance.now(); this.loop = this.loop.bind(this); requestAnimationFrame(this.loop)
  }
  resize() { const b = this.canvas.parentElement.getBoundingClientRect(); if (!b.width || !b.height) return; this.renderer.setPixelRatio(Math.min(1.5, devicePixelRatio)); this.renderer.setSize(b.width, b.height, false); this.camera.aspect = b.width / b.height; this.camera.updateProjectionMatrix(); this.fresh = true }
  /** Stand a unit on the plinth. `alive` leaves gaps for the fallen. */
  show(entry, legionId, alive) {
    this.empty(); const legion = LEGIONS[entry.legion || legionId], models = modelsFor(entry).slice(0, alive || undefined), r = Math.max(...models.map(m => PROFILES[m.profile].base)), gap = r * 2 + 0.24, n = models.length, wide = n <= 5 ? n : n <= 10 ? 4 : 5, spots = []
    // The leader stands alone in front, the rest in staggered ranks behind.
    if (n > 5) { spots.push([0, 0]); for (let i = 1, row = 1; i < n; row += 1) { const k = Math.min(wide, n - i); for (let j = 0; j < k; j += 1) spots.push([(j - (k - 1) / 2) * gap + (row % 2 ? 0 : gap * 0.2), -row * gap * 0.94]); i += k } } else for (let i = 0; i < n; i += 1) { const o = i ? Math.ceil(i / 2) * (i % 2 ? -1 : 1) : 0; spots.push([o * gap, -Math.abs(o) * gap * 0.42]) }
    const cz = (Math.min(...spots.map(p => p[1])) + Math.max(...spots.map(p => p[1]))) / 2, byKey = new Map(); models.forEach((m, i) => { const pose = n === 1 ? 0 : i % 3, info = sculpt(m, legion, pose, 1), k = info.geometry.uuid; if (!byKey.has(k)) byKey.set(k, { m, info, at: [] }); byKey.get(k).at.push([spots[i][0], spots[i][1] - cz, i]) })
    for (const { m, info, at } of byKey.values()) {
      const g = info.geometry.clone(); for (const k of ['position', 'normal', 'aData']) g.setAttribute(k, info.geometry.attributes[k]); g.setAttribute('iAnim', new InstancedBufferAttribute(new Float32Array(at.flatMap(() => [0, 0, 0, 0])), 4)); g.setAttribute('iState', new InstancedBufferAttribute(new Float32Array(at.flatMap(p => [0, 0.2 + p[2] * 0.13, 0, 0])), 4))
      const { material, depth } = miniMaterial(paintFor(m, legion), info, this.shared), mesh = new InstancedMesh(g, material, at.length); mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; at.forEach(([x, z, i], k) => mesh.setMatrixAt(k, new Matrix4().makeRotationY(n > 1 ? ((i * 37) % 11 - 5) * 0.035 : 0).setPosition(x, 0, z))); this.men.add(mesh)
    }
    this.size = Math.max(...spots.map(([x, z]) => Math.hypot(x, z - cz))) + r + 0.3; this.tall = PROFILES[models[0].profile].height; this.disc.scale.set(this.size, 1, this.size); this.disc.position.y = -0.152; this.band.scale.setScalar(this.size * 1.012); this.band.position.y = -0.03; this.key.position.set(-this.size * 1.5 - 1.6, this.tall + this.size * 2.4 + 2, this.size * 1.9 + 2); this.key.intensity = 64 * (this.size * 1.6 + 2.6) ** 1.7 / 4; this.zoom = 1; this.fresh = true
  }
  empty() { for (const m of [...this.men.children]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose() } }
  loop(now) {
    if (!this.running) return; requestAnimationFrame(this.loop); if (document.hidden) return; const dt = Math.min(0.05, (now - this.then) / 1000); this.then = now; if (!this.touched && !this.calm) this.yaw += dt * 0.16; this.shared.time.value += dt
    const half = Math.tan(this.camera.fov * Math.PI / 360), fit = Math.max((this.tall * 0.62 + this.size * 0.34) / half, this.size * 1.04 / half / this.camera.aspect) + this.size * 0.4, d = fit / this.zoom, y = this.tall * (0.46 + (this.zoom - 1) * 0.1); this.table.rotation.y = this.yaw; this.camera.position.set(0, y + Math.sin(this.lift) * d, Math.cos(this.lift) * d); this.camera.lookAt(0, Math.min(y, this.tall * 0.82), 0); this.renderer.render(this.scene, this.camera)
  }
  dispose() { this.running = false; this.empty(); this.watch.disconnect(); this.off.forEach(f => f()); this.env.dispose(); this.disc.geometry.dispose(); this.band.geometry.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss() }
}
