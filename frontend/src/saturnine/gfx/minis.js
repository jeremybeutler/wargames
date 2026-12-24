/**
 * The miniatures, sculpted in code from kit parts. Original interpretations of the armour patterns, built at
 * table scale: one unit is one inch. buildMini() returns a geometry plus what the animator needs to pose it.
 */
import { Kit, hash } from './kit.js'
import { EMBLEMS } from './heraldry.js'
import { PROFILES } from '../data/units.js'

const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const BASE_TOP = 0.11

// ---------------------------------------------------------------- bases
function base(k, r, seed) {
  k.put({ bone: 'base' }, () => {
    k.put({ slot: 'rim' }, () => k.lathe([[0, 0], [r - 0.012, 0], [r, 0.015, 1], [r - 0.035, BASE_TOP - 0.012], [r - 0.05, BASE_TOP, 1]], Math.round(26 + r * 10), { crease: 50 }))
    k.put({ slot: 'soil' }, () => {
      const rings = 4, p = []
      for (let i = 0; i <= rings; i += 1) p.push([(r - 0.05) * (1 - i / rings), BASE_TOP + (i ? 0.012 + hash(seed * 3 + i) * 0.018 : 0)])
      k.lathe(p, 20, { crease: 50 })
    })
    k.fine(() => {
      const n = Math.round(5 + r * 7)
      for (let i = 0; i < n; i += 1) {
        const a = hash(seed * 7 + i) * 6.28, d = r * (0.35 + hash(seed * 11 + i) * 0.5), s = 0.03 + hash(seed * 5 + i * 3) ** 2 * 0.09 * (0.7 + r * 0.4)
        k.put({ at: [Math.sin(a) * d, BASE_TOP + s * 0.2, Math.cos(a) * d], rot: [0, a * 3, 0], slot: 'rock' }, () => k.stone(s, seed + i, { n: 5, m: 3 }))
      }
      if (hash(seed * 2.3) > 0.55) k.put({ at: [r * 0.5, BASE_TOP + 0.02, -r * 0.42], rot: [0.1, seed, 0.06], slot: 'bone' }, () => k.box(0.3, 0.05, 0.22, { b: 0.012 }))
      if (hash(seed * 4.1) > 0.6) for (let i = 0; i < 3; i += 1) k.put({ at: [-r * 0.55 + i * 0.05, BASE_TOP + 0.025, r * 0.45 + (i % 2) * 0.06], rot: [1.57, 0, i], slot: 'trim' }, () => k.cyl(0.014, 0.014, 0.07, { n: 6, b: 0.003 }))
    })
  })
}

// ---------------------------------------------------------------- guns. Grip at the origin, muzzle toward +z.
const coil = (k, z, r, n, step) => { for (let i = 0; i < n; i += 1) k.put({ at: [0, 0, z + i * step], rot: [Math.PI / 2, 0, 0], slot: 'glow' }, () => k.ring(r, step * 0.17, { n: 12, k: 4 })) }
const barrel = (k, x, y, z, r, len, slot = 'metal', vent = true) => k.put({ at: [x, y, z + len / 2], rot: [Math.PI / 2, 0, 0], slot }, () => { k.cyl(r, r, len, { n: 9, b: 0.006 }); if (vent) k.put({ at: [0, len / 2 - r * 0.7, 0] }, () => k.cyl(r * 1.45, r * 1.45, r * 1.8, { n: 9, b: 0.008 })) })
const stock = (k, w, h) => k.put({ at: [0, 0.03, -0.17], slot: 'casing' }, () => k.box(w * 0.8, h * 0.62, 0.2, { b: 0.014, bottom: [1, 0.8] }))
const grip = k => k.put({ at: [0, -0.08, 0], rot: [0.25, 0, 0], slot: 'rubber' }, () => k.box(0.045, 0.13, 0.06, { b: 0.012 }))
const receiver = (k, w, h, d, z = 0.12) => k.put({ at: [0, 0.045, z], slot: 'casing' }, () => k.box(w, h, d, { b: 0.018 }))
const GUNS = {
  bolter(k) {
    receiver(k, 0.092, 0.145, 0.42); stock(k, 0.09, 0.14); grip(k); barrel(k, 0, 0.06, 0.33, 0.027, 0.13)
    k.put({ at: [0, -0.075, 0.17], rot: [-0.14, 0, 0], slot: 'metal' }, () => k.box(0.056, 0.17, 0.095, { b: 0.012 }))
    k.fine(() => { k.put({ at: [0, 0.128, 0.1], slot: 'trim' }, () => k.box(0.03, 0.026, 0.3, { b: 0.006 })); k.put({ at: [0.05, 0.05, 0.2], slot: 'trim' }, () => k.box(0.012, 0.05, 0.12, { b: 0.004 })); k.put({ at: [0, 0.155, 0.27], slot: 'metal' }, () => k.box(0.016, 0.035, 0.03, { b: 0.004 })) })
    return 0.48
  },
  pistol(k) { receiver(k, 0.075, 0.12, 0.23, 0.07); grip(k); barrel(k, 0, 0.055, 0.18, 0.024, 0.08); k.put({ at: [0, -0.05, 0.09], slot: 'metal' }, () => k.box(0.05, 0.11, 0.07, { b: 0.01 })); return 0.28 },
  combi(k) { const z = GUNS.bolter(k); k.put({ at: [0, 0.18, 0.2], slot: 'casing' }, () => k.box(0.08, 0.07, 0.26, { b: 0.014 })); barrel(k, 0, 0.18, 0.32, 0.036, 0.14); k.put({ at: [0, 0.18, 0.12], slot: 'glow' }, () => k.box(0.084, 0.02, 0.1, { b: 0.004 })); return z },
  flamer(k) {
    receiver(k, 0.08, 0.1, 0.34); stock(k, 0.08, 0.1); grip(k); barrel(k, 0, 0.05, 0.28, 0.022, 0.2)
    k.put({ at: [0, -0.07, 0.2], rot: [Math.PI / 2, 0, 0], slot: 'accent' }, () => k.cyl(0.06, 0.06, 0.26, { n: 10 }))
    k.put({ at: [0, 0.0, 0.47], slot: 'glow' }, () => k.ball(0.018, { n: 6, m: 4 })); return 0.5
  },
  plasma(k) {
    receiver(k, 0.1, 0.13, 0.34); stock(k, 0.09, 0.13); grip(k); barrel(k, 0, 0.055, 0.28, 0.045, 0.22, 'casing'); k.put({ at: [0, 0.055, 0] }, () => coil(k, 0.31, 0.047, 4, 0.045))
    k.put({ at: [0, 0.14, 0.06], rot: [Math.PI / 2, 0, 0], slot: 'glow' }, () => k.cyl(0.036, 0.036, 0.2, { n: 8 })); k.put({ at: [0, 0.14, 0.06], slot: 'metal' }, () => k.box(0.085, 0.03, 0.03, { b: 0.006 })); return 0.52
  },
  melta(k) { receiver(k, 0.1, 0.13, 0.3); stock(k, 0.09, 0.12); grip(k); barrel(k, 0, 0.06, 0.26, 0.05, 0.22, 'metal'); k.fine(() => { for (let i = 0; i < 3; i += 1) k.put({ at: [0, 0.06, 0.32 + i * 0.045], rot: [Math.PI / 2, 0, 0], slot: 'rubber' }, () => k.ring(0.05, 0.008, { n: 8, k: 4 })) }); k.put({ at: [0, 0.145, 0.05], rot: [Math.PI / 2, 0, 0], slot: 'accent' }, () => k.cyl(0.035, 0.035, 0.16, { n: 8 })); return 0.5 },
  volkite(k) {
    receiver(k, 0.085, 0.12, 0.34); stock(k, 0.08, 0.11); grip(k); barrel(k, 0, 0.05, 0.28, 0.03, 0.28, 'trim')
    for (let i = 0; i < 3; i += 1) k.put({ at: [0, 0.05, 0.34 + i * 0.07], rot: [Math.PI / 2, 0, 0], slot: 'metal' }, () => k.ring(0.052, 0.012, { n: 9, k: 4 }))
    k.put({ at: [0, 0.05, 0.57], slot: 'glow' }, () => k.ball(0.026, { n: 7, m: 5 })); k.put({ at: [0, 0.12, 0.1], slot: 'glow' }, () => k.box(0.03, 0.02, 0.16, { b: 0.005 })); return 0.6
  },
  disintegrator(k) {
    receiver(k, 0.105, 0.14, 0.34); stock(k, 0.09, 0.13); grip(k)
    for (const y of [0.02, 0.1]) k.put({ at: [0, y, 0.38], slot: 'metal' }, () => k.box(0.07, 0.024, 0.28, { b: 0.008, top: [1, 1] }))
    k.put({ at: [0, 0.06, 0.38], rot: [Math.PI / 2, 0, 0], slot: 'glow' }, () => k.cyl(0.022, 0.022, 0.24, { n: 7 })); k.put({ at: [0, 0.14, 0.03], slot: 'glow' }, () => k.ball(0.044, { n: 9, m: 6 })); k.put({ at: [0, 0.14, 0.03], rot: [0, 0, Math.PI / 2], slot: 'trim' }, () => k.ring(0.046, 0.01, { n: 10, k: 4 })); return 0.54
  },
  rotor(k) { receiver(k, 0.12, 0.16, 0.34); stock(k, 0.1, 0.14); grip(k); k.put({ at: [0, 0.06, 0.44], bone: 'spin' }, () => { for (let i = 0; i < 6; i += 1) { const a = i / 6 * 6.283; barrel(k, Math.cos(a) * 0.045, Math.sin(a) * 0.045, -0.15, 0.015, 0.32, 'metal', false) } }); k.put({ at: [0, 0.06, 0.55], rot: [Math.PI / 2, 0, 0], slot: 'metal' }, () => k.cyl(0.07, 0.07, 0.03, { n: 10 })); k.put({ at: [0, -0.1, 0.14], rot: [0, 0, Math.PI / 2], slot: 'casing' }, () => k.cyl(0.1, 0.1, 0.11, { n: 12 })); return 0.62 },
  heavybolter(k) {
    receiver(k, 0.17, 0.2, 0.5, 0.14); grip(k); barrel(k, 0, 0.05, 0.38, 0.05, 0.26); k.put({ at: [0, 0.05, 0.46], slot: 'casing' }, () => k.box(0.13, 0.13, 0.12, { b: 0.02 })); k.put({ at: [0, 0.165, 0.12], slot: 'trim' }, () => k.box(0.05, 0.03, 0.34, { b: 0.008 }))
    k.put({ at: [0.14, -0.02, 0.12], slot: 'metal' }, () => k.box(0.13, 0.17, 0.2, { b: 0.02 })); k.put({ at: [0, 0.2, -0.02], slot: 'metal' }, () => k.tube([[-0.05, 0, 0], [-0.05, 0.07, 0], [0.05, 0.07, 0], [0.05, 0, 0]], 0.014, 5)); return 0.68
  },
  autocannon(k) { receiver(k, 0.16, 0.18, 0.5, 0.08); grip(k); barrel(k, 0, 0.05, 0.3, 0.036, 0.72); k.put({ at: [0, 0.05, 0.42], rot: [Math.PI / 2, 0, 0], slot: 'casing' }, () => k.cyl(0.062, 0.055, 0.22, { n: 10 })); k.put({ at: [0.13, 0.02, 0.06], rot: [0, 0, 1.57], slot: 'metal' }, () => k.cyl(0.11, 0.11, 0.12, { n: 12 })); return 1.08 },
  lascannon(k) { receiver(k, 0.19, 0.2, 0.62, 0.08); grip(k); barrel(k, 0, 0.05, 0.36, 0.045, 0.62, 'metal', false); for (let i = 0; i < 4; i += 1) k.put({ at: [0, 0.05, 0.46 + i * 0.13], rot: [Math.PI / 2, 0, 0], slot: 'casing' }, () => k.cyl(0.07, 0.07, 0.05, { n: 10 })); k.put({ at: [0, 0.05, 0.985], rot: [Math.PI / 2, 0, 0], slot: 'glow' }, () => k.cyl(0.03, 0.03, 0.02, { n: 8, b: 0.004 })); k.put({ at: [0.1, 0.1, 0.02], slot: 'glow' }, () => k.box(0.02, 0.05, 0.2, { b: 0.006 })); return 1.0 },
  missile(k) { k.put({ at: [0, 0.06, 0.1], rot: [Math.PI / 2, 0, 0], slot: 'casing' }, () => k.cyl(0.1, 0.1, 1.0, { n: 14, b: 0.02 })); for (const z of [-0.36, 0.56]) k.put({ at: [0, 0.06, z], rot: [Math.PI / 2, 0, 0], slot: 'metal' }, () => k.cyl(0.12, 0.12, 0.09, { n: 14, b: 0.02 })); k.put({ at: [0, 0.06, 0.6], rot: [Math.PI / 2, 0, 0], slot: 'accent' }, () => k.cyl(0.06, 0.012, 0.1, { n: 9, b: 0.01 })); grip(k); k.put({ at: [-0.12, 0.12, 0.2], slot: 'metal' }, () => k.box(0.06, 0.07, 0.18, { b: 0.014 })); return 0.66 },
  multimelta(k) { receiver(k, 0.2, 0.2, 0.42, 0.1); grip(k); for (const x of [-0.055, 0.055]) { barrel(k, x, 0.05, 0.3, 0.046, 0.34); k.put({ at: [x, 0.05, 0.42], rot: [Math.PI / 2, 0, 0], slot: 'rubber' }, () => k.ring(0.05, 0.012, { n: 8, k: 4 })) } k.put({ at: [0, 0.18, 0.04], rot: [Math.PI / 2, 0, 0], slot: 'accent' }, () => k.cyl(0.055, 0.055, 0.3, { n: 10 })); return 0.68 },
  culverin(k) { receiver(k, 0.17, 0.18, 0.5, 0.08); grip(k); barrel(k, 0, 0.05, 0.32, 0.045, 0.56, 'trim'); for (let i = 0; i < 4; i += 1) k.put({ at: [0, 0.05, 0.42 + i * 0.11], rot: [Math.PI / 2, 0, 0], slot: 'metal' }, () => k.ring(0.085, 0.018, { n: 10, k: 4 })); k.put({ at: [0, 0.05, 0.9], slot: 'glow' }, () => k.ball(0.04, { n: 8, m: 5 })); k.put({ at: [0, 0.155, 0.08], slot: 'glow' }, () => k.box(0.05, 0.026, 0.3, { b: 0.008 })); return 0.94 },
  heavydisintegrator(k) { receiver(k, 0.19, 0.22, 0.46, 0.08); grip(k); for (const y of [-0.02, 0.13]) k.put({ at: [0, y, 0.5], slot: 'metal' }, () => k.box(0.12, 0.04, 0.42, { b: 0.012 })); k.put({ at: [0, 0.055, 0.48], rot: [Math.PI / 2, 0, 0], slot: 'glow' }, () => k.cyl(0.04, 0.04, 0.36, { n: 8 })); k.put({ at: [0, 0.2, 0.0], slot: 'glow' }, () => k.ball(0.075, { n: 10, m: 7 })); return 0.74 },
}
const LOOKS = { bolter: 'bolter', combiBolter: 'bolter', boltPistol: 'pistol', handFlamer: 'pistol', disintegratorPistol: 'pistol', plasmaPistol: 'pistol', combiMelta: 'combi', flamer: 'flamer', heavyFlamer: 'flamer', plasmaGun: 'plasma', plasmaBlaster: 'plasma', meltagun: 'melta', volkiteCharger: 'volkite', volkiteCaliver: 'volkite', disintegratorRifle: 'disintegrator', disintegratorBlaster: 'disintegrator', rotorCannon: 'rotor',
  heavyBolter: 'heavybolter', autocannon: 'autocannon', lascannon: 'lascannon', missileLauncher: 'missile', multiMelta: 'multimelta', volkiteCulverin: 'culverin', heavyDisintegrator: 'heavydisintegrator' }
