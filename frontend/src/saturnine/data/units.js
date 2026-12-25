/**
 * Unit profiles and options. Points and characteristics follow the Legiones Astartes list (third edition).
 * A unit is `leader` + `troops`; `options` are the choices offered in the armoury. Each option choice may
 * change weapons for the leader, for everyone, or for a number of models ("special").
 */
const marine = { M: 7, WS: 4, BS: 4, S: 4, T: 4, W: 1, I: 4, A: 1, LD: 7, CL: 7, WP: 7, IN: 7, SV: 3, INV: 0 }
const mm = value => value / 25.4 / 2
export const BASE = { r32: mm(32), r50: mm(50), r60: mm(60), r100: mm(100), platform: 1.9 }

export const PROFILES = {
  legionary: { ...marine, name: 'Legionary', base: BASE.r32, height: 1.75 },
  sergeant: { ...marine, LD: 8, name: 'Sergeant', base: BASE.r32, height: 1.75, sub: ['Sergeant'] },
  despoiler: { ...marine, A: 2, name: 'Despoiler', base: BASE.r32, height: 1.75 },
  despoilerSergeant: { ...marine, A: 2, LD: 8, name: 'Despoiler Sergeant', base: BASE.r32, height: 1.75, sub: ['Sergeant'] },
  veteran: { ...marine, BS: 5, W: 2, A: 2, LD: 8, CL: 8, name: 'Veteran', base: BASE.r32, height: 1.75 },
  veteranSergeant: { ...marine, BS: 5, W: 2, A: 2, LD: 8, CL: 8, name: 'Veteran Sergeant', base: BASE.r32, height: 1.75, sub: ['Sergeant'] },
  breacher: { ...marine, INV: 5, name: 'Breacher', base: BASE.r32, height: 1.75, sub: ['Heavy'] },
  breacherSergeant: { ...marine, LD: 8, INV: 5, name: 'Breacher Sergeant', base: BASE.r32, height: 1.75, sub: ['Sergeant', 'Heavy'] },
  apothecary: { ...marine, W: 2, A: 2, IN: 8, name: 'Apothecary', base: BASE.r32, height: 1.75, sub: ['Specialist'], rules: { medic: 4, narthecium: 1 } },
  centurion: { ...marine, WS: 5, BS: 5, W: 3, I: 5, A: 4, LD: 9, CL: 8, WP: 8, IN: 8, SV: 2, INV: 5, name: 'Centurion', base: BASE.r32, height: 1.85, sub: ['Command'] },
  praetor: { ...marine, WS: 6, BS: 5, W: 4, I: 5, A: 5, LD: 10, CL: 9, WP: 9, IN: 9, SV: 2, INV: 4, name: 'Praetor', base: BASE.r32, height: 1.9, sub: ['Command'] },
  saturnine: { M: 5, WS: 4, BS: 4, S: 4, T: 6, W: 3, I: 3, A: 2, LD: 8, CL: 8, WP: 7, IN: 7, SV: 2, INV: 4, name: 'Saturnine Terminator', base: BASE.r50, height: 2.35,
    sub: ['Heavy'], rules: { explodes: 6, implacable: 1, slow: 1, diffraction: 1 } },
  saturnineSergeant: { M: 5, WS: 4, BS: 4, S: 4, T: 6, W: 3, I: 3, A: 2, LD: 8, CL: 8, WP: 7, IN: 7, SV: 2, INV: 4, name: 'Saturnine Sergeant', base: BASE.r50, height: 2.35,
    sub: ['Sergeant', 'Heavy'], rules: { explodes: 6, implacable: 1, slow: 1, diffraction: 1 } },
  saturninePraetor: { M: 5, WS: 6, BS: 5, S: 4, T: 6, W: 6, I: 4, A: 4, LD: 10, CL: 9, WP: 9, IN: 9, SV: 2, INV: 4, name: 'Saturnine Praetor', base: BASE.r50, height: 2.5,
    sub: ['Command', 'Heavy'], rules: { implacable: 1, slow: 1, diffraction: 1 } },
  saturnineDreadnought: { M: 6, WS: 4, BS: 4, S: 8, T: 8, W: 8, I: 3, A: 2, LD: 12, CL: 10, WP: 7, IN: 5, SV: 2, INV: 4, name: 'Saturnine Dreadnought', base: BASE.r100, height: 4.4,
    walker: true, sub: ['Heavy'], rules: { explodes: 4, diffraction: 1, smokescreen: 1 } },
  contemptor: { M: 8, WS: 4, BS: 4, S: 7, T: 7, W: 6, I: 4, A: 4, LD: 12, CL: 10, WP: 7, IN: 5, SV: 2, INV: 5, name: 'Contemptor Dreadnought', base: BASE.r60, height: 3.3,
    walker: true, sub: [], rules: { explodes: 5, implacable: 1, smokescreen: 1 } },
  araknae: { M: 0, WS: 1, BS: 4, S: 0, T: 0, W: 5, I: 0, A: 0, LD: 12, CL: 12, WP: 0, IN: 0, SV: 0, INV: 5, name: 'Araknae Platform', base: BASE.platform, height: 2.2,
    vehicle: true, armour: [12, 12, 12], sub: [], rules: { explodes: 4, emplacement: 1, pavise: 3 } },
}

