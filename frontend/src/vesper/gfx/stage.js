import * as THREE from 'three'
import { Battle } from './battle.js'
import { Galaxy } from './galaxy.js'
import { makePost } from './post.js'

/** Owns the canvas: one renderer shared by the galaxy and the battles, with fades between them. */
export class Stage {
  constructor(canvas, { onFrame = () => {}, sound = () => {} } = {}) {
    const touch = matchMedia('(pointer: coarse)').matches
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.quality = touch || innerWidth < 800 ? 0.6 : 1
    this.onFrame = onFrame
    this.sound = sound
    this.fade = 0; this.fadeTo = 1
    this.size = { width: 1, height: 1, pad: { left: 0, right: 0, top: 0, bottom: 0 }, shift: [0, 0] }
    this.ratio = Math.min(devicePixelRatio || 1, touch ? 1.6 : 1.5)
    this.pace = []; this.maxRatio = this.ratio; this.fast = 0
    this.empty = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() }
    this.post = makePost(this.renderer, this.empty.scene, this.empty.camera, { samples: 2 })
    this.last = performance.now()
    this.loop = now => { this.frame = requestAnimationFrame(this.loop); this.draw(now) }
    this.frame = requestAnimationFrame(this.loop)
  }

  /** Built when first needed, then kept. */
  async getGalaxy() {
    if (!this.galaxy) { this.galaxy = new Galaxy(this.renderer, { quality: this.quality }); this.galaxy.resize(this.size.width, this.size.height, this.size.pad) }
    await this.galaxy.ready
    return this.galaxy
  }
  getBattle() {
    if (!this.battle) {
      this.battle = new Battle(this.renderer, { quality: this.quality })
      this.battle.sound = name => this.battleSound(name)
      this.battle.calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      this.battle.resize(this.size.width, this.size.height, this.size.shift)
    }
    return this.battle
  }
  /** Dozens of guns fire at once; a few of them are enough to hear. */
  battleSound(name) {
    if (this.battle.rate > 1 || this.mode !== 'battle' || this.quiet) return
    const now = performance.now(), gap = { gun: 90, hit: 120, lance: 250, boom: 160 }[name] || 0
    this.heard ||= {}
    if (now - (this.heard[name] || 0) < gap) return
    this.heard[name] = now
    this.sound(name)
  }

  /** Paints and compiles a battle while the map is still showing, then cuts to it. */
  async enter(order, before = () => {}) {
    const battle = this.getBattle()
    await battle.prepare(order.world)
    await this.cut('battle', async () => { before(); battle.open(order); await battle.warm(this.post.composer.readBuffer) })
    return battle
  }

  /** Fades out, runs prepare, then fades in on 'galaxy' or 'battle'. */
  async cut(mode, prepare = () => {}, seconds = 0.28) {
    this.fadeTo = 0; this.fadeRate = 1 / seconds
    if (this.fade > 0.02) await new Promise(done => { this.faded = done })
    await prepare()
    this.mode = mode
    const view = mode === 'battle' ? this.getBattle() : this.galaxy
    this.post.setView(view.scene, view.camera)
    this.pace = []; this.steady = 0
    this.fadeTo = 1; this.fadeRate = 1 / (seconds * 1.7)
  }

  resize(width, height, pad, shift = [0, 0]) {
    // Changing a panel's bounds should not reallocate the WebGL canvas.
    if (this.size.width !== width || this.size.height !== height || this.size.ratio !== this.ratio) {
      this.post.resize(width, height, this.ratio)
      this.renderer.setSize(Math.round(width * this.ratio), Math.round(height * this.ratio), false)
    }
    this.size = { width, height, pad, shift, ratio: this.ratio }
    this.galaxy?.resize(width, height, pad)
    this.battle?.resize(width, height, shift)
  }

  draw(now) {
    const ms = now - this.last, dt = Math.min(0.1, ms / 1000)
    this.last = now
    if (this.fade !== this.fadeTo) {
      const step = dt * (this.fadeRate || 2)
      this.fade = this.fadeTo > this.fade ? Math.min(this.fadeTo, this.fade + step) : Math.max(this.fadeTo, this.fade - step)
      if (this.fade <= 0.001 && this.faded) { const done = this.faded; this.faded = null; done() }
    }
    if (!this.mode) return
    this.battle?.paint(ms)
    if (this.mode === 'battle') this.battle.update(dt)
    else this.galaxy.update(dt)
    const u = this.post.uniforms
    u.uFade.value = this.fade * this.fade * (3 - 2 * this.fade)
    u.uFlash.value = this.mode === 'battle' && !this.battle.calm ? this.battle.flash : 0
    this.post.render(now / 1000)
    this.onFrame(this.mode)
    this.keepPace(ms)
  }

  /** Drop bloom first. Restore resolution cautiously after sustained headroom. */
  keepPace(ms) {
    this.steady = (this.steady || 0) + 1
    if (this.steady < 40 || ms > 400 || this.galaxy?.painting?.length) return
    this.pace.push(ms)
    if (this.pace.length < 50) return
    const middle = this.pace.sort((a, b) => a - b)[25]
    this.pace = []
    // Two slow stretches in a row, so one hiccup does not cost sharpness for the rest of the war.
    this.slow = middle > 30 ? (this.slow || 0) + 1 : 0
    this.fast = middle < 19 ? this.fast + 1 : 0
    if (this.slow >= 2) {
      this.slow = 0
      if (this.post.glow.enabled) { this.post.glow.enabled = false; return }
      this.ratio = Math.max(0.7, this.ratio * 0.85)
    } else if (this.fast >= 6) {
      this.fast = 0
      if (this.ratio >= this.maxRatio) { this.post.glow.enabled = true; return }
      this.ratio = Math.min(this.maxRatio, this.ratio / 0.85)
    } else return
    if (this.ratio !== this.size.ratio) this.resize(this.size.width, this.size.height, this.size.pad, this.size.shift)
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.galaxy?.dispose(); this.battle?.dispose(); this.post.dispose(); this.renderer.dispose()
  }
}