const HEAVY = new Set(['heavybolter', 'autocannon', 'lascannon', 'missile', 'multimelta', 'culverin', 'heavydisintegrator'])

// ---------------------------------------------------------------- blades. Hand at the origin, weapon along +y.
const haft = (k, len, r = 0.022) => k.put({ at: [0, len / 2 - 0.12, 0], slot: 'leather' }, () => k.cyl(r, r, len, { n: 7, b: 0.004 }))
const BLADES = {
  chainsword(k, s = 1) {
    k.put({ scale: s }, () => {
      k.put({ slot: 'rubber' }, () => k.box(0.045, 0.16, 0.06, { b: 0.01 })); k.put({ at: [0, 0.14, 0.01], slot: 'accent' }, () => k.box(0.1, 0.14, 0.16, { b: 0.02 })); k.put({ at: [0, 0.5, 0.01], slot: 'casing' }, () => k.box(0.055, 0.62, 0.1, { b: 0.014, top: [1, 0.8] }))
      k.put({ at: [0, 0.51, 0.01], slot: 'metal' }, () => k.box(0.022, 0.68, 0.145, { b: 0.006, top: [1, 0.78] })); k.fine(() => { for (let i = 0; i < 11; i += 1) k.put({ at: [0, 0.24 + i * 0.058, 0.088 - i * 0.0012], rot: [0.5, 0, 0], slot: 'blade' }, () => k.box(0.024, 0.036, 0.03, { b: 0.004 })) })
    })
  },
  sword(k, s = 1) { k.put({ scale: s }, () => { k.put({ slot: 'leather' }, () => k.cyl(0.022, 0.022, 0.18, { n: 7 })); k.put({ at: [0, -0.1, 0], slot: 'trim' }, () => k.ball(0.034, { n: 7, m: 5 })); k.put({ at: [0, 0.11, 0], slot: 'trim' }, () => k.box(0.06, 0.05, 0.26, { b: 0.014, top: [1, 0.7] })); k.put({ at: [0, 0.13, 0], rot: [0, Math.PI / 2, 0], slot: 'blade' }, () => k.ext([[-0.05, 0], [0.05, 0], [0.046, 0.66], [0, 0.84], [-0.046, 0.66]], 0.034, 0.015)); k.put({ at: [0, 0.4, 0], slot: 'metal' }, () => k.box(0.042, 0.5, 0.018, { b: 0.006 })) }) },
  sabre(k) { k.put({ slot: 'leather' }, () => k.cyl(0.02, 0.02, 0.17, { n: 7 })); k.put({ at: [0, 0.05, 0.05], slot: 'trim' }, () => k.tube([[0, -0.11, -0.03], [0, -0.09, 0.04], [0, 0.02, 0.05], [0, 0.05, -0.04]], 0.014, 5)); k.put({ at: [0, 0.1, 0], rot: [0, Math.PI / 2, 0], slot: 'blade' }, () => k.ext([[-0.03, 0], [0.03, 0], [0.05, 0.4], [0.02, 0.82], [-0.02, 0.6], [-0.012, 0.3]], 0.026, 0.011)) },
  axe(k, s = 1) { k.put({ scale: s }, () => { haft(k, 0.92); k.put({ at: [0, 0.66, 0], slot: 'metal' }, () => k.box(0.08, 0.2, 0.09, { b: 0.016 })); k.put({ at: [0, 0.66, 0.02], rot: [0, -Math.PI / 2, 0], slot: 'blade' }, () => k.ext([[0, -0.07], [0.12, -0.12], [0.24, -0.25], [0.29, 0], [0.25, 0.25], [0.12, 0.13], [0, 0.08]], 0.05, 0.02)); k.put({ at: [0, 0.66, -0.09], slot: 'trim' }, () => k.box(0.05, 0.07, 0.14, { b: 0.014, bottom: [0.4, 1] })); k.put({ at: [0, -0.13, 0], slot: 'trim' }, () => k.ball(0.036, { n: 7, m: 5 })) }) },
  maul(k) { haft(k, 0.72); k.put({ at: [0, 0.62, 0], slot: 'metal' }, () => k.cyl(0.075, 0.06, 0.24, { n: 8, b: 0.02 })); k.put({ at: [0, 0.62, 0] }, () => { for (let i = 0; i < 6; i += 1) k.put({ rot: [0, i * 1.047, 0], slot: 'trim' }, () => k.put({ at: [0, 0, 0.078] }, () => k.box(0.024, 0.2, 0.05, { b: 0.008, top: [1, 0.5] }))) }); k.put({ at: [0, 0.76, 0], slot: 'glow' }, () => k.ball(0.032, { n: 7, m: 5 })) },
  hammer(k, s = 1) { k.put({ scale: s }, () => { haft(k, 0.98, 0.026); k.put({ at: [0, 0.72, 0], slot: 'metal' }, () => k.box(0.2, 0.24, 0.42, { b: 0.04 })); for (const z of [-0.23, 0.23]) k.put({ at: [0, 0.72, z], slot: 'trim' }, () => k.box(0.24, 0.28, 0.07, { b: 0.024 })); k.put({ at: [0, 0.72, 0], slot: 'glow' }, () => k.box(0.21, 0.06, 0.16, { b: 0.01 })); k.put({ at: [0, 0.88, 0], slot: 'trim' }, () => k.box(0.08, 0.08, 0.08, { b: 0.02 })) }) },
}
const EDGED = { chainsword: 'chainsword', chainaxe: 'axe', heavyChainsword: 'chainsword', powerSword: 'sword', paragonBlade: 'sword', charnabalSabre: 'sabre', powerAxe: 'axe', warAxe: 'axe', powerMaul: 'maul', thunderHammer: 'hammer', concussionHammer: 'hammer' }

