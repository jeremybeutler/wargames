// What the campaign's worlds, fleets and cards are called and how they look. The rules live on the server
// (VesperRules.java); the order of worlds, fleets, tactics and doctrines here must match it.

export const UNLIT = 0, VIGIL = 1, NEUTRAL = -1
export const SIDES = ['The Unlit', 'The Vigil']
export const SIDE_COLOR = ['#b06bff', '#ffcf73']
export const VESPER = 0
export const GATES = [1, 2, 3, 4]
export const DEPOTS = [1, 12, 20, 21]
export const ROUNDS = 14
export const LAMPS = 6
/** Nothing can attack Vesper through this round. */
export const VEIL_ROUNDS = 4

/**
 * Every world has its own recipe, so no two share a surface. land runs from lowland to peaks. sea is the water
 * line (0 none). bands makes a gas giant. crack is glowing fissures, city is night lights, crater is impact scars.
 */
export const WORLDS = [
  { name: 'Vesper', title: 'World of the beacon', lore: 'Six great lamps burn above its cities. Every star lane in the galaxy is steered by their light.',
    size: 2.5, land: ['#2b2f3d', '#4d5468', '#8a8794', '#e4dccb'], sea: 0.4, seas: ['#0b1730', '#23466b'], city: 0.95, cityColor: '#ffd58a', cloud: 0.36, cloudColor: '#f3ecff', air: '#b9b4ff', airs: 1, ice: 0.86, freq: 1.5, seed: 13 },
  { name: 'Anvil Reach', title: 'Shipyard world', lore: 'Half the hulls in this war were laid down here. The yards have never picked a side, only a price.',
    size: 1.65, land: ['#22282b', '#4a4f4e', '#8a5a3a', '#c98a55'], city: 0.6, cityColor: '#ff9440', cloud: 0.2, cloudColor: '#a89a8c', air: '#ffb37a', airs: 0.6, crater: 0.35, ice: 0.92, freq: 1.7, seed: 29, ring: 'iron' },
  { name: 'Hollowmere', title: 'The emptied world', lore: 'Miners took its core and left the shell. The heat that remains leaks out through the seams.',
    size: 1.45, land: ['#161a1f', '#2a3138', '#46505a', '#717d86'], crack: 0.95, crackColor: '#ff8a2a', crater: 0.5, air: '#ffa45a', airs: 0.35, freq: 1.6, seed: 37 },
  { name: 'Sorrel', title: 'Sea of dunes', lore: 'Its caravans navigate by Vesper, even now. If the lamps go out, no one here gets home.',
    size: 1.5, land: ['#8a4b2a', '#c0743c', '#e0a05a', '#f6d9a8'], cloud: 0.28, cloudColor: '#f0d2a8', air: '#ffc890', airs: 0.8, dune: 1, freq: 1.2, seed: 46 },
  { name: 'Rimewatch', title: 'Winter fastness', lore: 'The Lampwrights learn their trade in its ice. A lamp that can be kept lit here will burn anywhere.',
    size: 1.45, land: ['#56708c', '#93aec6', '#cfdfea', '#ffffff'], sea: 0.3, seas: ['#123047', '#3a7898'], ice: 0.3, cloud: 0.3, air: '#b4d8ff', airs: 1, rift: 0.8, freq: 1.8, seed: 53 },
  { name: 'Skerry', title: 'Storm cliffs', lore: 'Black rock, white water, and wind that never drops. Its pilots learn to fall before they learn to fly.',
    size: 1.3, land: ['#26312e', '#46584a', '#76876a', '#c9d2bf'], sea: 0.62, seas: ['#07202b', '#1a5560'], ice: 0.8, cloud: 0.62, air: '#93e0d0', airs: 1, ridge: 0.6, freq: 1.5, seed: 62 },
  { name: 'Goldacre', title: 'Breadbasket', lore: 'One harvest feeds forty worlds. The Concord went to war to keep the grain ships running.',
    size: 1.4, land: ['#5d6a26', '#a08a30', '#d9b64c', '#f4e6b0'], sea: 0.44, seas: ['#0c3a5e', '#2f86a8'], ice: 0.84, city: 0.22, cityColor: '#ffe0a0', cloud: 0.36, air: '#a8d8ff', airs: 1, freq: 1.6, seed: 79 },
  { name: "Pell's Drift", title: 'The wandering world', lore: 'It circles no star. The Swallowtails mapped its path and called it home.',
    size: 1.35, land: ['#3c3f66', '#6a6d9a', '#a5a4c8', '#e9e6f6'], crater: 0.45, dune: 0.5, cloud: 0.12, cloudColor: '#d8d4ff', air: '#9fb0ff', airs: 0.7, freq: 1.5, seed: 83, moons: 2 },
  { name: 'Carrowmoor', title: 'Seat of House Morrow', lore: 'Grey heath and older graves. The Marshal lost a daughter to a lane that Vesper had promised was safe.',
    size: 1.3, land: ['#2a2433', '#4c4359', '#7a6d84', '#b9abbf'], sea: 0.3, seas: ['#171428', '#3b3560'], cloud: 0.5, cloudColor: '#c5bcd2', air: '#b79ae0', airs: 0.8, freq: 1.9, seed: 97 },
  { name: 'Cutstone', title: 'The great quarry', lore: 'Whole mountain ranges have been shipped away in blocks. The Guild knows how any wall comes down.',
    size: 1.3, land: ['#5a4634', '#8f7355', '#c2a47c', '#ece0c6'], sea: 0.16, seas: ['#1d4a52', '#4a8a86'], cloud: 0.22, city: 0.2, cityColor: '#ffb060', air: '#e8d0b0', airs: 0.7, ridge: 1, freq: 2.2, seed: 109 },
  { name: 'Tallow', title: 'Salvage world', lore: 'Dead ships are brought here to be broken. The Harrow flies what it could not bear to scrap.',
    size: 1.25, land: ['#2e2226', '#5a3f42', '#8a6660', '#c79c8a'], crater: 1, cloud: 0.06, air: '#ff9ab0', airs: 0.3, freq: 1.4, seed: 113 },
  { name: 'Deepsong', title: 'Fathomless ocean', lore: 'Its choirs sing from cities on the sea floor. They have never needed a light from above.',
    size: 1.3, land: ['#0f4a4a', '#1f7068', '#58a08c', '#a8d0b8'], sea: 0.84, seas: ['#021a24', '#0b5a5e'], cloud: 0.74, cloudColor: '#9fc9bd', air: '#4fd8c4', airs: 1.2, freq: 1.8, seed: 128 },
  { name: 'Longlight', title: 'First observatory', lore: 'Dark towers older than any map, all of them pointed at Vesper. Nobody knows who built them.',
    size: 1.25, land: ['#33383f', '#5b6266', '#8f938c', '#dcdcd2'], sea: 0.36, seas: ['#121b38', '#344a80'], ice: 0.74, cloud: 0.36, cloudColor: '#e0dcf2', air: '#8fa0ff', airs: 1.1, pylon: 1, freq: 1.8, seed: 139 },
  { name: 'Coralline', title: 'Reef world', lore: 'No land at all, only living reefs and the towns that drift between them.',
    size: 1.15, land: ['#c0567a', '#e88a8a', '#f7c0a0', '#fff1e0'], sea: 0.72, seas: ['#053a5c', '#12a0a8'], cloud: 0.42, air: '#7ff0e0', airs: 1, freq: 2.4, seed: 143 },
  { name: 'Old Amber', title: 'Gas giant', lore: 'Skimmers draw fuel from its upper storms. The deep bands keep whatever falls into them.',
    size: 1.75, land: ['#6b3d24', '#b67a45', '#e2b67c', '#f8e8c8'], bands: 1, air: '#ffcf96', airs: 0.7, freq: 1.0, seed: 157, ring: 'dust' },
  { name: 'The Stacks', title: 'City without streets', lore: 'Nine billion people live one above another. The lowest floors have not seen the sky in centuries.',
    size: 1.2, land: ['#24262b', '#3f4147', '#5b5a59', '#827b70'], city: 0.9, cityColor: '#7fd8ff', cloud: 0.55, cloudColor: '#74808a', air: '#8ab4c8', airs: 0.8, freq: 2.1, seed: 163 },
  { name: 'Paperwhite', title: 'Archive world', lore: 'Every voyage ever steered by the beacon is written down here, including the ones that never arrived.',
    size: 1.2, land: ['#6a6258', '#a39a8a', '#d6cfbe', '#fffdf4'], sea: 0.34, seas: ['#20344a', '#5c86a0'], city: 0.2, cityColor: '#fff0c8', cloud: 0.25, air: '#dfe8ff', airs: 0.9, freq: 1.7, seed: 179 },
  { name: 'Thole', title: 'Rower country', lore: 'Long lakes and stubborn towns. Both sides recruit here, and neither gets thanked.',
    size: 1.15, land: ['#4a5230', '#7d7f48', '#b0a468', '#e2d6a4'], sea: 0.26, seas: ['#1c4a4a', '#3f8a7a'], cloud: 0.2, crater: 0.15, air: '#d8e0a0', airs: 0.6, ridge: 0.5, freq: 1.6, seed: 181 },
  { name: 'Wormwood', title: 'Poisoned garden', lore: 'A growing experiment that got loose. The forests move at night, and they remember faces.',
    size: 1.25, land: ['#120a22', '#38185a', '#6d2f8a', '#c86ad0'], swirl: 1, crack: 0.4, crackColor: '#7dff6a', cloud: 0.35, cloudColor: '#4a2a68', air: '#c060ff', airs: 1.2, freq: 1.3, seed: 191 },
  { name: 'Fenlow', title: 'Marsh world', lore: 'Reeds, mist and slow brown water. A fleet can hide here for a season.',
    size: 1.2, land: ['#2c3a24', '#556040', '#84885a', '#bdb888'], sea: 0.42, seas: ['#1c2a20', '#46604a'], cloud: 0.56, cloudColor: '#cdd2b4', air: '#b8d0a0', airs: 0.9, freq: 2.0, seed: 199, moons: 1 },
  { name: 'Crosskeys', title: 'Where the lanes meet', lore: 'Five lanes cross here, so every war does too. Its ring is made of what was left behind.',
    size: 1.4, land: ['#2a2b30', '#54504c', '#87786a', '#c0ad95'], sea: 0.18, seas: ['#17222a', '#30424c'], city: 0.7, cityColor: '#ffb35c', crater: 0.5, crack: 0.2, crackColor: '#ff7a2c', cloud: 0.25, air: '#e0b890', airs: 0.6, freq: 1.8, seed: 211, ring: 'wreck' },
  { name: 'Greenmantle', title: 'Canopy world', lore: 'The trees reach so high that ships dock in the branches.',
    size: 1.35, land: ['#0f3a22', '#22643a', '#4c8a4a', '#9ab870'], sea: 0.4, seas: ['#062a3c', '#14637a'], cloud: 0.5, air: '#8adfb0', airs: 1, freq: 1.9, seed: 223 },
  { name: 'Orchard', title: 'Garden of the Concord', lore: 'In spring the blossom can be seen from orbit.',
    size: 1.15, land: ['#3a6a34', '#7ba04a', '#e0a8b4', '#fbe6e8'], sea: 0.48, seas: ['#0f4a78', '#2fa0c0'], cloud: 0.34, air: '#ffc8dc', airs: 1, freq: 2.2, seed: 233 },
  { name: 'Palefall', title: 'Under a failing star', lore: 'Its sun is going out. People came here to learn what the dark is like, and stayed.',
    size: 1.25, land: ['#3e4654', '#76808e', '#b4bcc4', '#f2f6f8'], sea: 0.24, seas: ['#1a2a4c', '#40609a'], crack: 0.22, crackColor: '#8fd0ff', cloud: 0.2, cloudColor: '#e6f0ff', air: '#cfe4ff', airs: 1.3, crater: 0.3, freq: 1.6, seed: 241 },
]

