/**
 * Weapon profiles. Ranged: r range (T = template), fp firepower, s strength, ap (0 = none), d damage.
 * Melee: im initiative modifier (number to add, 'I' = none), am attacks modifier, sm strength modifier
 * ('S' = none, number to add, {set} or {mult}). `rules` holds special rules by key; `traits` holds traits.
 * Profiles with two firing modes list them as `modes`; the second one risks Overload.
 */
const ranged = (name, r, fp, s, ap, d, rules = {}, traits = [], look = 'bolt') =>
  ({ name, kind: 'ranged', r, fp, s, ap, d, rules, traits, look })
const melee = (name, im, am, sm, ap, d, rules = {}, traits = [], look = 'blade') =>
  ({ name, kind: 'melee', im, am, sm, ap, d, rules, traits, look })
const plasma = (name, look, sustained, maximal) => ({ name, kind: 'ranged', look, modes: [
  { ...sustained, name: `${name}, sustained`, look, kind: 'ranged', traits: ['Plasma', ...(sustained.traits || [])] },
  { ...maximal, name: `${name}, maximal`, look, kind: 'ranged', traits: ['Plasma', ...(maximal.traits || [])] },
] })

export const WEAPONS = {
  // Bolt weapons
  bolter: ranged('Bolter', 24, 2, 4, 5, 1, {}, ['Bolt']),
  boltPistol: ranged('Bolt pistol', 12, 1, 4, 5, 1, { pistol: 1 }, ['Assault', 'Bolt']),
  combiBolter: ranged('Combi-bolter', 24, 4, 4, 5, 1, {}, ['Bolt']),
  heavyBolter: ranged('Heavy bolter', 36, 3, 5, 4, 1, { heavy: 'fp' }, ['Bolt'], 'heavybolt'),
  gravisBoltCannon: ranged('Gravis bolt cannon', 36, 6, 5, 4, 2, { heavy: 'fp' }, ['Bolt'], 'heavybolt'),
  // Flame
  handFlamer: ranged('Hand flamer', 'T', 1, 3, 0, 1, { template: 1, pistol: 1 }, ['Assault', 'Flame'], 'flame'),
  flamer: ranged('Flamer', 'T', 1, 4, 5, 1, { template: 1, panic: 1 }, ['Flame'], 'flame'),
  heavyFlamer: ranged('Heavy flamer', 'T', 1, 5, 4, 1, { template: 1, panic: 1 }, ['Flame'], 'flame'),
  photonicIncinerator: ranged('Photonic incinerator', 'T', 1, 6, 4, 1, { template: 1, panic: 2 }, ['Assault', 'Flame'], 'photonic'),
  concussiveResonator: ranged('Concussive resonator', 'T', 2, 6, 5, 1, { template: 1, overload: 1, stun: 2 }, ['Assault', 'Sonic'], 'sonic'),
  // Melta
  meltagun: ranged('Meltagun', 12, 1, 8, 2, 3, { melta: 6 }, ['Melta'], 'melta'),
  combiMelta: ranged('Combi-melta', 12, 1, 8, 2, 3, { melta: 6, limited: 1 }, ['Melta'], 'melta'),
  multiMelta: ranged('Multi-melta', 24, 1, 8, 2, 3, { heavy: 's', melta: 8 }, ['Melta'], 'melta'),
  // Plasma
  plasmaGun: plasma('Plasma gun', 'plasma',
    { r: 24, fp: 2, s: 6, ap: 4, d: 1, rules: { breaching: 6 } }, { r: 24, fp: 2, s: 7, ap: 4, d: 1, rules: { breaching: 5, overload: 1 } }),
  plasmaPistol: plasma('Plasma pistol', 'plasma',
    { r: 12, fp: 1, s: 6, ap: 4, d: 1, rules: { pistol: 1, breaching: 6 }, traits: ['Assault'] },
    { r: 12, fp: 1, s: 7, ap: 4, d: 1, rules: { pistol: 1, breaching: 5, overload: 1 }, traits: ['Assault'] }),
  plasmaBlaster: plasma('Plasma blaster', 'plasma',
    { r: 18, fp: 2, s: 7, ap: 4, d: 1, rules: { breaching: 6 } }, { r: 18, fp: 2, s: 8, ap: 4, d: 1, rules: { breaching: 5, overload: 1 } }),
  plasmaBombard: plasma('Plasma bombard', 'plasmaheavy',
    { r: 24, fp: 1, s: 6, ap: 4, d: 1, rules: { blast: 3, barrage: 1, breaching: 6 } },
    { r: 24, fp: 1, s: 7, ap: 4, d: 1, rules: { blast: 3, barrage: 1, breaching: 5, overload: 2 } }),
  heavyPlasmaBombard: plasma('Heavy plasma bombard', 'plasmaheavy',
    { r: 36, fp: 1, s: 7, ap: 4, d: 2, rules: { blast: 5, barrage: 1, breaching: 6 } },
    { r: 36, fp: 1, s: 8, ap: 4, d: 2, rules: { blast: 5, barrage: 1, breaching: 5, overload: 2 } }),
  // Disintegrators
  disintegratorPistol: ranged('Disintegrator pistol', 12, 1, 4, 3, 2, { pistol: 1, overload: 1 }, ['Assault', 'Disintegrator'], 'disintegrator'),
  disintegratorRifle: ranged('Disintegrator rifle', 24, 1, 4, 3, 2, { overload: 1 }, ['Disintegrator'], 'disintegrator'),
  disintegratorBlaster: ranged('Disintegrator blaster', 18, 1, 5, 2, 2, { overload: 1 }, ['Disintegrator'], 'disintegrator'),
  heavyDisintegrator: ranged('Heavy disintegrator', 24, 1, 6, 2, 2, { heavy: 'fp', overload: 1 }, ['Disintegrator'], 'disintegratorheavy'),
  twinHeavyDisintegrator: ranged('Twin heavy disintegrator', 24, 2, 7, 2, 2, { overload: 2 }, ['Disintegrator'], 'disintegratorheavy'),
  disintegratorCannon: ranged('Disintegrator cannon', 24, 2, 9, 2, 3, { overload: 2 }, ['Disintegrator'], 'disintegratorheavy'),
  // Volkite
  volkiteCharger: ranged('Volkite charger', 15, 2, 5, 5, 1, { deflagrate: 5 }, ['Assault', 'Volkite'], 'volkite'),
  volkiteCaliver: ranged('Volkite caliver', 30, 2, 6, 5, 1, { deflagrate: 6 }, ['Volkite'], 'volkite'),
  volkiteCulverin: ranged('Volkite culverin', 45, 3, 6, 5, 1, { heavy: 'fp', deflagrate: 6 }, ['Volkite'], 'volkite'),
  // Heavy weapons
  autocannon: ranged('Autocannon', 48, 2, 7, 4, 2, { breaching: 6, heavy: 'fp' }, ['Auto'], 'auto'),
  rotorCannon: ranged('Rotor cannon', 24, 3, 3, 0, 1, { heavy: 'fp', suppressive: 1 }, ['Auto'], 'auto'),
  quadAccelerator: ranged('Quad accelerator autocannon', 48, 10, 7, 4, 2, { breaching: 6, rapidTracking: 1 }, ['Auto'], 'accelerator'),
  kheres: ranged('Kheres assault cannon', 24, 5, 6, 4, 1, { breaching: 6, heavy: 'fp' }, ['Auto'], 'auto'),
  lascannon: ranged('Lascannon', 48, 1, 9, 2, 1, { heavy: 'd', armourbane: 1 }, ['Las'], 'las'),
  missileLauncher: { name: 'Missile launcher', kind: 'ranged', look: 'missile', modes: [
    ranged('Missile launcher, krak', 48, 1, 8, 3, 1, { heavy: 'd' }, ['Missile'], 'missile'),
    ranged('Missile launcher, frag', 48, 1, 4, 6, 1, { heavy: 's', blast: 3 }, ['Missile'], 'missile'),
  ] },

  // Melee
  fists: melee('Close combat', 0, 0, 0, 0, 1, {}, [], 'fist'),
  bayonet: melee('Bayonet', 0, 0, 0, 5, 1, {}, ['Bayonet']),
  chainsword: melee('Chainsword', 0, 0, 0, 5, 1, { shred: 6 }, ['Chain'], 'chain'),
  chainaxe: melee('Chainaxe', -1, 0, 1, 5, 1, { shred: 6 }, ['Chain'], 'chain'),
  heavyChainsword: melee('Heavy chainsword', -1, 0, 2, 4, 1, { shred: 6 }, ['Chain'], 'chain'),
  powerSword: melee('Power sword', 0, 0, 0, 3, 1, { breaching: 6 }, ['Power'], 'power'),
  powerAxe: melee('Power axe', -1, 0, 1, 3, 1, { breaching: 5 }, ['Power'], 'power'),
  powerMaul: melee('Power maul', -1, 0, 2, 3, 1, { breaching: 6 }, ['Power'], 'power'),
  powerFist: melee('Power fist', -3, 0, 4, 2, 2, {}, ['Power'], 'fist'),
  thunderHammer: melee('Thunder hammer', -2, 0, 3, 2, 2, {}, ['Power'], 'hammer'),
  charnabalSabre: melee('Charnabal sabre', 1, 0, 0, 0, 1, { breaching: 6, duellist: 1 }, ['Charnabal']),
  paragonBlade: melee('Paragon blade', 0, 0, 1, 2, 1, { critical: 6 }, [], 'power'),
  warAxe: melee('Saturnine war axe', 0, 0, 1, 2, 2, { reaping: 2 }, ['Power'], 'power'),
  disruptionFist: melee('Saturnine disruption fist', -2, 0, 2, 2, 3, {}, ['Power'], 'fist'),
  concussionHammer: melee('Saturnine concussion hammer', -3, 0, { mult: 2 }, 2, 3, { critical: 6 }, ['Power'], 'hammer'),
  gravisFist: melee('Gravis power fist', 0, 0, 3, 2, 3, {}, ['Power'], 'fist'),
  krakGrenades: melee('Krak grenades', -3, { set: 1 }, { set: 6 }, 4, 2, { detonation: 1 }),
  meltaBombs: melee('Melta bombs', -3, { set: 1 }, { set: 9 }, 2, 4, { armourbane: 1, detonation: 1 }),
}
for (const [id, weapon] of Object.entries(WEAPONS)) {
  weapon.id = id
  for (const [index, mode] of (weapon.modes || []).entries()) { mode.id = id; mode.mode = index }
}

/** The profile in use: a weapon's own, or one of its firing modes. */
export function profileOf(id, mode = 0) {
  const weapon = WEAPONS[id]
  return weapon.modes ? weapon.modes[Math.min(mode, weapon.modes.length - 1)] : weapon
}
export const TEMPLATE_RANGE = 8
export const rangeOf = profile => (profile.r === 'T' ? TEMPLATE_RANGE : profile.r)