/** An armoured fist, knuckles toward +y of the forearm. */
function fist(k, s = 1, glow = true) {
  k.put({ scale: s }, () => {
    k.put({ slot: 'armour' }, () => k.box(0.24, 0.2, 0.24, { b: 0.045 })); k.put({ at: [0, -0.13, 0], slot: 'trim' }, () => k.cyl(0.11, 0.13, 0.07, { n: 10 }))
    for (let i = 0; i < 4; i += 1) k.put({ at: [-0.085 + i * 0.057, 0.14, 0.03], slot: 'metal' }, () => { k.box(0.05, 0.12, 0.1, { b: 0.014 }); k.put({ at: [0, 0.075, 0.05], rot: [0.9, 0, 0] }, () => k.box(0.046, 0.1, 0.05, { b: 0.012 })) })
    k.put({ at: [0.14, 0.08, 0.09], rot: [0.5, 0, 0.4], slot: 'metal' }, () => k.box(0.055, 0.15, 0.06, { b: 0.014 })); if (glow) k.put({ at: [0, 0.03, -0.125], slot: 'glow' }, () => k.box(0.12, 0.05, 0.016, { b: 0.004 }))
  })
}

// ---------------------------------------------------------------- shared armour parts
/** Domed shoulder armour with a rolled rim and a Legion mark. side: -1 right, 1 left. */
function pauldron(k, side, at, r, { mark, turn = 0, tilt = 0.86, sz = 1.12, flat = 0.84, slot = 'armour', studs = 0, sergeant } = {}) {
  k.put({ at, rot: [0, 0, -side * tilt], scale: [1, flat, 1] }, () => {
    const p = [], n = 7, end = 1.92, rim = 1.62
    for (let i = 0; i <= n; i += 1) { const a = rim * (1 - i / n); p.push([Math.sin(a) * r, Math.cos(a) * r]) }
    k.put({ slot }, () => k.lathe(p, 18, { sz, crease: 60 }))
    const band = [[Math.sin(end) * r * 0.86, Math.cos(end) * r], [Math.sin(end) * r * 1.02, Math.cos(end) * r, 1], [Math.sin(1.77) * r * 1.085, Math.cos(1.77) * r], [Math.sin(rim) * r * 1.075, Math.cos(rim) * r, 1], [Math.sin(rim - 0.1) * r, Math.cos(rim - 0.1) * r, 1]]
    k.put({ slot: 'trim' }, () => k.lathe(band, 18, { sz, crease: 38 }))
    k.put({ slot: 'rubber' }, () => k.lathe([[0, Math.cos(end) * r + 0.012], [Math.sin(end) * r * 0.9, Math.cos(end) * r + 0.004]].map(([a, b]) => [a, b]).reverse(), 12, { sz }))
    if (mark) k.fine(() => k.put({ slot: 'trim' }, () => { for (const shape of EMBLEMS[mark] || []) k.onDome(shape, r * 0.62, r, { lift: 0.007, sz, turn }) }))
    if (studs) k.fine(() => { for (let i = 0; i < studs; i += 1) { const a = i / studs * 6.283; k.put({ at: [Math.sin(a) * Math.sin(1.35) * r, Math.cos(1.35) * r, Math.cos(a) * Math.sin(1.35) * r * sz], slot: 'metal' }, () => k.ball(0.018, { n: 5, m: 3 })) } })
    if (sergeant) k.fine(() => k.put({ at: [0, r * 0.98, 0], slot: 'bone' }, () => k.box(0.05, 0.012, r * 1.3, { b: 0.004 })))
  })
}
function helmet(k, at, s, { crest, stern } = {}) {
  k.put({ at, scale: s, bone: 'head' }, () => {
    k.put({ slot: 'armour' }, () => { k.ball(0.13, { n: 16, m: 9, from: 0.22, sy: 1.12, sz: 1.14 }); k.put({ at: [0, -0.045, 0.075] }, () => k.box(0.17, 0.12, 0.15, { b: 0.035, bottom: [0.78, 0.86] })); k.put({ at: [0, 0.052, 0.108], rot: [0.25, 0, 0] }, () => k.box(0.2, 0.035, 0.09, { b: 0.014 })) })
    k.put({ at: [0, 0.014, 0.137], slot: 'visor' }, () => k.box(0.165, 0.028, 0.034, { b: 0.008 }))
    k.put({ at: [0, -0.066, 0.142], slot: 'rubber' }, () => k.box(0.1, 0.07, 0.04, { b: 0.01 }))
    k.fine(() => { for (let i = -2; i <= 2; i += 1) k.put({ at: [i * 0.019, -0.066, 0.163], slot: 'metal' }, () => k.box(0.009, 0.06, 0.014, { b: 0.003 })) })
    for (const x of [-1, 1]) k.put({ at: [x * 0.128, -0.02, 0.0], rot: [0, 0, 1.57], slot: 'metal' }, () => k.cyl(0.045, 0.045, 0.04, { n: 9 }))
    k.put({ at: [0, 0.13, -0.02], slot: stern ? 'trim' : 'armour' }, () => k.box(0.03, 0.05, 0.24, { b: 0.01 }))
    if (crest) for (let i = 0; i < 9; i += 1) { const a = (i - 4) * 0.24; k.put({ at: [Math.sin(a) * 0.15, 0.03 + Math.cos(a) * 0.15, -0.02], rot: [0, 0, -a], slot: 'accent' }, () => k.box(0.036, 0.11, 0.06, { b: 0.01, top: [0.7, 1.4] })) }
  })
}
function backpack(k, z, s = 1) {
  k.put({ at: [0, 1.16, z], scale: s }, () => {
    k.put({ slot: 'armour' }, () => { k.box(0.34, 0.32, 0.17, { b: 0.045, top: [1.06, 1] }); k.put({ at: [0, 0.16, 0.01] }, () => k.box(0.46, 0.13, 0.17, { b: 0.045 })) })
    k.put({ at: [0, -0.02, -0.09], slot: 'metal' }, () => k.box(0.17, 0.18, 0.05, { b: 0.016 })); k.fine(() => { for (let i = -1; i <= 1; i += 1) k.put({ at: [0, -0.02 + i * 0.052, -0.118], slot: 'rubber' }, () => k.box(0.12, 0.022, 0.012, { b: 0.004 })) })
    for (const x of [-1, 1]) k.put({ at: [x * 0.225, 0.19, -0.02], rot: [-0.35, 0, x * -0.2] }, () => { k.put({ slot: 'metal' }, () => k.ball(0.096, { n: 11, m: 7 })); k.put({ at: [0, 0.06, -0.03], slot: 'rubber' }, () => k.cyl(0.052, 0.046, 0.08, { n: 9 })) })
  })
}