/** x and y are % of the galaxy map, as on the server. */
const SPOTS = [[50, 50], [57, 61], [40, 62], [59, 37], [43, 28], [30, 19], [88, 52], [74, 79], [27, 75], [14, 52], [50, 88],
  [9, 32], [22, 34], [43, 10], [60, 15], [28, 50], [7, 71], [36, 90], [63, 92], [68, 64], [70, 38], [78, 17], [91, 32], [85, 70]]
WORLDS.forEach((world, i) => { [world.x, world.y] = SPOTS[i] })

export const LANES = [[0, 1, 2, 3, 4], [1, 2, 3, 10, 19], [2, 4, 8, 10, 15, 17], [3, 4, 14, 20], [4, 5, 13, 14, 15],
  [5, 12, 13], [6, 22, 23, 20], [7, 18, 19, 23], [8, 9, 15, 16, 17], [9, 11, 12, 15, 16], [10, 17, 18], [11, 12],
  [12, 15], [13, 14], [14, 20, 21], [15, 16], [19, 18, 20, 23], [20, 21, 22], [21, 22]]
  .flatMap(([from, ...to]) => to.map(w => [from, w]))

/** paint, second and trim colour the ships; glow is their windows and drive their engines. gfx/ships.js holds the shapes. */
export const FLEETS = [
  { key: 'morrow', name: 'House Morrow', leader: 'Marshal Ysolde Carrow', side: 0, home: 8, color: '#a98bff',
    flagship: 'Unanswered Letter', paint: '#3a2f55', second: '#15111f', trim: '#b9b2c8', glow: '#d8c4ff', drive: '#8a5cff',
    creed: 'She wrote to Vesper for eleven years. Then she stopped writing and built a fleet.', trait: 'The Long Plan',
    ability: 'Once per war, add 4 to an attack. If this fleet breaks, the war is lost.', style: 'Lead from here, but never gamble the Marshal.' },
  { key: 'quarry', name: 'Quarry Guild', leader: 'Foreman Tam Osterwick', side: 0, home: 9, color: '#ff9a3c',
    flagship: 'Plumb Line', paint: '#6b5c4a', second: '#2c2620', trim: '#ff8a1e', glow: '#ffd08a', drive: '#ff7a1e',
    creed: 'Every wall has a grain. Find it, and one tap will do.', trait: 'Breaching charges',
    ability: '+2 against garrisons and Vesper.', style: 'Point them at walls: gates first, then the lamps.' },
  { key: 'harrow', name: 'The Harrow', leader: 'Captain Rusk Adair', side: 0, home: 10, color: '#ff5fa2',
    flagship: 'Last of Nine', paint: '#33202b', second: '#0f0a0d', trim: '#ff4f94', glow: '#ff9cc4', drive: '#ff3f86',
    creed: 'Survivors of a convoy the beacon led astray. They do not turn round.', trait: 'No way back',
    ability: '+2 when attacking a fleet and +3 when pressing. They never withdraw or hide.', style: 'Hunt fleets, not worlds, and press every advantage.' },
  { key: 'choir', name: 'Drowned Choir', leader: 'Precentor Inagh', side: 0, home: 11, color: '#4fd8c4',
    flagship: 'Nine Fathom Hymn', paint: '#1d4c4e', second: '#0a1f22', trim: '#8fb8a8', glow: '#9ffff0', drive: '#2fe0c8',
    creed: 'Raised where no light reaches, they are not afraid of the dark.', trait: 'Pressure hulls',
    ability: 'Ignores its first loss of ships each round.', style: 'Send them first into the hardest fight.' },
  { key: 'lampwrights', name: 'The Lampwrights', leader: 'Warden Emeric Sole', side: 1, home: 4, color: '#fff0c4',
    flagship: 'Trimmed Wick', paint: '#d2c8b4', second: '#4a4438', trim: '#d8a040', glow: '#fff2c0', drive: '#ffd27a',
    creed: 'They have tended the six lamps for four hundred years. They are very tired.', trait: 'Wallkeepers',
    ability: '+2 when defending any world.', style: 'Stand them where the blow will fall.' },
  { key: 'kestrels', name: 'Kestrel Wardens', leader: 'Wingleader Strix Halloran', side: 1, home: 5, color: '#8fdc6e',
    flagship: 'Hangs on the Wind', paint: '#3f5a38', second: '#1a2618', trim: '#d8d2a0', glow: '#e0ffb8', drive: '#8aff5a',
    creed: 'Wait above. Choose one. Fall.', trait: 'Stooping strike',
    ability: '+2 when attacking a fleet.', style: 'Run down weakened fleets before they rebuild.' },
  { key: 'ploughshares', name: 'Ploughshare Concord', leader: 'Speaker Bethan Orr', side: 1, home: 6, color: '#f2b83c',
    flagship: 'Second Harvest', paint: '#a8762a', second: '#3a2a16', trim: '#efe2bc', glow: '#ffe6a0', drive: '#ffb84a',
    creed: 'Farmers with grain haulers and a grievance. There are a great many of them.', trait: 'Deep granaries',
    ability: 'Reinforces with one extra ship, even when cut off.', style: 'Trade blows. You recover faster than they do.' },
  { key: 'swallowtails', name: 'The Swallowtails', leader: 'Pilot-General Ilo Fenwright', side: 1, home: 7, color: '#6fc3ff',
    flagship: 'Shortest Way Home', paint: '#2c6390', second: '#12283c', trim: '#eef4f8', glow: '#d0f0ff', drive: '#4ab8ff',
    creed: 'They drew the charts. They know the ways that were left off.', trait: 'Old charts',
    ability: 'Moves two worlds at a time, even past the enemy.', style: 'Strike where no one expects a fleet to be.' },
]
export const fleetId = key => FLEETS.findIndex(f => f.key === key)

