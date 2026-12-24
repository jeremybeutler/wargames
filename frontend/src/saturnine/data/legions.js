/**
 * Legions: heraldry (paint slots), passive tactica, once-per-battle reaction, gambit, and how the AI likes to fight.
 * Paint: armour, trim, metal, cloth/accent, visor, weapon casing, leather, glow. Colours are sRGB hex.
 */
export const LEGIONS = {
  salamanders: { name: 'Salamanders', number: 'XVIII', allegiance: 'Loyalist', color: '#4f9a4a', ui: '#7fc46a', emblem: 'salamander',
    paint: { armour: '#1f6b32', armour2: '#17191a', trim: '#c08a34', metal: '#a9adb0', accent: '#e07818', visor: '#ff3a18', casing: '#1b1c1f', leather: '#5a3c24', glow: '#ff8a2a', base: '#2a2725' },
    tactica: { id: 'endurance', name: 'Promethean Endurance', text: 'Wound rolls of 1 or 2 against Salamanders always fail. Flame weapons cannot force status checks on them.' },
    reaction: { id: 'selflessBurden', name: 'Selfless Burden', text: 'When charged: +1 weapon skill, strength and attacks this phase. Afterwards each model takes a wound on a 1.', trigger: 'charge' },
    gambit: { id: 'dutyIsSacrifice', name: 'Duty is Sacrifice', text: 'Add up to 3 to the Focus roll and take that many AP5 hits in return.' },
    ai: { aggression: 0.45, caution: 0.5, objective: 0.65 }, creed: 'Into the fires of battle, unto the anvil of war.' },
  ironWarriors: { name: 'Iron Warriors', number: 'IV', allegiance: 'Traitor', color: '#9aa1a6', ui: '#c9b36a', emblem: 'ironmask',
    paint: { armour: '#7d858b', armour2: '#5c6267', trim: '#b98f34', metal: '#b9bdc0', accent: '#d9a521', visor: '#ff2a1c', casing: '#26282b', leather: '#3c3128', glow: '#ffd24a', base: '#2a2725', hazard: 1 },
    tactica: { id: 'bitterEnd', name: 'The Bitter End', text: 'Ignores the penalties that panic, pinning, stunning and suppressive weapons put on their checks.' },
    reaction: { id: 'bitterFury', name: 'Bitter Fury', text: 'When shot at: fire back with +1 firepower on every weapon, at the risk of overload.', trigger: 'shoot' },
    gambit: { id: 'spitefulDemise', name: 'Spiteful Demise', text: 'If this champion falls, the killer takes a strength 4, AP2, damage 2 hit.' },
    ai: { aggression: 0.3, caution: 0.6, objective: 0.75 }, creed: 'Iron within. Iron without.' },
  sonsOfHorus: { name: 'Sons of Horus', number: 'XVI', allegiance: 'Traitor', color: '#5d8f86', ui: '#86c2b2', emblem: 'eye',
    paint: { armour: '#47776d', armour2: '#1c2423', trim: '#1e2021', metal: '#a8a294', accent: '#a5201c', visor: '#ffb53a', casing: '#18191b', leather: '#4a3527', glow: '#ff5a2a', base: '#2a2725' },
    tactica: { id: 'deathDealers', name: 'Death Dealers', text: 'Volley fire during a charge uses full ballistic skill instead of snap shots.' },
    reaction: { id: 'warriorPride', name: 'Warrior Pride', text: 'Refuse a challenge from a lesser swordsman without disgrace.', trigger: 'challenge' },
    gambit: { id: 'mercilessStrike', name: 'Merciless Strike', text: 'First round only. Each unsaved wound also lowers the enemy champion\'s toughness for the rest of the battle.' },
    ai: { aggression: 0.75, caution: 0.35, objective: 0.5 }, creed: 'Lupercal!' },
  ironHands: { name: 'Iron Hands', number: 'X', allegiance: 'Loyalist', color: '#6d7276', ui: '#b7bcc0', emblem: 'gauntlet',
    paint: { armour: '#17191c', armour2: '#101113', trim: '#b5babd', metal: '#c0c5c8', accent: '#d8d8d4', visor: '#7fd0ff', casing: '#2c2f33', leather: '#3b332c', glow: '#8fd8ff', base: '#2a2725' },
    tactica: { id: 'gorgonScales', name: 'The Gorgon\'s Scales', text: 'Shooting against them is at -1 strength when rolling to wound.' },
    reaction: { id: 'gorgonSpite', name: 'Spite of the Gorgon', text: 'When charged: shoot at full skill with +1 firepower, at the risk of overload.', trigger: 'charge' },
    gambit: { id: 'legionOfOne', name: 'Legion of One', text: 'Doubles this champion\'s outside support and limits the enemy\'s to 2.' },
    ai: { aggression: 0.55, caution: 0.4, objective: 0.55 }, creed: 'The flesh is weak.' },
  ravenGuard: { name: 'Raven Guard', number: 'XIX', allegiance: 'Loyalist', color: '#3c4148', ui: '#d6dbe0', emblem: 'raven',
    paint: { armour: '#15171b', armour2: '#0e0f12', trim: '#dfe2e4', metal: '#8f969c', accent: '#f0f0ee', visor: '#ff4030', casing: '#23262a', leather: '#2f2a26', glow: '#a8c8ff', base: '#2a2725' },
    tactica: { id: 'shadowWalkers', name: 'Shadow Walkers', text: 'Attackers 18 inches away or more can only fire snap shots at them.' },
    reaction: { id: 'shadowVeil', name: 'Shadow Veil', text: 'When shot at: slip up to initiative in inches, then count as shrouded (5+) this phase.', trigger: 'shoot' },
    gambit: { id: 'decapitation', name: 'Decapitation Strike', text: 'No Focus bonus. One attack first; if it wounds, the rest follow.' },
    ai: { aggression: 0.5, caution: 0.7, objective: 0.6 }, creed: 'Victorus aut Mortis.' },
}
for (const [id, legion] of Object.entries(LEGIONS)) legion.id = id