// ---------------------------------------------------------------- power armour
function leg(k, side, hip, knee, foot, { slot = 'armour', hazard }) {
  const ankle = [foot[0], foot[1] + 0.12, foot[2] - 0.02]
  k.put({ bone: side < 0 ? 'legR' : 'legL' }, () => {
    k.between(hip, knee, (q, len) => { q.put({ slot: 'rubber' }, () => q.cyl(0.085, 0.075, len, { n: 9 })); q.put({ slot, at: [0, -0.01, 0.005] }, () => q.box(0.19, len * 0.8, 0.215, { b: 0.05, top: [0.86, 0.84] })); q.fine(() => { for (const t of [-0.22, 0, 0.22]) q.put({ slot, at: [0, len * t, 0.006] }, () => q.box(0.19 * (0.945 - t * 0.17) + 0.014, 0.058, 0.215 * (0.94 - t * 0.2) + 0.014, { b: 0.014 })) }) })
    k.between(knee, ankle, (q, len) => { q.put({ slot }, () => q.lathe([[0, -len / 2 - 0.03], [0.088, -len / 2 - 0.02, 1], [0.108, -len / 2 + 0.05], [0.13, len * 0.05], [0.128, len * 0.3], [0.138, len / 2 - 0.02], [0.13, len / 2 + 0.015, 1], [0, len / 2 + 0.015]], 12, { sz: 1.12, crease: 50 })); q.fine(() => q.put({ slot: 'trim', at: [0, len * 0.42, 0] }, () => q.ring(0.136, 0.01, { n: 12, k: 4 }))) })
    k.put({ at: [knee[0], knee[1] + 0.01, knee[2] + 0.075], slot: hazard ? 'hazard' : slot }, () => k.box(0.165, 0.17, 0.09, { b: 0.034, top: [0.86, 1], bottom: [0.7, 0.8] }))
    k.put({ at: [foot[0], foot[1] + 0.05, foot[2] + 0.045], rot: [0, side * 0.22, 0], slot }, () => { k.box(0.19, 0.1, 0.34, { b: 0.032, top: [0.82, 0.72], lean: [0, -0.03] }); k.fine(() => k.put({ at: [0, -0.038, 0.02], slot: 'rubber' }, () => k.box(0.2, 0.03, 0.35, { b: 0.008 }))) })
  })
}
function arm(k, side, shoulder, elbow, hand, { slot = 'armour', bone, gauntlet = 'casing' } = {}) {
  k.put({ bone: bone || (side < 0 ? 'right' : 'left') }, () => {
    k.between(shoulder, elbow, (q, len) => { q.put({ slot: 'rubber' }, () => q.cyl(0.07, 0.066, len + 0.04, { n: 8 })); q.put({ slot, at: [0, -0.015, 0] }, () => q.cyl(0.092, 0.084, len * 0.62, { n: 10, b: 0.02 })) })
    k.put({ at: elbow, slot }, () => k.ball(0.08, { n: 9, m: 6 }))
    k.between(elbow, hand, (q, len) => { q.put({ slot, at: [0, -0.01, 0] }, () => q.lathe([[0, -len / 2], [0.07, -len / 2, 1], [0.1, -len * 0.12], [0.092, len * 0.36], [0.1, len * 0.42, 1], [0.074, len * 0.47, 1], [0, len * 0.47]], 10, { crease: 45 })) })
    if (gauntlet) k.put({ at: hand, slot: gauntlet }, () => k.box(0.105, 0.105, 0.115, { b: 0.028 }))
  })
}
/** Cloth hanging from the shoulders, folded and swept back. */
function cloak(k, width, topY, bottomY, z, slot = 'accent') {
  const cols = 11, rows = 6, verts = [], faces = [], back = []
  for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= cols; i += 1) { const u = i / cols * 2 - 1, v = j / rows, w = width * (0.62 + v * 0.5); verts.push([u * w, topY + (bottomY - topY) * v + Math.abs(u) * 0.05 * v, z - v * v * 0.3 - (1 - u * u) * 0.07 + Math.sin(i * 1.9 + v * 1.4) * 0.045 * (0.3 + v)]) }
  const W = cols + 1, o = verts.length
  verts.push(...verts.map(([x, y, q]) => [x, y, q + 0.022]))
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) { const a = j * W + i; faces.push([a, a + 1, a + W + 1, a + W]); back.push([o + a, o + a + W, o + a + W + 1, o + a + 1]) }
  k.put({ slot }, () => k.add(verts, faces, faces.map((_, i) => (i >= (rows - 1) * cols ? 0.5 : 0)), 60)); k.put({ slot: 'leather' }, () => k.add(verts, back, [], 60))
}