const grenades = ['krakGrenades']
export const UNITS = {
  tacticalSquad: { name: 'Tactical Squad', role: 'Troops', icon: 'tactical', leader: 'sergeant', troops: 'legionary', min: 10, max: 20, step: 5, points: 100, perModel: 10,
    arms: ['bolter', 'boltPistol', ...grenades], rules: { fury: 1, line: 2 },
    options: [
      { id: 'bayonets', name: 'Bayonets', toggle: true, points: 1, each: true, adds: 'bayonet' },
      { id: 'sergeant', name: 'Sergeant', for: 'leader', slot: 'boltPistol', choices: [
        { id: 'boltPistol', name: 'Bolt pistol', points: 0 }, { id: 'powerSword', name: 'Power sword', points: 10 }, { id: 'powerFist', name: 'Power fist', points: 15 }] },
      { id: 'vexilla', name: 'Legion vexilla', toggle: true, points: 10, rule: 'vexilla' }, { id: 'nuncio', name: 'Nuncio-vox', toggle: true, points: 10, rule: 'nuncio' }],
    blurb: 'The line of the Legion. Holds ground better than anything else on the field.' },
  despoilerSquad: { name: 'Despoiler Squad', role: 'Troops', icon: 'despoiler', leader: 'despoilerSergeant', troops: 'despoiler', min: 10, max: 20, step: 5, points: 100, perModel: 10,
    arms: ['boltPistol', 'chainsword', ...grenades], rules: { line: 2 },
    options: [
      { id: 'sergeant', name: 'Sergeant', for: 'leader', slot: 'chainsword', choices: [
        { id: 'chainsword', name: 'Chainsword', points: 0 }, { id: 'powerAxe', name: 'Power axe', points: 10 }, { id: 'powerFist', name: 'Power fist', points: 15 }] },
      { id: 'heavy', name: 'One in five', for: 'fifth', slot: 'chainsword', choices: [
        { id: 'chainsword', name: 'Chainswords', points: 0 }, { id: 'heavyChainsword', name: 'Heavy chainswords', points: 5 }, { id: 'powerSword', name: 'Power swords', points: 10 }] },
      { id: 'vexilla', name: 'Legion vexilla', toggle: true, points: 10, rule: 'vexilla' }],
    blurb: 'Close assault infantry. Weak at range and dangerous on the charge.' },
  breacherSquad: { name: 'Breacher Squad', role: 'Troops', icon: 'breacher', leader: 'breacherSergeant', troops: 'breacher', min: 10, max: 20, step: 5, points: 140, perModel: 12,
    arms: ['bolter', 'boltPistol', ...grenades], rules: { line: 1, shield: 1 },
    options: [
      { id: 'sergeant', name: 'Sergeant', for: 'leader', slot: 'bolter', choices: [
        { id: 'bolter', name: 'Bolter', points: 0 }, { id: 'powerMaul', name: 'Power maul', points: 10 }, { id: 'thunderHammer', name: 'Thunder hammer', points: 15 }] },
      { id: 'vexilla', name: 'Legion vexilla', toggle: true, points: 10, rule: 'vexilla' }],
    blurb: 'Boarding shields give a 5+ save that nothing pierces. Slow to break and slow to move.' },
  veteranSquad: { name: 'Veteran Squad', role: 'Elites', icon: 'veteran', leader: 'veteranSergeant', troops: 'veteran', min: 5, max: 10, step: 5, points: 85, perModel: 15,
    arms: ['bolter', 'boltPistol', ...grenades], rules: { line: 1 },
    options: [
      { id: 'main', name: 'Squad weapon', for: 'all', slot: 'bolter', choices: [
        { id: 'bolter', name: 'Bolters', points: 0 }, { id: 'disintegratorRifle', name: 'Disintegrator rifles', points: 5, each: true }, { id: 'volkiteCharger', name: 'Volkite chargers', points: 2, each: true }] },
      { id: 'special', name: 'One in five', for: 'fifth', slot: 'bolter', choices: [
        { id: '', name: 'Same as squad', points: 0 }, { id: 'heavyDisintegrator', name: 'Heavy disintegrator', points: 15 }, { id: 'disintegratorBlaster', name: 'Disintegrator blaster', points: 10 }] },
      { id: 'sergeant', name: 'Sergeant', for: 'leader', slot: 'boltPistol', choices: [
        { id: 'boltPistol', name: 'Bolt pistol', points: 0 }, { id: 'disintegratorPistol', name: 'Disintegrator pistol', points: 5 }, { id: 'powerSword', name: 'Power sword', points: 10 }, { id: 'thunderHammer', name: 'Thunder hammer', points: 15 }] }],
    blurb: 'Two wounds each and a steady eye. Disintegrators kill heavy armour and sometimes their owners.' },
  supportSquad: { name: 'Tactical Support Squad', short: 'Support Squad', role: 'Support', icon: 'support', leader: 'sergeant', troops: 'legionary', min: 5, max: 10, step: 5, points: 40, perModel: 8,
    arms: ['flamer', 'boltPistol', ...grenades], rules: {},
    options: [{ id: 'main', name: 'Squad weapon', for: 'all', slot: 'flamer', choices: [
      { id: 'flamer', name: 'Flamers', points: 5, each: true }, { id: 'plasmaGun', name: 'Plasma guns', points: 10, each: true },
      { id: 'meltagun', name: 'Meltaguns', points: 15, each: true }, { id: 'volkiteCaliver', name: 'Volkite calivers', points: 10, each: true }, { id: 'rotorCannon', name: 'Rotor cannons', points: 10, each: true }] }],
    blurb: 'One special weapon per man. Pick a job for them and do not ask for a second.' },
  heavySquad: { name: 'Heavy Support Squad', short: 'Heavy Squad', role: 'Support', icon: 'heavy', leader: 'sergeant', troops: 'legionary', min: 5, max: 10, step: 5, points: 50, perModel: 10,
    arms: ['heavyBolter', 'boltPistol', ...grenades], rules: { supportUnit: 1 },
    options: [{ id: 'main', name: 'Squad weapon', for: 'all', slot: 'heavyBolter', choices: [
      { id: 'heavyBolter', name: 'Heavy bolters', points: 10, each: true }, { id: 'autocannon', name: 'Autocannons', points: 20, each: true }, { id: 'missileLauncher', name: 'Missile launchers', points: 15, each: true },
      { id: 'volkiteCulverin', name: 'Volkite culverins', points: 15, each: true }, { id: 'lascannon', name: 'Lascannons', points: 25, each: true }, { id: 'multiMelta', name: 'Multi-meltas', points: 25, each: true }] }],
    blurb: 'Long-range fire. Far better when it has not moved.' },
  saturnineTerminators: { name: 'Saturnine Terminators', short: 'Saturnine Squad', role: 'Heavy Assault', icon: 'saturnine', leader: 'saturnineSergeant', troops: 'saturnine', min: 3, max: 6, step: 1, points: 200, perModel: 60,
    arms: ['plasmaBombard', 'disruptionFist'], rules: { firingProtocols: 2 },
    options: [{ id: 'main', name: 'Right arm', for: 'all', slot: 'plasmaBombard', choices: [
      { id: 'plasmaBombard', name: 'Plasma bombard', points: 0 }, { id: 'twinHeavyDisintegrator', name: 'Twin heavy disintegrator', points: 10, each: true }] }],
    blurb: 'Walking fortresses. Three wounds, toughness 6, and a fist that ends arguments.' },
  saturnineDreadnought: { name: 'Saturnine Dreadnought', role: 'War-Engine', icon: 'dreadnought', leader: 'saturnineDreadnought', troops: null, min: 1, max: 1, points: 340, perModel: 0,
    arms: ['disintegratorCannon', 'heavyPlasmaBombard', 'photonicIncinerator', 'photonicIncinerator'], rules: {},
    options: [
      { id: 'left', name: 'Left arm', for: 'leader', slot: 'heavyPlasmaBombard', choices: [
        { id: 'heavyPlasmaBombard', name: 'Heavy plasma bombard', points: 0 }, { id: 'disintegratorCannon', name: 'Second disintegrator cannon', points: 10 }] },
      { id: 'hull', name: 'Hull weapons', for: 'leader', slot: 'photonicIncinerator', all: true, choices: [
        { id: 'photonicIncinerator', name: 'Photonic incinerators', points: 0 }, { id: 'concussiveResonator', name: 'Concussive resonators', points: 10 }] }],
    blurb: 'The largest thing on the field that still thinks of itself as a man.' },
  contemptor: { name: 'Contemptor Dreadnought', short: 'Contemptor', role: 'War-Engine', icon: 'dreadnought', leader: 'contemptor', troops: null, min: 1, max: 1, points: 150, perModel: 0,
    arms: ['kheres', 'gravisFist', 'combiBolter'], rules: {},
    options: [{ id: 'right', name: 'Right arm', for: 'leader', slot: 'kheres', choices: [
      { id: 'kheres', name: 'Kheres assault cannon', points: 15 }, { id: 'gravisBoltCannon', name: 'Gravis bolt cannon', points: 0 }] }], fixedPoints: 5,
    blurb: 'Fast for its size, and as happy with its fist as with its gun.' },
  araknae: { name: 'Araknae Platform', vehicle: true, role: 'Support', icon: 'platform', leader: 'araknae', troops: null, min: 1, max: 1, points: 125, perModel: 0,
    arms: ['quadAccelerator'], rules: {}, options: [],
    blurb: 'Ten accelerator shots a turn at 48 inches. It cannot move, so place it well.' },
  centurion: { name: 'Centurion', role: 'Command', icon: 'command', leader: 'centurion', troops: null, min: 1, max: 1, points: 80, perModel: 0, character: true,
    arms: ['combiMelta', 'bolter', 'powerMaul', ...grenades], fixedPoints: 20, rules: { joins: 1 },
    options: [{ id: 'melee', name: 'Weapon', for: 'leader', slot: 'powerMaul', choices: [
      { id: 'powerMaul', name: 'Power maul', points: 0 }, { id: 'charnabalSabre', name: 'Charnabal sabre', points: -5 }, { id: 'powerFist', name: 'Power fist', points: 5 }, { id: 'thunderHammer', name: 'Thunder hammer', points: 5 }] }],
    blurb: 'A line officer. Joins a squad, steadies it, and answers challenges.' },
  praetor: { name: 'Praetor', role: 'High Command', icon: 'command', leader: 'praetor', troops: null, min: 1, max: 1, points: 120, perModel: 0, character: true,
    arms: ['bolter', 'paragonBlade', ...grenades], fixedPoints: 15, rules: { joins: 1, warlord: 1 }, options: [],
    blurb: 'Master of a company, and as good with a blade as anyone he is likely to meet.' },
  saturninePraetor: { name: 'Saturnine Praetor', role: 'High Command', icon: 'command', leader: 'saturninePraetor', troops: null, min: 1, max: 1, points: 200, perModel: 0, character: true,
    arms: ['plasmaBlaster', 'warAxe', 'disruptionFist'], fixedPoints: 10, rules: { joins: 1, warlord: 1 },
    options: [{ id: 'melee', name: 'Weapon', for: 'leader', slot: 'warAxe', choices: [
      { id: 'warAxe', name: 'Saturnine war axe', points: 0 }, { id: 'concussionHammer', name: 'Concussion hammer', points: 10 }] }],
    blurb: 'Six wounds of rank and ceramite. Losing him costs you more than a model.' },
  apothecary: { name: 'Apothecary', role: 'Command', icon: 'medic', leader: 'apothecary', troops: null, min: 1, max: 1, points: 30, perModel: 0, character: true,
    arms: ['boltPistol', 'chainsword', ...grenades], rules: { joins: 1 }, options: [],
    blurb: 'Can blunt wounds with a reaction, and keeps a shaken squad in the fight.' },
}
for (const [id, unit] of Object.entries(UNITS)) unit.id = id