export const TACTICS = [
  { name: 'Broadside', text: '+3 to the attack.', cost: 1 },
  { name: 'Boarding action', text: '+5 to the attack. Lose 1 ship even if you win.', cost: 1 },
  { name: 'Repair tenders', text: 'Restore 2 ships before the battle.', cost: 1 },
  { name: 'Flanking run', text: '+2 for each friendly world beside the target, up to +6.', cost: 2 },
  { name: 'Rearguard screen', text: 'Lose no ships if repelled.', cost: 0 },
  { name: 'Sabotage', text: 'Remove fortifications and 3 defence.', cost: 1 },
]
export const DOCTRINES = [
  { name: 'Layered shields', text: 'All your fleets and worlds gain 1 defence.' },
  { name: 'Siege trains', text: '+2 against garrisons and Vesper.' },
  { name: 'Forward shipyards', text: 'Reinforcing adds one extra ship.' },
  { name: 'Logistics', text: 'Gain 1 extra supply each round.' },
  { name: 'Coordinated fire', text: 'Double the bonus from nearby fleets.' },
  { name: 'Veterans', text: 'All your attacks gain 1.' },
]
export const EVENTS = [
  { name: 'Clear skies', text: 'All lanes are open.' },
  { name: 'Lane surge', text: 'Every fleet can move two worlds away, even past the enemy.' },
  { name: 'Long night', text: 'Every defender loses 2 strength.' },
  { name: 'Convoy day', text: 'Both sides receive 2 extra supply.' },
  { name: 'Entrenched lines', text: 'Every held world gains 1 defence.' },
  { name: 'No quarter', text: 'Beat a fleet by 4 or more and it loses an extra ship.' },
  { name: 'Quiet foundries', text: 'Reinforcing costs no supply.' },
]
export const STANCES = {
  hold: { name: 'Stand firm', text: 'Defend as normal.' },
  counter: { name: 'Counter-fire', text: '+2 defence, but lose 2 ships if beaten.' },
  elastic: { name: 'Fall back', text: '−2 defence, but lose no ships if beaten.' },
}
export const DIFFICULTY = [
  { name: 'Recruit', text: 'Best for learning. The enemy plays no tactics.' },
  { name: 'Veteran', text: 'The enemy thinks two rounds ahead.' },
  { name: 'Brutal', text: 'The enemy tests many plans, three rounds ahead.' },
]
export const ACTS = [
  { from: 1, name: 'The Unanswered Letter', numeral: 'I', text: 'Four fleets have sworn to put out the lamps of Vesper. Four have sworn to keep them lit.' },
  { from: 5, name: 'The Veil Falls', numeral: 'II', text: 'The shield over Vesper has burned out. Two gates now open the way to its lamps.' },
  { from: 10, name: 'The Last Watch', numeral: 'III', text: 'New lamp oil is on its way. If one lamp still burns after round 14, the beacon is saved.' },
]
export const act = round => ACTS.findLast(a => round >= a.from) || ACTS[0]