function marine(k, spec, out) {
  const { arms, rules, legion, pose, seed } = spec, prof = PROFILES[spec.profile], sub = prof.sub || [], officer = sub.includes('Command'), serg = sub.includes('Sergeant'), iw = legion.emblem === 'ironmask'
  const y = BASE_TOP, at = (x, h, z) => [x, h + y, z]
  const melee = arms.map(id => EDGED[id] || (id === 'powerFist' ? 'fist' : null)).find(Boolean), guns = arms.map(id => LOOKS[id]).filter(Boolean), main = guns.find(g => g !== 'pistol') || (melee ? null : 'pistol'), shield = spec.shield
  const heavy = HEAVY.has(main), stance = heavy ? 1.18 : 1
  // Legs: three stances so a squad does not look stamped out.
  const stances = [{ r: [-0.17, 0.06], l: [0.18, -0.05], kr: 0.14, kl: 0.07 }, { r: [-0.2, -0.13], l: [0.16, 0.2], kr: 0.02, kl: 0.22 }, { r: [-0.15, 0.2], l: [0.21, -0.14], kr: 0.22, kl: 0.0 }], st = stances[pose % 3], hipY = 0.76
  leg(k, -1, at(-0.1, hipY, 0), at((-0.1 + st.r[0] * stance) / 2 - 0.02, 0.43, st.kr), at(st.r[0] * stance, 0, st.r[1]), { hazard: iw }); leg(k, 1, at(0.1, hipY, 0), at((0.1 + st.l[0] * stance) / 2 + 0.02, 0.43, st.kl), at(st.l[0] * stance, 0, st.l[1]), {})
  // Hips and belt.
  k.put({ at: at(0, 0.79, 0) }, () => {
    k.put({ slot: 'armour' }, () => k.box(0.32, 0.17, 0.25, { b: 0.05, bottom: [0.7, 0.8] })); k.put({ at: [0, 0.085, 0], slot: 'leather' }, () => k.box(0.36, 0.062, 0.29, { b: 0.018 })); k.put({ at: [0, 0.085, 0.146], slot: 'trim' }, () => k.box(0.1, 0.07, 0.024, { b: 0.012 }))
    k.fine(() => { for (const x of [-0.13, 0.13]) k.put({ at: [x, 0.03, 0.13], slot: 'leather' }, () => k.box(0.075, 0.095, 0.06, { b: 0.014 })); k.put({ at: [-0.19, 0.02, -0.05], slot: 'casing' }, () => k.box(0.05, 0.16, 0.1, { b: 0.014 })); for (const x of [0.19, 0.205]) k.put({ at: [x - 0.005, 0.03, 0.02 - (x - 0.19) * 4], slot: 'metal' }, () => k.ball(0.034, { n: 7, m: 5 })) })
    if (officer || rules.vexilla) for (const x of [-0.075, 0.075]) k.put({ at: [x, -0.13, 0.125], rot: [-0.09, 0, 0], slot: officer ? 'accent' : 'bone' }, () => k.box(0.1, 0.32, 0.018, { b: 0.006, bottom: [1.15, 1] }))
  })
  k.put({ at: at(0, 0.93, 0), slot: 'rubber' }, () => { for (const [h, r] of [[-0.03, 0.15], [0.015, 0.152], [0.06, 0.16]]) k.put({ at: [0, h, 0] }, () => k.cyl(r, r, 0.04, { n: 12, b: 0.012 })) })
  // Chest.
  k.put({ at: at(0, 1.1, 0.0) }, () => {
    k.put({ slot: 'armour' }, () => { k.box(0.46, 0.31, 0.33, { b: 0.075, bottom: [0.76, 0.8] }); k.put({ at: [0, -0.13, 0.012] }, () => k.box(0.345, 0.055, 0.29, { b: 0.02 })) })
    k.put({ at: [0, 0.16, 0], slot: 'armour' }, () => k.ring(0.145, 0.035, { n: 14 })); k.put({ at: [0, 0.16, 0], slot: 'rubber' }, () => k.cyl(0.12, 0.09, 0.08, { n: 10 }))
    k.fine(() => k.put({ at: [0, 0.035, 0.172], slot: 'trim' }, () => { for (const s of [-1, 1]) k.put({ scale: [s, 1, 1] }, () => k.ext([[0.018, -0.035], [0.075, -0.05], [0.09, -0.018], [0.15, -0.02], [0.155, 0.012], [0.19, 0.03], [0.185, 0.062], [0.07, 0.05], [0.018, 0.02]], 0.018, 0.005)); k.put({ rot: [0, 0, 0.785] }, () => k.box(0.05, 0.05, 0.03, { b: 0.01 })) }))
    if (officer) { k.put({ at: [0, 0.035, 0.196], slot: 'accent' }, () => k.ball(0.022, { n: 7, m: 5 })); for (const s of [-1, 1]) k.put({ at: [s * 0.17, -0.06, 0.165], slot: 'bone' }, () => k.box(0.05, 0.15, 0.012, { b: 0.004 })) }
  })
  backpack(k, -0.25, officer ? 1.08 : 1)
  helmet(k, at(0, 1.405, 0.02), 1, { crest: (serg || officer) && !rules.vexilla, stern: officer })
  const mark = legion.emblem, padR = 0.205
  pauldron(k, 1, at(0.335, 1.185, 0), padR, { mark, turn: 1.57, sergeant: serg })
  pauldron(k, -1, at(-0.335, 1.185, 0), padR, { slot: serg || officer ? 'accent' : 'armour', turn: 1.57, studs: spec.profile.startsWith('veteran') ? 9 : 0 })
  const sr = at(-0.31, 1.15, 0), sl = at(0.31, 1.15, 0)
  out.twoHand = 0; out.pivot = { right: sr, left: sl, head: at(0, 1.3, 0), legR: at(-0.1, hipY, 0), legL: at(0.1, hipY, 0), body: at(0, 0.8, 0) }
  const hold = (hand, dir, bone, fn) => { const yaw = Math.atan2(dir[0], dir[2]), pitch = -Math.asin(dir[1] / Math.hypot(...dir)); k.put({ at: hand, bone }, () => k.put({ rot: [0, yaw, 0] }, () => k.put({ rot: [pitch, 0, 0] }, () => fn()))) }
  const muzzle = (hand, dir, len) => { const l = Math.hypot(...dir); out.muzzle = hand.map((v, i) => v + dir[i] / l * len + (i === 1 ? 0.05 : 0)) }
  const wield = (side, hand, tilt) => { // one-handed melee weapon
    const bone = side < 0 ? 'right' : 'left', id = arms.find(a => EDGED[a] || a === 'powerFist')
    k.put({ at: hand, rot: tilt, bone }, () => { if (melee === 'fist') k.put({ rot: [-0.4, 0, 0] }, () => fist(k)); else BLADES[melee](k, id === 'heavyChainsword' ? 1.28 : id === 'paragonBlade' ? 1.12 : 1) })
  }
  if (rules.vexilla) {
    const hand = at(0.42, 0.98, 0.14); arm(k, 1, sl, at(0.44, 0.93, -0.03), hand)
    k.put({ at: hand, bone: 'left', rot: [-0.04, 0, -0.05] }, () => {
      k.put({ at: [0, 0.42, 0], slot: 'metal' }, () => k.cyl(0.02, 0.02, 2.5, { n: 7, b: 0.004 })); k.put({ at: [0, 1.62, 0], slot: 'trim' }, () => k.box(0.62, 0.045, 0.045, { b: 0.014 })); k.put({ at: [0, 1.75, 0], slot: 'trim' }, () => { for (const shape of EMBLEMS[mark]) k.put({ scale: 0.15 }, () => k.ext(shape, 0.24, 0.05)) })
      const cols = 8, rows = 7, verts = [], f1 = []
      for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= cols; i += 1) { const u = i / cols - 0.5, v = j / rows; verts.push([u * 0.56, 1.6 - v * 0.82 - (Math.abs(u) < 0.13 ? 0.06 * v : 0), 0.012 + Math.sin(i * 1.3 + v * 3) * 0.028 * v]) }
      const o = verts.length; verts.push(...verts.map(([x, h, z]) => [x, h, z - 0.016]))
      for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) { const a = j * (cols + 1) + i, b = a + cols + 1; f1.push([a, b, b + 1, a + 1], [o + a, o + a + 1, o + b + 1, o + b]) }
      k.put({ slot: 'accent' }, () => k.add(verts, f1, [], 60)); k.put({ at: [0, 1.22, 0.05], slot: 'bone' }, () => { for (const shape of EMBLEMS[mark]) k.put({ scale: 0.17 }, () => k.ext(shape, 0.12, 0.03)) })
    })
    const h2 = at(-0.27, 0.92, 0.24), d = [0.12, -0.12, 1]; arm(k, -1, sr, at(-0.42, 0.93, -0.04), h2); hold(h2, d, 'right', () => GUNS.bolter(k)); muzzle(h2, d, 0.5); out.rest = 0.3
  } else if (shield) {
    const hand = at(0.3, 0.95, 0.3); arm(k, 1, sl, at(0.42, 0.93, 0.06), hand)
    k.put({ at: at(0.2, 0.72, 0.42), rot: [0, 0.16, 0], bone: 'left' }, () => {
      const w = 0.34, h = 0.62, shape = [[-w, -h + 0.12], [-w + 0.1, -h], [w - 0.1, -h], [w, -h + 0.12], [w, h - 0.14], [w - 0.12, h], [-w + 0.26, h], [-w + 0.18, h - 0.13], [-w, h - 0.17]]
      k.put({ slot: 'armour' }, () => k.ext(shape, 0.06, 0.018)); k.put({ at: [0, 0, 0.034], slot: 'trim' }, () => k.ext(shape.map(([x, q]) => [x * 1.03, q * 1.02]), 0.03, 0.01)); k.put({ at: [0, 0, 0.055], slot: iw ? 'hazard' : 'armour2' }, () => k.ext(shape.map(([x, q]) => [x * 0.86, q * 0.9]), 0.024, 0.01))
      k.put({ at: [0.02, 0.1, 0.075], slot: 'trim' }, () => { for (const s of EMBLEMS[mark]) k.put({ scale: 0.2 }, () => k.ext(s, 0.1, 0.03)) }); k.put({ at: [0, 0.44, 0.078], slot: 'visor' }, () => k.box(0.2, 0.034, 0.016, { b: 0.005 }))
    })
    const h2 = at(-0.25, 1.06, 0.2); arm(k, -1, sr, at(-0.43, 0.96, -0.05), h2)
    if (melee) { wield(-1, h2, [0.35, 0, -0.1]); out.melee = 1 } else { const d = [0.06, 0, 1]; hold(h2, d, 'right', () => GUNS.bolter(k)); muzzle(h2, d, 0.5) }
    out.rest = 0
  } else if (heavy) {
    const shoulderHeld = main === 'missile', h1 = shoulderHeld ? at(-0.24, 1.32, 0.16) : at(-0.24, 0.82, 0.08), h2 = shoulderHeld ? at(-0.1, 1.2, 0.36) : at(0.1, 0.95, 0.4), d = [0.08, 0, 1]
    arm(k, -1, sr, shoulderHeld ? at(-0.46, 1.08, 0.12) : at(-0.44, 0.92, -0.08), h1); arm(k, 1, sl, at(0.38, 0.94, 0.22), h2, { bone: 'right' })
    hold(h1, d, 'right', () => { const len = GUNS[main](k); muzzle(h1, d, len) })
    if (main === 'heavybolter' || main === 'autocannon') k.fine(() => k.put({ slot: 'trim', bone: 'right' }, () => k.tube([at(-0.08, 0.86, 0.2), at(0.08, 0.72, 0.08), at(0.2, 0.86, -0.12), at(0.14, 1.02, -0.24)], 0.035, 5))); else if (!shoulderHeld) k.put({ slot: 'rubber', bone: 'right' }, () => k.tube([at(-0.22, 0.9, -0.1), at(-0.3, 0.86, -0.22), at(-0.16, 1.05, -0.32)], 0.026, 5))
    out.rest = shoulderHeld ? 0 : 0.12; out.pivot.right = at(-0.1, 1.05, 0); out.kick = 1.5
  } else if (melee) {
    const raised = pose % 3 === 1, handR = raised ? at(-0.42, 1.28, 0.2) : at(-0.42, 0.88, 0.26)
    arm(k, -1, sr, raised ? at(-0.52, 1.04, 0.08) : at(-0.46, 0.92, 0.0), handR, { gauntlet: melee === 'fist' ? null : 'casing' }); wield(-1, handR, raised ? [0.25, 0, 0.18] : [0.85, 0, 0.1])
    const gun = main || 'pistol', hl = at(0.33, 0.96, 0.3), d = [-0.1, -0.06, 1]; arm(k, 1, sl, at(0.44, 0.92, 0.02), hl); hold(hl, d, 'left', () => { const len = GUNS[gun](k); muzzle(hl, d, len) })
    out.melee = 1; out.rest = 0
  } else {
    const aim = pose % 3 === 1, h1 = aim ? at(-0.17, 1.13, 0.17) : at(-0.2, 0.98, 0.18), h2 = aim ? at(-0.02, 1.13, 0.4) : at(0.05, 1.0, 0.4), d = aim ? [0.12, 0, 1] : [0.22, 0.02, 1]
    arm(k, -1, sr, at(-0.45, aim ? 0.98 : 0.93, -0.02), h1); arm(k, 1, sl, at(0.36, 0.92, 0.2), h2, { bone: 'right' })
    hold(h1, d, 'right', () => { const len = GUNS[main](k); muzzle(h1, d, len); if (arms.includes('bayonet')) k.put({ at: [0, 0.015, 0.5], rot: [Math.PI / 2, 0, 0], slot: 'blade' }, () => k.ext([[-0.028, -0.06], [0.028, -0.06], [0.026, 0.17], [0, 0.25], [-0.026, 0.17]], 0.016, 0.007)) })
    out.rest = aim ? 0.1 : 0.34; out.pivot.right = at(0, 1.1, 0)
  }
  if (rules.nuncio) k.put({ at: at(-0.1, 1.42, -0.32) }, () => { k.put({ slot: 'casing' }, () => k.box(0.22, 0.2, 0.12, { b: 0.024 })); k.put({ at: [0.08, 0.34, 0], slot: 'metal' }, () => k.cyl(0.009, 0.006, 0.62, { n: 5 })); k.put({ at: [-0.03, 0.02, -0.065], slot: 'glow' }, () => k.box(0.08, 0.03, 0.012, { b: 0.003 })) })
  if (spec.profile === 'apothecary') k.put({ at: at(0, 1.42, -0.27) }, () => { k.put({ slot: 'metal' }, () => k.box(0.3, 0.12, 0.14, { b: 0.03 })); for (const x of [-0.09, 0, 0.09]) k.put({ at: [x, 0.1, 0], slot: 'accent' }, () => k.cyl(0.03, 0.03, 0.12, { n: 8 })) })
  if (officer) cloak(k, spec.profile === 'praetor' ? 0.42 : 0.36, y + 1.3, y + 0.16, -0.39)
  out.height = 1.75; void seed
}