const chosen = (unit, entry, option) => option.choices.find(choice => choice.id === entry.options?.[option.id]) || option.choices[0]

/** Points for one army entry: { unit, size, options }. */
export function pointsFor(entry) {
  const unit = UNITS[entry.unit]
  const size = entry.size || unit.min
  let points = unit.points + (unit.fixedPoints || 0) + (size - unit.min) * unit.perModel
  for (const option of unit.options) {
    if (option.toggle) { if (entry.options?.[option.id]) points += option.points * (option.each ? size : 1); continue }
    const choice = chosen(unit, entry, option)
    points += choice.points * (choice.each ? size : option.for === 'fifth' ? Math.floor(size / 5) : 1)
  }
  return points
}

/** The models an army entry puts on the table: [{ profile, arms, rules }]. */
export function modelsFor(entry) {
  const unit = UNITS[entry.unit]
  const size = Math.max(unit.min, Math.min(unit.max, entry.size || unit.min))
  const models = []
  for (let index = 0; index < size; index += 1) {
    const leader = index === 0
    let arms = [...unit.arms]
    const rules = {}
    for (const option of unit.options) {
      if (option.toggle) {
        if (!entry.options?.[option.id]) continue
        if (option.adds) arms.push(option.adds)
        else if (index === (option.id === 'vexilla' ? 1 : 2)) rules[option.rule] = 1
        continue
      }
      const choice = chosen(unit, entry, option)
      const applies = option.for === 'all' || (option.for === 'leader' && leader)
        || (option.for === 'fifth' && !leader && index >= size - Math.floor(size / 5))
      if (!applies || !choice.id) continue
      // A "one in five" weapon replaces whatever the squad option already put in that hand.
      const main = option.for === 'fifth' ? unit.options.find(item => item.for === 'all' && item.slot === option.slot) : null
      const held = main ? chosen(unit, entry, main).id || option.slot : option.slot
      arms = arms.map(id => (id === held || id === option.slot ? choice.id : id))
    }
    models.push({ profile: leader ? unit.leader : unit.troops, arms, rules })
  }
  return models
}