// Drawn on a 24 by 24 grid, for the page, ship hulls and banners alike.
export const SIGILS = {
  morrow: 'M2 17h20M5 17a7 7 0 0 1 14 0M12 7V3M5.500 9.500L3 7M18.500 9.500L21 7M6 20.500h12',
  quarry: 'M4 21h16M7 21V11h10v10M12 11V3M9 3h6l-3 8zM12 14v4M9.500 16h5',
  harrow: 'M3 6h18M5 6v13M9.700 6v15M14.300 6v15M19 6v13M3 6l3-3h12l3 3',
  choir: 'M12 3a5 5 0 0 1 5 5v5l2 3H5l2-3V8a5 5 0 0 1 5-5zM2 20c2-2 4-2 6 0s4 2 6 0 4-2 8 0',
  lampwrights: 'M8 8h8l2 10H6zM9 8V5.500a3 3 0 0 1 6 0V8M5 21h14M12 10.500c1.800 2 1.800 4.500 0 5-1.800-.5-1.800-3 0-5z',
  kestrels: 'M2 5l10 6 10-6-6 9-4-1-4 1zM12 13v8M9.500 18.500L12 21l2.500-2.500',
  ploughshares: 'M12 22V7M12 7c-2-1-2-3.500 0-5 2 1.500 2 4 0 5zM12 12c-3 0-5-1.500-5.500-4.500M12 12c3 0 5-1.500 5.500-4.500M12 17c-3 0-5-1.500-5.500-4.500M12 17c3 0 5-1.500 5.500-4.500',
  swallowtails: 'M12 3c1.500 3 5 5 10 5-4 2-7 3-8 5l5 8-7-5-7 5 5-8C9 11 6 10 2 8c5 0 8.500-2 10-5z',
  vigil: 'M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2M7.500 12a4.500 4.500 0 1 0 9 0a4.500 4.500 0 1 0-9 0',
  unlit: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 3a9 9 0 0 1 0 18a13 13 0 0 0 0-18M7 12h2',
}

/** Chance (%) that 2d6 plus a lead beats 2d6, matching the server. */
export function odds(lead) {
  let wins = 0
  for (let i = 2; i <= 12; i++) for (let j = 2; j <= 12; j++) if (i + lead > j) wins += (6 - Math.abs(7 - i)) * (6 - Math.abs(7 - j))
  return Math.round(wins * 100 / 1296)
}