// ---------------------------------------------------------------- Saturnine plate
function saturnine(k, spec, out) {
  const y = BASE_TOP, at = (x, h, z) => [x, h + y, z], { arms, legion, pose } = spec, lord = spec.profile === 'saturninePraetor', serg = spec.profile === 'saturnineSergeant', iw = legion.emblem === 'ironmask', mark = legion.emblem, S = lord ? 1.06 : 1
  k.put({ scale: S }, () => {
    const shift = pose % 2 ? 0.1 : -0.06
    for (const side of [-1, 1]) {
      const x = side * 0.36, z = side < 0 ? 0.08 + shift : -0.02 - shift, knee = at(side * 0.4, 0.56, z + 0.16), hip = at(side * 0.24, 0.92, 0), foot = at(x * 1.12, 0, z)
      k.put({ bone: side < 0 ? 'legR' : 'legL' }, () => {
        k.between(hip, knee, (q, len) => { q.put({ slot: 'rubber' }, () => q.cyl(0.17, 0.15, len + 0.08, { n: 10 })); q.put({ slot: 'armour', at: [0, 0.01, 0.02] }, () => q.box(0.4, len * 0.92, 0.42, { b: 0.1, top: [0.9, 0.9] })) })
        k.put({ at: at(side * 0.4, 0.3, z + 0.03) }, () => {
          k.put({ slot: 'armour' }, () => k.lathe([[0, -0.2], [0.27, -0.2], [0.3, -0.16, 1], [0.27, 0.02], [0.235, 0.17], [0.2, 0.22, 1], [0, 0.22]], 14, { sz: 1.16, crease: 48 })); k.put({ at: [0, -0.13, 0], slot: 'trim' }, () => k.lathe([[0.29, -0.05], [0.318, -0.04, 1], [0.314, 0.03], [0.285, 0.045, 1]], 14, { sz: 1.16, crease: 40 }))
          k.put({ at: [0, 0.03, 0.29], slot: 'trim' }, () => k.box(0.1, 0.26, 0.04, { b: 0.014, bottom: [1.5, 1] }))
        })
        k.put({ at: [knee[0], knee[1] + 0.02, knee[2] + 0.12], slot: iw && side < 0 ? 'hazard' : 'armour' }, () => { k.ball(0.17, { n: 12, m: 7, sz: 0.72 }); k.put({ at: [0, 0, 0.11], slot: 'trim' }, () => k.box(0.09, 0.09, 0.05, { b: 0.02 })) })
        k.put({ at: [foot[0], foot[1] + 0.07, foot[2] + 0.12], slot: 'armour' }, () => { k.box(0.44, 0.14, 0.56, { b: 0.05, top: [0.84, 0.78], lean: [0, -0.05] }); for (const i of [-1, 0, 1]) k.put({ at: [i * 0.13, -0.02, 0.27], slot: 'metal' }, () => k.box(0.1, 0.09, 0.1, { b: 0.022 })) })
      })
    }
    k.put({ at: at(0, 0.94, 0) }, () => { k.put({ slot: 'rubber' }, () => k.cyl(0.32, 0.36, 0.22, { n: 14 })); k.put({ at: [0, -0.08, 0.05], slot: 'armour' }, () => k.box(0.42, 0.26, 0.5, { b: 0.08, bottom: [0.6, 0.8] })); k.put({ at: [0, -0.02, 0.31], slot: 'trim' }, () => k.box(0.2, 0.16, 0.05, { b: 0.03 })) })
    // The carapace: one great rounded shell with the helm sunk into it.
    k.put({ at: at(0, 1.42, -0.02) }, () => {
      k.put({ slot: 'armour' }, () => k.lathe([[0, -0.4], [0.36, -0.4], [0.42, -0.36, 1], [0.54, -0.16], [0.6, 0.06], [0.57, 0.26], [0.45, 0.44], [0.24, 0.55], [0, 0.58]], 22, { sx: 1.06, sz: 0.86, crease: 50 }))
      k.put({ at: [0, -0.35, 0], slot: 'trim' }, () => k.lathe([[0.4, -0.04], [0.44, -0.03, 1], [0.455, 0.05], [0.42, 0.065, 1]], 22, { sx: 1.06, sz: 0.88, crease: 40 }))
      k.put({ at: [0, 0.2, 0.36], rot: [0.16, 0, 0], slot: 'rubber' }, () => k.box(0.42, 0.36, 0.26, { b: 0.08 })); k.put({ at: [0, 0.2, 0.42], rot: [Math.PI / 2 + 0.16, 0, 0], slot: 'trim' }, () => k.ring(0.24, 0.045, { n: 18 }))
      k.fine(() => k.put({ at: [0, -0.18, 0.475], rot: [-0.24, 0, 0], slot: 'trim' }, () => { for (const s of [-1, 1]) k.put({ scale: [s * 1.45, 1.45, 1] }, () => k.ext([[-0.002, -0.035], [0.075, -0.05], [0.09, -0.018], [0.15, -0.02], [0.155, 0.012], [0.19, 0.03], [0.185, 0.062], [0.07, 0.05], [-0.002, 0.03]], 0.03, 0.007)); k.put({ rot: [0, 0, 0.785] }, () => k.box(0.08, 0.08, 0.05, { b: 0.014 })) }))
      k.put({ at: [0, 0.2, -0.46] }, () => { k.put({ slot: 'armour' }, () => k.box(0.74, 0.6, 0.3, { b: 0.1, top: [0.8, 0.8] })); for (const s of [-1, 1]) { k.put({ at: [s * 0.27, 0.36, -0.02], rot: [-0.25, 0, s * -0.1], slot: 'metal' }, () => k.cyl(0.13, 0.11, 0.34, { n: 12, b: 0.03 })); k.put({ at: [s * 0.29, 0.53, -0.06], rot: [-0.25, 0, s * -0.1], slot: 'rubber' }, () => k.cyl(0.085, 0.085, 0.04, { n: 10 })) } k.put({ at: [0, -0.06, -0.17], slot: 'glow' }, () => k.box(0.28, 0.1, 0.03, { b: 0.01 })); k.fine(() => { for (let i = -1; i <= 1; i += 1) k.put({ at: [i * 0.09, -0.06, -0.185], slot: 'metal' }, () => k.box(0.024, 0.13, 0.03, { b: 0.006 })) }) })
    })
    helmet(k, at(0, 1.65, 0.38), 1.12, { crest: lord || serg, stern: true })
    for (const side of [-1, 1]) pauldron(k, side, at(side * 0.64, 1.6, -0.02), 0.42, { mark: side > 0 ? mark : null, turn: 1.57, tilt: 0.72, sz: 1.1, slot: lord && side < 0 ? 'accent' : 'armour', studs: side < 0 ? 12 : 0 })
    const sr = at(-0.62, 1.42, 0), sl = at(0.62, 1.42, 0)
    out.pivot = { right: sr, left: sl, head: at(0, 1.6, 0.36), legR: at(-0.26, 0.92, 0), legL: at(0.26, 0.92, 0), body: at(0, 0.95, 0) }
    const big = (side, elbow, hand) => k.put({ bone: side < 0 ? 'right' : 'left' }, () => { k.between(side < 0 ? sr : sl, elbow, (q, len) => { q.put({ slot: 'rubber' }, () => q.cyl(0.14, 0.13, len + 0.1, { n: 10 })) }); k.put({ at: elbow, slot: 'armour' }, () => k.ball(0.19, { n: 12, m: 7 })); k.between(elbow, hand, (q, len) => { q.put({ slot: 'armour' }, () => q.lathe([[0, -len / 2], [0.17, -len / 2, 1], [0.22, -len * 0.1], [0.2, len * 0.4], [0.23, len * 0.46, 1], [0.2, len / 2, 1], [0, len / 2]], 12, { crease: 45 })) }) })
    if (lord) {
      const h = at(-0.78, 1.12, 0.42); big(-1, at(-0.8, 1.08, 0.04), h); k.put({ at: h, rot: [0.3, 0, 0.1], bone: 'right' }, () => { k.put({ slot: 'casing' }, () => k.box(0.2, 0.2, 0.2, { b: 0.05 })); BLADES[arms.includes('concussionHammer') ? 'hammer' : 'axe'](k, 1.6) })
      out.melee = 1; cloak(k, 0.62, y + 1.86, y + 0.2, -0.66)
    } else {
      const h = at(-0.76, 1.1, 0.34); big(-1, at(-0.8, 1.12, -0.02), h)
      k.put({ at: h, bone: 'right' }, () => {
        if (arms.includes('twinHeavyDisintegrator')) { k.put({ at: [0, 0.02, 0.12], slot: 'casing' }, () => k.box(0.34, 0.34, 0.42, { b: 0.06 })); for (const x of [-0.09, 0.09]) { for (const q of [-0.06, 0.1]) k.put({ at: [x, q, 0.5], slot: 'metal' }, () => k.box(0.12, 0.045, 0.44, { b: 0.012 })); k.put({ at: [x, 0.02, 0.48], rot: [Math.PI / 2, 0, 0], slot: 'glow' }, () => k.cyl(0.04, 0.04, 0.38, { n: 8 })) } k.put({ at: [0, 0.22, 0.04], slot: 'glow' }, () => k.ball(0.09, { n: 10, m: 7 })) } else { k.put({ at: [0, 0.02, 0.1], slot: 'casing' }, () => k.box(0.36, 0.36, 0.38, { b: 0.07 })); k.put({ at: [0, 0.02, 0.46], rot: [Math.PI / 2, 0, 0], slot: 'casing' }, () => k.cyl(0.15, 0.17, 0.42, { n: 14, b: 0.03 })); k.put({ at: [0, 0.02, 0] }, () => coil(k, 0.32, 0.165, 4, 0.085)); k.put({ at: [0, 0.02, 0.68], rot: [Math.PI / 2, 0, 0], slot: 'metal' }, () => k.ring(0.14, 0.04, { n: 14 })); k.put({ at: [0, 0.02, 0.66], slot: 'glow' }, () => k.ball(0.1, { n: 10, m: 6 })) }
      })
      out.muzzle = [h[0], h[1] + 0.02, h[2] + 0.72]
    }
    const hl = at(0.8, 1.02, 0.36); big(1, at(0.84, 1.1, 0.0), hl); k.put({ at: [hl[0], hl[1] - 0.02, hl[2] + 0.06], rot: [1.35, 0, 0], bone: 'left' }, () => fist(k, 1.75))
    if (lord) { k.put({ at: [hl[0], hl[1] + 0.24, hl[2] - 0.05], bone: 'left', scale: 1.15 }, () => { GUNS.plasma(k) }); out.muzzle = [hl[0], hl[1] + 0.3, hl[2] + 0.55] }
  })
  if (S !== 1) { for (const key of Object.keys(out.pivot)) out.pivot[key] = out.pivot[key].map(v => v * S); out.muzzle = out.muzzle.map(v => v * S) }
  out.rest = 0; out.height = 2.35 * S; out.heavy = 1; out.kick = 1.4
}

