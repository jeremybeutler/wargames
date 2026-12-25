/**
 * Battle sound, all synthesized here: nothing to download or license. Obeys the app-wide sound and music switches.
 * Things sound nearer, brighter and wider as the camera closes in, and muffled from above.
 */
import { getAudio, soundOn } from '../sounds.js'
import { musicOn } from '../music.js'

let bus = null
const last = {}, volume = { effects: 0.8, ambience: 0.6, music: 0.5 }, ear = { x: 0, y: 0, reach: 20, yaw: 0, w: 60 }
export function setVolumes(v) { Object.assign(volume, v); if (bus) { bus.fx.gain.value = volume.effects; bus.air.gain.value = volume.ambience * 0.8; bus.tune.gain.value = volume.music * 0.5 } }
/** Where the player is looking from, in table inches. */
export function setEar(x, y, distance, yaw) { ear.x = x; ear.y = y; ear.reach = distance; ear.yaw = yaw; if (bus) bus.hush.frequency.setTargetAtTime(Math.max(700, 9000 - distance * 95), bus.audio.currentTime, 0.2) }
function ready() {
  const audio = getAudio(); if (!audio) return null
  if (bus?.audio === audio) return bus
  const make = (v, to) => { const g = audio.createGain(); g.gain.value = v; g.connect(to); return g }, squeeze = audio.createDynamicsCompressor(); squeeze.threshold.value = -16; squeeze.ratio.value = 5; squeeze.connect(audio.destination)
  const hush = audio.createBiquadFilter(); hush.type = 'lowpass'; hush.frequency.value = 6000; hush.connect(squeeze); const long = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate), d = long.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1
  // A short synthetic echo gives the valley some size.
  const echo = audio.createConvolver(), ir = audio.createBuffer(2, audio.sampleRate * 1.6, audio.sampleRate); for (let c = 0; c < 2; c += 1) { const e = ir.getChannelData(c); for (let i = 0; i < e.length; i += 1) e[i] = (Math.random() * 2 - 1) * (1 - i / e.length) ** 3.2 * 0.5 } echo.buffer = ir; echo.connect(squeeze)
  bus = { audio, squeeze, hush, noise: long, fx: make(volume.effects, hush), ui: make(volume.effects * 0.8, squeeze), air: make(volume.ambience * 0.8, squeeze), tune: make(volume.music * 0.5, squeeze), wet: make(0.32, echo) }; bus.fx.connect(bus.wet); return bus
}
const env = (b, out, at, peak, attack, decay) => { const g = b.audio.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay); g.connect(out); return g }
function hiss(b, out, at, { f = 1000, to, q = 0.8, peak = 0.3, attack = 0.003, decay = 0.1, type = 'bandpass' }) { const s = b.audio.createBufferSource(); s.buffer = b.noise; const w = b.audio.createBiquadFilter(); w.type = type; w.frequency.setValueAtTime(f, at); if (to) w.frequency.exponentialRampToValueAtTime(to, at + attack + decay); w.Q.value = q; s.connect(w).connect(env(b, out, at, peak, attack, decay)); s.start(at, Math.random() * 2.4, attack + decay + 0.05) }
function note(b, out, at, { f = 200, to, type = 'sine', peak = 0.3, attack = 0.003, decay = 0.15, cut }) { const o = b.audio.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + attack + decay); let node = o; if (cut) { const w = b.audio.createBiquadFilter(); w.type = 'lowpass'; w.frequency.value = cut; o.connect(w); node = w } node.connect(env(b, out, at, peak, attack, decay)); o.start(at); o.stop(at + attack + decay + 0.05) }
const v = () => 0.92 + Math.random() * 0.16
const KIT = {
  bolt(b, o, t) { hiss(b, o, t, { f: 1900 * v(), to: 500, peak: 0.5, decay: 0.07 }); note(b, o, t, { f: 170 * v(), to: 55, peak: 0.5, decay: 0.09 }); hiss(b, o, t + 0.03, { f: 3400, peak: 0.12, decay: 0.12, type: 'highpass' }) },
  heavybolt(b, o, t) { hiss(b, o, t, { f: 1200 * v(), to: 260, peak: 0.6, decay: 0.11 }); note(b, o, t, { f: 125 * v(), to: 38, peak: 0.75, decay: 0.14 }) },
  auto(b, o, t) { hiss(b, o, t, { f: 2300 * v(), to: 700, peak: 0.42, decay: 0.05 }); note(b, o, t, { f: 210 * v(), to: 80, type: 'square', peak: 0.2, decay: 0.05, cut: 900 }) },
  accelerator(b, o, t) { note(b, o, t, { f: 1500, to: 90, type: 'sawtooth', peak: 0.3, decay: 0.13, cut: 3000 }); note(b, o, t, { f: 90, to: 30, peak: 0.8, decay: 0.2 }); hiss(b, o, t, { f: 3000, to: 400, peak: 0.4, decay: 0.12 }) },
  missile(b, o, t) { hiss(b, o, t, { f: 500, to: 2600, peak: 0.4, attack: 0.05, decay: 0.6 }); note(b, o, t, { f: 90, to: 60, peak: 0.5, decay: 0.2 }) },
  flame(b, o, t) { hiss(b, o, t, { f: 420, to: 900, q: 0.4, peak: 0.65, attack: 0.12, decay: 1 }); hiss(b, o, t, { f: 160, q: 0.5, peak: 0.6, attack: 0.08, decay: 0.9, type: 'lowpass' }) },
  plasma(b, o, t) { note(b, o, t, { f: 260, to: 1250, type: 'sawtooth', peak: 0.2, attack: 0.07, decay: 0.13, cut: 2600 }); hiss(b, o, t + 0.08, { f: 2600, to: 600, peak: 0.34, decay: 0.2 }); note(b, o, t + 0.08, { f: 150, to: 50, peak: 0.45, decay: 0.2 }) },
  plasmaheavy(b, o, t) { note(b, o, t, { f: 90, to: 720, type: 'sawtooth', peak: 0.32, attack: 0.22, decay: 0.2, cut: 1900 }); note(b, o, t + 0.24, { f: 110, to: 28, peak: 0.95, decay: 0.55 }); hiss(b, o, t + 0.24, { f: 1700, to: 240, peak: 0.55, decay: 0.45 }) },
  burst(b, o, t) { note(b, o, t, { f: 130, to: 34, peak: 0.6, decay: 0.35 }); hiss(b, o, t, { f: 2200, to: 260, peak: 0.45, decay: 0.32 }); note(b, o, t, { f: 900, to: 240, type: 'triangle', peak: 0.13, decay: 0.3 }) },
  melta(b, o, t) { hiss(b, o, t, { f: 5200, to: 1200, q: 0.5, peak: 0.42, attack: 0.03, decay: 0.42, type: 'highpass' }); note(b, o, t, { f: 72, to: 46, type: 'sawtooth', peak: 0.35, decay: 0.4, cut: 420 }) },
  las(b, o, t) { note(b, o, t, { f: 2600, to: 190, type: 'sawtooth', peak: 0.34, decay: 0.2, cut: 5200 }); hiss(b, o, t, { f: 4000, to: 800, peak: 0.4, decay: 0.24 }); note(b, o, t, { f: 120, to: 34, peak: 0.7, decay: 0.3 }) },
  volkite(b, o, t) { note(b, o, t, { f: 640, to: 980, type: 'square', peak: 0.12, attack: 0.02, decay: 0.26, cut: 1800 }); hiss(b, o, t, { f: 1500, to: 3200, peak: 0.32, attack: 0.03, decay: 0.3 }); hiss(b, o, t + 0.12, { f: 480, q: 0.4, peak: 0.36, decay: 0.4 }) },
  disintegrator(b, o, t) { note(b, o, t, { f: 1800, to: 420, type: 'triangle', peak: 0.26, decay: 0.24 }); note(b, o, t, { f: 1840, to: 380, type: 'triangle', peak: 0.2, decay: 0.28 }); hiss(b, o, t, { f: 6200, q: 2, peak: 0.16, decay: 0.3 }) },
  disintegratorheavy(b, o, t) { note(b, o, t, { f: 340, to: 1300, type: 'triangle', peak: 0.2, attack: 0.16, decay: 0.1 }); note(b, o, t + 0.2, { f: 1300, to: 120, type: 'sawtooth', peak: 0.34, decay: 0.45, cut: 2800 }); note(b, o, t + 0.2, { f: 84, to: 26, peak: 0.95, decay: 0.5 }); hiss(b, o, t + 0.2, { f: 5600, to: 900, q: 0.6, peak: 0.3, decay: 0.5 }) },
  sonic(b, o, t) { note(b, o, t, { f: 60, to: 28, type: 'triangle', peak: 0.9, decay: 0.5 }); note(b, o, t, { f: 240, to: 60, peak: 0.3, decay: 0.4 }) },
  impact(b, o, t) { hiss(b, o, t, { f: 2800 * v(), to: 900, q: 1.4, peak: 0.2, decay: 0.06 }) },
  explosion(b, o, t, p) { note(b, o, t, { f: 105, to: 22, peak: 0.95, decay: 0.6 + p * 0.7 }); hiss(b, o, t, { f: 900, to: 90, q: 0.4, peak: 0.9, decay: 0.5 + p * 0.8, type: 'lowpass' }); for (let i = 0; i < 6; i += 1) hiss(b, o, t + 0.2 + Math.random() * 0.8, { f: 1500 + Math.random() * 2000, q: 3, peak: 0.06, decay: 0.05 }) },
  distant(b, o, t, p) { note(b, o, t, { f: 56, to: 24, peak: 0.34 * p, attack: 0.04, decay: 1.6 }); hiss(b, o, t, { f: 210, to: 60, q: 0.3, peak: 0.36 * p, attack: 0.06, decay: 1.8, type: 'lowpass' }) },
  incoming(b, o, t) { note(b, o, t, { f: 1900, to: 420, type: 'sine', peak: 0.16, attack: 0.1, decay: 0.55 }); hiss(b, o, t, { f: 2600, to: 700, q: 2, peak: 0.12, attack: 0.1, decay: 0.55 }) },
  blade(b, o, t) { for (const f of [1900, 2870, 4120]) note(b, o, t, { f: f * v(), type: 'triangle', peak: 0.09, decay: 0.28 }); hiss(b, o, t, { f: 3600, q: 1.5, peak: 0.24, decay: 0.05 }) },
  chain(b, o, t) { note(b, o, t, { f: 92 * v(), to: 150, type: 'sawtooth', peak: 0.3, attack: 0.02, decay: 0.22, cut: 1500 }); hiss(b, o, t, { f: 2900, q: 1.6, peak: 0.26, attack: 0.02, decay: 0.18 }) },
  hammer(b, o, t) { note(b, o, t, { f: 140, to: 30, peak: 0.95, decay: 0.42 }); hiss(b, o, t, { f: 1800, to: 300, peak: 0.5, decay: 0.2 }); note(b, o, t, { f: 760, to: 610, type: 'triangle', peak: 0.12, decay: 0.7 }) },
  fall(b, o, t) { for (let i = 0; i < 3; i += 1) { hiss(b, o, t + i * 0.09, { f: 900 + i * 500, q: 2.2, peak: 0.24 / (i + 1), decay: 0.07 }); note(b, o, t + i * 0.09, { f: 150 - i * 20, to: 60, peak: 0.3 / (i + 1), decay: 0.1 }) } },
  march(b, o, t, p, more) { const n = Math.min(26, Math.round((more.span || 1) * 7)); for (let i = 0; i < n; i += 1) { const at = t + i * 0.14 + Math.random() * 0.04; hiss(b, o, at, { f: 420 * v(), q: 1.1, peak: 0.09 + p * 0.08, decay: 0.06 }); if (i % 2) hiss(b, o, at + 0.03, { f: 2400 * v(), q: 3, peak: 0.022, decay: 0.04 }) } },
  tread(b, o, t) { note(b, o, t, { f: 82 * v(), to: 36, peak: 0.36, decay: 0.12 }); hiss(b, o, t, { f: 700, q: 1.2, peak: 0.13, decay: 0.08 }) },
  stomp(b, o, t) { note(b, o, t, { f: 66 * v(), to: 24, peak: 0.95, decay: 0.3 }); hiss(b, o, t, { f: 320, q: 0.8, peak: 0.36, decay: 0.16 }); note(b, o, t - 0 + 0.1, { f: 230 * v(), to: 340, type: 'sawtooth', peak: 0.05, attack: 0.05, decay: 0.18, cut: 900 }) },
  arrive(b, o, t) { hiss(b, o, t, { f: 260, to: 1400, q: 0.5, peak: 0.4, attack: 0.5, decay: 0.7 }); note(b, o, t + 0.9, { f: 80, to: 28, peak: 0.8, decay: 0.5 }) },
  charge(b, o, t) { for (const [f, d] of [[98, 0], [147, 0.02], [196, 0.05]]) note(b, o, t + d, { f, type: 'sawtooth', peak: 0.2, attack: 0.07, decay: 0.65, cut: 1000 }); hiss(b, o, t, { f: 640, q: 0.7, peak: 0.24, attack: 0.1, decay: 0.7 }) },
  dice(b, o, t, p) { for (let i = 0; i < 6 + p * 9; i += 1) { const at = t + 0.12 + Math.random() * 0.46; hiss(b, o, at, { f: 1500 + Math.random() * 2600, q: 2.4, peak: 0.13 * (1.2 - (at - t)), decay: 0.03 }); note(b, o, at, { f: 500 + Math.random() * 500, type: 'triangle', peak: 0.04, decay: 0.03 }) } },
  pick(b, o, t) { hiss(b, o, t, { f: 2600, q: 3, peak: 0.12, decay: 0.03 }); note(b, o, t, { f: 540, to: 720, type: 'triangle', peak: 0.07, decay: 0.05 }) },
  confirm(b, o, t) { note(b, o, t, { f: 196, type: 'triangle', peak: 0.16, decay: 0.16 }); note(b, o, t + 0.07, { f: 294, type: 'triangle', peak: 0.16, decay: 0.24 }) },
  refuse(b, o, t) { note(b, o, t, { f: 150, to: 110, type: 'square', peak: 0.09, decay: 0.16, cut: 700 }) },
  turn(b, o, t) { for (const [f, d] of [[73.4, 0], [110, 0.03], [146.8, 0.06], [174.6, 0.1]]) note(b, o, t + d, { f, type: 'sawtooth', peak: 0.13, attack: 0.12, decay: 1.5, cut: 760 }); note(b, o, t, { f: 55, to: 40, peak: 0.6, decay: 0.7 }) },
  vp(b, o, t) { [220, 277.2, 329.6, 440].forEach((f, i) => note(b, o, t + i * 0.075, { f, type: 'triangle', peak: 0.13, decay: 0.5 })) },
  alarm(b, o, t) { for (let i = 0; i < 2; i += 1) note(b, o, t + i * 0.2, { f: 330, to: 392, type: 'square', peak: 0.08, attack: 0.02, decay: 0.15, cut: 1400 }) },
  win(b, o, t) { [[146.8, 0], [220, 0.2], [293.7, 0.4], [349.2, 0.62], [440, 0.9]].forEach(([f, d]) => { note(b, o, t + d, { f, type: 'sawtooth', peak: 0.12, attack: 0.06, decay: 1.7, cut: 1500 }) }) },
  lose(b, o, t) { [[220, 0], [207.7, 0.4], [174.6, 0.8], [146.8, 1.25]].forEach(([f, d]) => note(b, o, t + d, { f, type: 'sawtooth', peak: 0.12, attack: 0.1, decay: 1.8, cut: 700 })) },
}
/** Play a sound. Give x and y for one on the table, or ui: true for one in your ear. */
export function play(name, { x, y, power = 1, ui = false, ...more } = {}) {
  if (!soundOn.value || !KIT[name] || document.hidden) return
  const now = performance.now(), rest = { impact: 45, bolt: 26, auto: 22, heavybolt: 26, tread: 70, fall: 50 }[name] ?? 30; if (now - (last[name] || 0) < rest) return; last[name] = now
  const b = ready(); if (!b) return; const at = b.audio.currentTime + 0.005; if (ui || x === undefined) { KIT[name](b, b.ui, at, power, more); return }
  const dx = x - ear.x, dy = y - ear.y, d = Math.hypot(dx, dy, ear.reach * 0.85), loud = Math.min(1.15, 24 / (d + 9)) * (0.35 + power * 0.65), g = b.audio.createGain(), pan = b.audio.createStereoPanner ? b.audio.createStereoPanner() : null; g.gain.value = loud
  if (pan) { pan.pan.value = Math.max(-0.85, Math.min(0.85, (dx * Math.cos(ear.yaw) - dy * Math.sin(ear.yaw)) / (ear.reach * 0.7 + 6))); g.connect(pan).connect(b.fx) } else g.connect(b.fx); KIT[name](b, g, at, power, more); setTimeout(() => { g.disconnect(); pan?.disconnect() }, 5000)
}