// ---------------------------------------------------------------- dreadnoughts and platforms
function dreadLeg(k, side, { hip, spread, h, s, z }) {
  const y = BASE_TOP, knee = [side * spread * 1.02, y + h * 0.52, z + 0.2 * s], foot = [side * spread * 1.1, y, z]
  k.put({ bone: side < 0 ? 'legR' : 'legL' }, () => {
    k.put({ at: hip, slot: 'metal' }, () => k.put({ rot: [0, 0, 1.57] }, () => k.cyl(0.2 * s, 0.2 * s, 0.3 * s, { n: 12, b: 0.03 })))
    k.between(hip, knee, (q, len) => { q.put({ slot: 'metal' }, () => q.cyl(0.13 * s, 0.12 * s, len, { n: 9 })); q.put({ slot: 'armour', at: [0, 0, 0.03] }, () => q.box(0.42 * s, len * 0.82, 0.44 * s, { b: 0.07 * s, top: [0.86, 0.9] })) })
    k.put({ at: [knee[0], knee[1], knee[2] + 0.12 * s], slot: 'armour' }, () => { k.box(0.38 * s, 0.36 * s, 0.24 * s, { b: 0.08 * s }); k.put({ at: [0, 0, 0.12 * s], slot: 'trim' }, () => k.box(0.18 * s, 0.18 * s, 0.05, { b: 0.03 })) })
    k.between(knee, [foot[0], y + 0.26 * s, foot[2]], (q, len) => { q.put({ slot: 'metal' }, () => { for (const x of [-0.13, 0.13]) q.put({ at: [x * s, 0, -0.14 * s] }, () => q.cyl(0.05 * s, 0.05 * s, len, { n: 7 })) }); q.put({ slot: 'armour', at: [0, 0.02, 0.02] }, () => q.box(0.4 * s, len * 0.94, 0.4 * s, { b: 0.08 * s, top: [1.25, 1.25] })) })
    k.put({ at: [foot[0], y + 0.12 * s, foot[2] + 0.04 * s] }, () => { k.put({ slot: 'armour' }, () => k.box(0.6 * s, 0.24 * s, 0.62 * s, { b: 0.07 * s, top: [0.72, 0.72] })); for (const [x, q, r] of [[-0.2, 0.36, -0.2], [0.02, 0.42, 0], [0.24, 0.36, 0.2]]) k.put({ at: [x * s, -0.04 * s, q * s], rot: [0, r, 0], slot: 'metal' }, () => k.box(0.17 * s, 0.15 * s, 0.32 * s, { b: 0.035 * s, top: [0.8, 0.7] })); k.put({ at: [0, -0.04 * s, -0.36 * s], slot: 'metal' }, () => k.box(0.24 * s, 0.14 * s, 0.24 * s, { b: 0.03 })) })
  })
}
function dreadArm(k, side, at, weapon, s, out) {
  const bone = side < 0 ? 'right' : 'left', [x, y, z] = at
  k.put({ bone }, () => {
    k.put({ at, slot: 'metal' }, () => k.ball(0.24 * s, { n: 12, m: 7 })); const e = [x + side * 0.1 * s, y - 0.42 * s, z + 0.04]
    k.between(at, e, (q, len) => q.put({ slot: 'metal' }, () => q.cyl(0.15 * s, 0.15 * s, len, { n: 9 })))
    k.put({ at: [e[0], e[1], e[2] + 0.12 * s] }, () => {
      const cannon = (body, fn) => { k.put({ slot: 'armour' }, () => k.box(0.5 * s, 0.5 * s, 0.66 * s, { b: 0.09 * s })); k.put({ at: [0, 0.27 * s, 0], slot: 'trim' }, () => k.box(0.3 * s, 0.05 * s, 0.5 * s, { b: 0.02 })); fn(0.33 * s); void body }
      const end = len => { out.muzzles[side < 0 ? 'right' : 'left'] = [e[0], e[1], e[2] + len] }
      if (weapon === 'disintegratorCannon') { cannon(0, z0 => { for (const q of [-0.13, 0.13]) k.put({ at: [0, q * s, z0 + 0.44 * s], slot: 'metal' }, () => k.box(0.3 * s, 0.09 * s, 0.96 * s, { b: 0.026 * s, top: [0.9, 1] })); k.put({ at: [0, 0, z0 + 0.4 * s], rot: [1.57, 0, 0], slot: 'glow' }, () => k.cyl(0.085 * s, 0.085 * s, 0.84 * s, { n: 10 })); for (let i = 0; i < 3; i += 1) k.put({ at: [0, 0, z0 + (0.14 + i * 0.3) * s], slot: 'trim' }, () => k.box(0.36 * s, 0.42 * s, 0.06 * s, { b: 0.02 })); k.put({ at: [0, 0.32 * s, -0.12 * s], slot: 'glow' }, () => k.ball(0.14 * s, { n: 11, m: 7 })) }); end(1.36 * s) } else if (weapon === 'heavyPlasmaBombard') { cannon(0, z0 => { k.put({ at: [0, 0, z0 + 0.36 * s], rot: [1.57, 0, 0], slot: 'casing' }, () => k.cyl(0.24 * s, 0.27 * s, 0.74 * s, { n: 16, b: 0.04 })); coil(k, z0 + 0.12 * s, 0.265 * s, 5, 0.125 * s); k.put({ at: [0, 0, z0 + 0.75 * s], rot: [1.57, 0, 0], slot: 'trim' }, () => k.ring(0.22 * s, 0.065 * s, { n: 16 })); k.put({ at: [0, 0, z0 + 0.68 * s], slot: 'glow' }, () => k.ball(0.16 * s, { n: 12, m: 7 })); for (const q of [-1, 1]) k.put({ at: [q * 0.2 * s, 0.24 * s, -0.12 * s], rot: [1.57, 0, 0], slot: 'glow' }, () => k.cyl(0.06 * s, 0.06 * s, 0.4 * s, { n: 8 })) }); end(1.16 * s) } else if (weapon === 'gravisFist') { k.put({ at: [0, 0, 0.06], slot: 'armour' }, () => k.box(0.46 * s, 0.44 * s, 0.5 * s, { b: 0.09 * s })); k.put({ at: [0, -0.02, 0.44 * s], rot: [1.57, 0, 0] }, () => fist(k, 2.2 * s)); k.put({ at: [0, -0.24 * s, 0.2 * s], slot: 'casing' }, () => k.box(0.2 * s, 0.14 * s, 0.4 * s, { b: 0.03 })); for (const q of [-0.05, 0.05]) barrel(k, q * s, -0.24 * s, 0.4 * s, 0.03 * s, 0.2 * s); end(0.66 * s) } else { cannon(0, z0 => { k.put({ at: [0, 0, z0 + 0.4 * s], bone: weapon === 'kheres' ? 'spin' : bone }, () => { for (let i = 0; i < 6; i += 1) { const a = i / 6 * 6.283; barrel(k, Math.cos(a) * 0.12 * s, Math.sin(a) * 0.12 * s, -0.4 * s, 0.045 * s, 0.86 * s, 'metal', weapon !== 'kheres') } for (const q of [-0.1, 0.34]) k.put({ at: [0, 0, q * s], rot: [1.57, 0, 0], slot: 'casing' }, () => k.cyl(0.185 * s, 0.185 * s, 0.07 * s, { n: 14 })) }); if (weapon === 'kheres') { out.pivot.spin = [e[0], e[1], e[2]] } k.put({ at: [0, -0.34 * s, -0.04], slot: 'metal' }, () => k.box(0.32 * s, 0.24 * s, 0.42 * s, { b: 0.05 })) }); end(1.2 * s) }
    })
  })
}
function dreadnought(k, spec, out) {
  const big = spec.profile === 'saturnineDreadnought', { arms, legion } = spec, y = BASE_TOP, mark = legion.emblem, iw = mark === 'ironmask'
  const s = big ? 1.5 : 1.12, h = big ? 1.9 : 1.5, spread = big ? 0.86 : 0.52, hipY = y + h, hipX = big ? 0.52 : 0.34
  out.pivot = { legR: [-hipX, hipY, 0], legL: [hipX, hipY, 0], body: [0, hipY, 0], spin: [0, 0, 0] }; out.muzzles = {}
  dreadLeg(k, -1, { hip: [-hipX, hipY, 0], spread, h, s, z: 0.24 }); dreadLeg(k, 1, { hip: [hipX, hipY, 0], spread, h, s, z: -0.18 })
  k.put({ at: [0, hipY, 0] }, () => { k.put({ slot: 'metal' }, () => k.box(0.72 * s, 0.34 * s, 0.6 * s, { b: 0.07 * s })); k.put({ at: [0, -0.02, 0.32 * s], slot: 'armour' }, () => k.box(0.36 * s, 0.42 * s, 0.14 * s, { b: 0.05 * s, bottom: [0.6, 0.8] })); k.put({ at: [0, 0.24 * s, 0], slot: 'rubber' }, () => k.cyl(0.34 * s, 0.36 * s, 0.2 * s, { n: 16 })) })
  if (big) {
    const c = hipY + 1.2
    k.put({ at: [0, c, 0] }, () => {
      k.put({ slot: 'armour' }, () => k.lathe([[0, -0.84], [0.72, -0.84], [0.84, -0.76, 1], [1.02, -0.34], [1.1, 0.08], [1.04, 0.44], [0.84, 0.78], [0.46, 0.98], [0, 1.03]], 28, { sx: 1.08, sz: 0.86, crease: 50 })); k.put({ at: [0, -0.74, 0], slot: 'trim' }, () => k.lathe([[0.8, -0.08], [0.9, -0.05, 1], [0.95, 0.12], [0.88, 0.15, 1]], 28, { sx: 1.08, sz: 0.88, crease: 40 })); k.put({ at: [0, 0.36, 0], slot: 'trim' }, () => k.lathe([[1.05, -0.03], [1.09, 0], [1.05, 0.04]], 28, { sx: 1.08, sz: 0.88 }))
      k.put({ at: [0, 0.44, 0.7], rot: [0.12, 0, 0], slot: 'rubber' }, () => k.box(0.66, 0.6, 0.4, { b: 0.12 })); k.put({ at: [0, 0.44, 0.86], rot: [Math.PI / 2 + 0.12, 0, 0], slot: 'trim' }, () => k.ring(0.37, 0.07, { n: 22 }))
      k.fine(() => k.put({ at: [0, -0.16, 0.945], rot: [-0.08, 0, 0], slot: 'trim' }, () => { for (const shape of EMBLEMS[mark]) k.put({ scale: [0.34, 0.34, 1] }, () => k.ext(shape, 0.06, 0.02)) }))
      for (const q of [-1, 1]) k.put({ at: [q * 0.46, -0.46, 0.78], rot: [Math.PI / 2, 0, 0] }, () => { k.put({ slot: 'casing' }, () => k.cyl(0.14, 0.16, 0.3, { n: 12, b: 0.03 })); k.put({ at: [0, 0.16, 0], slot: 'glow' }, () => k.cyl(0.085, 0.085, 0.03, { n: 10 })) })
      k.put({ at: [0, 0.2, -0.92] }, () => { k.put({ slot: 'armour' }, () => k.box(1.3, 1.1, 0.5, { b: 0.14, top: [0.8, 0.8] })); for (const q of [-1, 0, 1]) { k.put({ at: [q * 0.4, 0.72, -0.04], rot: [-0.2, 0, q * -0.1], slot: 'metal' }, () => k.cyl(0.2, 0.17, 0.6, { n: 14, b: 0.04 })); k.put({ at: [q * 0.43, 1.02, -0.1], rot: [-0.2, 0, q * -0.1], slot: 'rubber' }, () => k.cyl(0.13, 0.13, 0.05, { n: 10 })) } k.put({ at: [0, -0.1, -0.27], slot: 'glow' }, () => k.box(0.6, 0.2, 0.04, { b: 0.014 })); k.fine(() => { for (let i = -2; i <= 2; i += 1) k.put({ at: [i * 0.12, -0.1, -0.29], slot: 'metal' }, () => k.box(0.035, 0.24, 0.04, { b: 0.008 })) }) })
    })
    helmet(k, [0, c + 0.46, 0.86], 1.7, { stern: true })
    for (const side of [-1, 1]) pauldron(k, side, [side * 1.2, c + 0.34, 0], 0.78, { mark: side > 0 ? mark : null, turn: 1.57, tilt: 0.66, sz: 1.12, slot: side < 0 && iw ? 'hazard' : 'armour', studs: 14 })
    const guns = arms.filter(id => ['disintegratorCannon', 'heavyPlasmaBombard'].includes(id))
    out.pivot.right = [-1.32, c + 0.02, 0]; out.pivot.left = [1.32, c + 0.02, 0]; out.pivot.head = [0, c + 0.4, 0.8]
    dreadArm(k, -1, out.pivot.right, guns[0], s, out); dreadArm(k, 1, out.pivot.left, guns[1], s, out)
    out.height = 4.4
  } else {
    const c = hipY + 0.78
    k.put({ at: [0, c, 0] }, () => {
      k.put({ slot: 'armour' }, () => { k.lathe([[0, -0.5], [0.4, -0.5], [0.48, -0.44, 1], [0.62, -0.12], [0.64, 0.16], [0.52, 0.44], [0.3, 0.56], [0, 0.58]], 22, { sx: 1.08, sz: 0.88, crease: 50 }) }); k.put({ at: [0, -0.4, 0], slot: 'trim' }, () => k.lathe([[0.46, -0.05], [0.52, -0.03, 1], [0.55, 0.08], [0.5, 0.1, 1]], 22, { sx: 1.08, sz: 0.9, crease: 40 }))
      k.put({ at: [0, 0.02, 0.555], rot: [-0.06, 0, 0], slot: 'trim' }, () => { for (const shape of EMBLEMS[mark]) k.put({ scale: 0.24 }, () => k.ext(shape, 0.14, 0.04)) }); k.put({ at: [0, 0.38, 0.32], slot: 'rubber' }, () => k.box(0.4, 0.24, 0.32, { b: 0.07 }))
      k.put({ at: [0, 0.12, -0.6] }, () => { k.put({ slot: 'armour' }, () => k.box(0.8, 0.7, 0.32, { b: 0.09 })); for (const q of [-1, 1]) { k.put({ at: [q * 0.28, 0.46, 0], rot: [-0.2, 0, q * -0.1], slot: 'metal' }, () => k.cyl(0.13, 0.11, 0.4, { n: 12, b: 0.03 })); k.put({ at: [q * 0.3, 0.66, -0.04], rot: [-0.2, 0, q * -0.1], slot: 'rubber' }, () => k.cyl(0.08, 0.08, 0.04, { n: 9 })) } })
    })
    helmet(k, [0, c + 0.58, 0.3], 1.5, { stern: true })
    for (const side of [-1, 1]) pauldron(k, side, [side * 0.72, c + 0.28, 0], 0.46, { mark: side > 0 ? mark : null, turn: 1.57, tilt: 0.7, slot: side < 0 ? (iw ? 'hazard' : 'accent') : 'armour', studs: 10 })
    out.pivot.right = [-0.8, c + 0.06, 0]; out.pivot.left = [0.8, c + 0.06, 0]; out.pivot.head = [0, c + 0.5, 0.26]
    dreadArm(k, -1, out.pivot.right, arms.includes('gravisBoltCannon') ? 'gravisBoltCannon' : 'kheres', s, out); dreadArm(k, 1, out.pivot.left, 'gravisFist', s, out); out.melee = 1; out.swingLeft = 1
    out.height = 3.3
  }
  out.rest = 0; out.heavy = 2; out.kick = 1.6; out.muzzle = out.muzzles.right || out.muzzles.left
}
function platform(k, spec, out) {
  const y = BASE_TOP, mark = spec.legion.emblem
  for (let i = 0; i < 4; i += 1) { const a = Math.PI / 4 + i * Math.PI / 2, c = Math.sin(a), s = Math.cos(a), knee = [c * 1.05, y + 0.86, s * 1.05], foot = [c * 1.5, y + 0.05, s * 1.5]; k.put({ slot: 'metal' }, () => k.tube([[c * 0.4, y + 0.62, s * 0.4], knee, foot], [0.1, 0.12, 0.07], 8)); k.put({ at: knee, slot: 'armour' }, () => k.ball(0.18, { n: 10, m: 6 })); k.between(knee, foot, (q, len) => q.put({ slot: 'armour', at: [0, -0.06, 0] }, () => q.box(0.2, len * 0.62, 0.2, { b: 0.05, top: [0.7, 0.7] }))); k.put({ at: foot, slot: 'metal' }, () => k.cyl(0.24, 0.17, 0.1, { n: 8, b: 0.03 })) }
  k.put({ at: [0, y + 0.66, 0] }, () => { k.put({ slot: 'metal' }, () => k.cyl(0.5, 0.42, 0.24, { n: 16, b: 0.04 })); k.put({ at: [0, 0.18, 0], slot: 'trim' }, () => k.cyl(0.4, 0.4, 0.1, { n: 16 })) })
  out.pivot = { right: [0, y + 1.32, 0], left: [0, y + 1.32, 0], head: [0, y + 1.3, 0], legR: [0, 0, 0], legL: [0, 0, 0], body: [0, y + 0.9, 0] }
  k.put({ bone: 'right' }, () => k.put({ at: [0, y + 1.32, 0] }, () => {
    k.put({ slot: 'armour' }, () => k.box(0.86, 0.6, 0.9, { b: 0.12, top: [0.8, 0.86] })); k.put({ at: [0, 0.04, 0.5] }, () => { k.put({ slot: 'armour' }, () => k.ext([[-0.86, -0.42], [-0.5, -0.62], [0.5, -0.62], [0.86, -0.42], [0.8, 0.44], [0.52, 0.72], [-0.52, 0.72], [-0.8, 0.44]], 0.09, 0.03)); k.put({ at: [0, 0, 0.05], slot: 'trim' }, () => { for (const x of [-1, 1]) k.put({ at: [x * 0.68, 0.02, 0] }, () => k.box(0.06, 0.8, 0.05, { b: 0.014 })) }) })
    for (const x of [-0.26, 0.26]) for (const q of [-0.16, 0.16]) { barrel(k, x, q, 0.5, 0.062, 1.5); k.put({ at: [x, q, 0.74], rot: [1.57, 0, 0], slot: 'casing' }, () => k.cyl(0.11, 0.1, 0.5, { n: 12, b: 0.02 })); for (let i = 0; i < 3; i += 1) k.put({ at: [x, q, 1.1 + i * 0.16], rot: [1.57, 0, 0], slot: 'glow' }, () => k.ring(0.07, 0.014, { n: 9, k: 4 })) }
    k.put({ at: [0, 0.36, -0.1], slot: 'casing' }, () => k.box(0.4, 0.18, 0.5, { b: 0.04 })); k.put({ at: [0, 0.4, 0.2], slot: 'visor' }, () => k.box(0.24, 0.07, 0.06, { b: 0.014 })); for (const x of [-1, 1]) k.put({ at: [x * 0.56, 0, -0.16], rot: [0, 0, 1.57], slot: 'metal' }, () => k.cyl(0.26, 0.26, 0.22, { n: 14, b: 0.03 }))
    k.put({ at: [0, 0.06, -0.47], rot: [0, Math.PI, 0], slot: 'trim' }, () => { for (const shape of EMBLEMS[mark]) k.put({ scale: 0.2 }, () => k.ext(shape, 0.14, 0.04)) })
  }))
  out.muzzle = [0, y + 1.32, 2.0]; out.rest = 0; out.heavy = 2; out.kick = 1.2; out.height = 2.2; out.still = 1
}

const SCULPT = { saturnine, saturnineSergeant: saturnine, saturninePraetor: saturnine, saturnineDreadnought: dreadnought, contemptor: dreadnought, araknae: platform }
/** Which look a model needs. Models with the same key share one geometry. */
export function miniKey(model, legion, pose) {
  const shown = model.arms.filter(id => LOOKS[id] || EDGED[id] || id === 'powerFist' || id === 'bayonet' || SCULPT[model.profile])
  return [legion.id, model.profile, shown.join('+'), model.rules?.vexilla ? 'v' : model.rules?.nuncio ? 'n' : '', pose].join('|')
}
export function buildMini(model, legion, pose, detail = 1) {
  const profile = PROFILES[model.profile], k = new Kit(detail), out = { rest: 0, kick: 1, melee: 0, heavy: 0, muzzle: [0, 1, 0.6], still: 0 }, seed = pose * 3.7 + model.profile.length + 1
  base(k, profile.base, seed)
  const sculpt = SCULPT[model.profile] || marine
  sculpt(k, { profile: model.profile, arms: model.arms, rules: model.rules || {}, legion, pose, seed, shield: model.profile.startsWith('breacher') }, out)
  const size = profile.base
  out.geometry = k.build({ cell: size > 1.5 ? 0.13 : size > 0.9 ? 0.08 : 0.052, strength: detail ? 1 : 0.8 })
  out.triangles = k.pos.length / 9
  return out
}
export { lerp }