// ---------------------------------------------------------------- wind and music
let air = null, tune = null
export function ambience(on) {
  const want = on && soundOn.value; if (!want) { air?.stop(); air = null; return } if (air) return; const b = ready(); if (!b) return
  const s = b.audio.createBufferSource(); s.buffer = b.noise; s.loop = true; const low = b.audio.createBiquadFilter(); low.type = 'bandpass'; low.frequency.value = 260; low.Q.value = 0.5; const g = b.audio.createGain(); g.gain.value = 0.16; const lfo = b.audio.createOscillator(), depth = b.audio.createGain(); lfo.frequency.value = 0.07; depth.gain.value = 120; lfo.connect(depth).connect(low.frequency); const hum = b.audio.createOscillator(), hg = b.audio.createGain(); hum.type = 'sawtooth'; hum.frequency.value = 41; const hw = b.audio.createBiquadFilter(); hw.type = 'lowpass'; hw.frequency.value = 120; hg.gain.value = 0.05; hum.connect(hw).connect(hg).connect(b.air); s.connect(low).connect(g).connect(b.air); s.start(); lfo.start(); hum.start()
  air = { stop() { for (const n of [s, lfo, hum]) { try { n.stop() } catch { /* already stopped */ } } g.disconnect(); hg.disconnect() } }
}
// Slow minor chords under a drum: bass, then three voices. 'war' adds the drum and lifts the filter.
const CHORDS = { calm: [[36.7, 146.8, 174.6, 220], [34.6, 138.6, 174.6, 207.7], [43.7, 130.8, 174.6, 220], [32.7, 130.8, 155.6, 196]], war: [[36.7, 146.8, 174.6, 220], [36.7, 146.8, 185, 233.1], [29.1, 116.5, 174.6, 233.1], [27.5, 110, 164.8, 220]] }
export function score(kind) {
  if (tune?.kind === kind && musicOn.value) return; clearInterval(tune?.timer); tune = null; if (!kind || !musicOn.value) return
  const b = ready(); if (!b) return; let bar = 0; const war = kind === 'war', len = war ? 5.2 : 7.5
  const go = () => { if (!musicOn.value || document.hidden) return; const t = b.audio.currentTime + 0.05, [bass, ...tones] = CHORDS[war ? 'war' : 'calm'][bar % 4]; note(b, b.tune, t, { f: bass * 2, type: 'sawtooth', peak: 0.2, attack: 1.1, decay: len * 0.9, cut: 210 }); for (const f of tones) for (const k of [0.997, 1.003]) note(b, b.tune, t + Math.random() * 0.1, { f: f * k, type: 'sawtooth', peak: war ? 0.05 : 0.042, attack: 1.6, decay: len * 0.85, cut: war ? 900 : 620 }); if (war) for (const at of [0, 0.65, 1.3, 2.6, 3.25, 3.9, 4.55]) { note(b, b.tune, t + at, { f: 70, to: 36, peak: at % 2.6 ? 0.26 : 0.5, decay: 0.32 }); hiss(b, b.tune, t + at, { f: 180, q: 0.6, peak: 0.1, decay: 0.12, type: 'lowpass' }) } else if (bar % 2) note(b, b.tune, t + 2, { f: tones[bar % 3] * 2, type: 'triangle', peak: 0.05, attack: 0.5, decay: 3 }); bar += 1 }
  go(); tune = { kind, timer: setInterval(go, len * 1000) }
}
export function hushAll() { ambience(false); score(null) }
