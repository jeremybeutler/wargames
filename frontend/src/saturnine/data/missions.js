/**
 * Missions. CAMPAIGN scenarios are original; CORE missions follow the published objectives, secondaries and
 * deployment maps. A mission is plain data: zones, edges, objectives, exits, reserves, story lines.
 * Objective kinds: hold (scored at the end of your own turn) and once (scored a single time, then done).
 */
import { BOARDS, rect } from './boards.js'
import { terrain } from '../engine/terrain.js'
import { nearestFree } from '../engine/path.js'
import { cos, sin } from '../engine/exact.js'

const top = w => [[0, 0], [w, 0]], bottom = (w, h) => [[0, h], [w, h]], left = h => [[0, 0], [0, h]], right = (w, h) => [[w, 0], [w, h]]
const D = Math.PI / 180
const FLEET = 'Strike cruiser Anvil Unbroken', VOL = 'Apothecary Vol', HESHAR = 'Sergeant Heshar', ENEMY = 'Open vox'

export const CAMPAIGN = {
  planetfall: {
    id: 'planetfall', name: 'Planetfall', board: 'sand', turns: 4, first: 0, deploys: 0, tutorial: true, at: [0.16, 0.7],
    zones: [rect(6, 30, 42, 40), rect(6, 0, 42, 8)], edges: [bottom(48, 40), top(48)],
    objectives: [{ id: 'relay', name: 'Relay post', x: 22.8, y: 19.6, vp: [2, 2] }, { id: 'west', name: 'West crater', x: 12.5, y: 19.8, vp: [1, 1] }, { id: 'east', name: 'East crater', x: 34.6, y: 24, vp: [1, 1] }],
    secondaries: { first: 0 },
    player: { fixed: [{ key: 'line', unit: 'tacticalSquad', size: 10, options: { vexilla: true, nuncio: true, sergeant: 'powerSword' } }, { key: 'captain', unit: 'centurion', attach: 'line' }, { key: 'vets', unit: 'veteranSquad', size: 5 }] },
    enemy: { legion: 'sonsOfHorus', entries: [{ unit: 'tacticalSquad', size: 10, at: [24, 6] }, { unit: 'despoilerSquad', size: 10, at: [14, 4.5] }], hard: [{ unit: 'supportSquad', size: 5, options: { main: 'rotorCannon' } }] },
    brief: { place: 'Urgall Depression, western lip', lead: 'The drop was good. The ground is not.',
      text: ['Two pods down out of three. The relay post ahead still has a mast, and whoever holds it hears what the fortress hears.', 'Sons of Horus are coming to take it back. They wore our colours of friendship a year ago. Fire on them anyway.'],
      orders: ['Hold the relay post and the craters either side of it.', 'Points count at the end of your own turn, so stay on what you take.'], intel: ['Ten line marines on the crest.', 'Ten despoilers on their right. Dangerous up close, harmless past 12 inches.'] },
    story: [{ turn: 1, side: 0, who: FLEET, text: 'Anvil Unbroken to Dakar. We see your beacon. The valley floor is yours to make something of.' }, { turn: 3, side: 1, who: ENEMY, text: 'You came all this way for a radio mast, Salamander?' }],
    win: 'The mast is up. For the first time since landfall you can hear the whole valley, and most of it is shouting.', loss: 'They kept the mast. You keep moving, half deaf, by the light of other people\'s guns.', rewards: { win: 60, loss: 30 } },

  works: {
    id: 'works', name: 'The Outer Works', board: 'works', turns: 5, first: 0, deploys: 1, at: [0.34, 0.6], limit: 650,
    zones: [rect(4, 34, 56, 44), rect(3, 0, 57, 17)], edges: [bottom(60, 44), top(60)],
    objectives: [{ id: 'leftBunker', name: 'West bunker', kind: 'once', only: 0, x: 14.4, y: 8.4, vp: [4, 0], doneText: 'The west bunker is blown' }, { id: 'gate', name: 'The gate', x: 30, y: 11, vp: [2, 2] },
      { id: 'rightBunker', name: 'East bunker', kind: 'once', only: 0, x: 45.4, y: 9.6, vp: [4, 0], doneText: 'The east bunker is blown' }],
    secondaries: { slay: 2 }, bounty: { side: 1, vp: 1 },
    enemy: { legion: 'sonsOfHorus', entries: [{ unit: 'tacticalSquad', size: 10, options: { vexilla: true }, at: [16, 13.6, 90, 'line'] }, { unit: 'tacticalSquad', size: 10, at: [44, 13.6, 90, 'line'] }, { unit: 'heavySquad', size: 5, options: { main: 'heavyBolter' }, at: [30, 5.5, 90, 'line'] },
      { unit: 'despoilerSquad', size: 10, options: { sergeant: 'powerFist' }, reserve: { turn: 2 } }, { unit: 'centurion', options: { melee: 'charnabalSabre' }, attach: 'b1' }], hard: [{ unit: 'supportSquad', size: 5, options: { main: 'plasmaGun' } }], easyDrop: ['centurion'] },
    brief: { place: 'First trench line', lead: 'Somebody dug this properly.',
      text: ['The trench runs the width of the valley mouth with a gate in the middle and a bunker at each end. The bunkers feed the guns further up. Break them and the gate is only a gate.', 'There is dead ground to the west and a road to the east. Neither is kind.'],
      orders: ['Blow both bunkers: stand on one at the end of your turn with no stronger enemy there.', 'Hold the gate for points every turn.'], intel: ['Two squads in the trench. Cover saves 5+.', 'Heavy bolters behind the gate.', 'Despoilers somewhere behind the ridge, due about turn 2.'] },
    story: [{ turn: 1, side: 0, who: HESHAR, text: 'Smoke is thin on the left, Captain. We could be in that pump house before they range us.' }, { turn: 2, side: 1, who: ENEMY, text: 'Reavers up. Meet them at the wire.' }],
    win: 'The line folds from both ends. Behind it, the road climbs toward the sound of heavy guns.', loss: 'You go round the works instead of through them. It costs an hour, and other people pay for the hour.', rewards: { win: 110, loss: 50 } },

  guns: {
    id: 'guns', name: 'The Guns of Urgall', board: 'guns', turns: 5, first: 0, deploys: 1, at: [0.52, 0.42], limit: 900,
    zones: [rect(4, 38, 68, 48), rect(3, 0, 69, 17)], edges: [bottom(72, 48), top(72)],
    objectives: [{ id: 'gunWest', name: 'West battery', kind: 'once', only: 0, x: 14, y: 11.4, vp: [4, 0], doneText: 'The west battery is spiked' }, { id: 'gunMid', name: 'Centre battery', kind: 'once', only: 0, x: 36, y: 10.4, vp: [4, 0], doneText: 'The centre battery is spiked' },
      { id: 'gunEast', name: 'East battery', kind: 'once', only: 0, x: 58, y: 11.4, vp: [4, 0], doneText: 'The east battery is spiked' }, { id: 'foundry', name: 'Slag foundry', x: 19.4, y: 26.4, vp: [1, 1] }, { id: 'smelter', name: 'Smelter hall', x: 53.6, y: 26, vp: [1, 1] }],
    strikes: { side: 1, name: 'Fortress guns', from: 1, to: 5, count: 3, size: 5, s: 6, ap: 4, silencedBy: ['gunWest', 'gunMid', 'gunEast'] }, secondaries: { slay: 2 }, bounty: { side: 1, vp: 1 },
    enemy: { legion: 'sonsOfHorus', entries: [{ unit: 'araknae', at: [14, 8] }, { unit: 'araknae', at: [58, 8] }, { unit: 'tacticalSquad', size: 10, options: { vexilla: true }, at: [36, 13, 90, 'line'] }, { unit: 'veteranSquad', size: 5, options: { main: 'volkiteCharger', sergeant: 'powerSword' } }, { unit: 'tacticalSquad', size: 10, at: [55, 14.2, 90, 'line'] },
      { unit: 'despoilerSquad', size: 10, at: [18, 14.4, 90, 'line'] }, { unit: 'praetor', attach: 'b4' }], hard: [{ unit: 'contemptor' }], easyDrop: ['despoilerSquad'] },
    brief: { place: 'The gun shelf', lead: 'Those guns are killing men who have not landed yet.',
      text: ['Three batteries on a stone shelf, firing over your heads at the second wave of pods. Each one you spike is one less shell on you as well.', 'Marked ground shows where shells will fall before the enemy\'s next turn. Do not be standing on it.'],
      orders: ['Spike the batteries: 4 points each, and each cuts the bombardment.', 'The foundry and the smelter are worth a point a turn.'], intel: ['Two Araknae quad guns. They cannot move, and they out-range everything you own.', 'A Praetor of the Sons of Horus commands here.'] },
    story: [{ turn: 1, side: 0, who: FLEET, text: 'We have lost eleven pods to that shelf. Please hurry.' }, { turn: 3, side: 0, who: HESHAR, text: 'They are loading faster than they are aiming. That is fear, that is.' }],
    win: 'The shelf goes quiet. Overhead, pods come down in twos and tens and nobody shoots at them.', loss: 'The guns fire until their barrels droop. The second wave lands anyway, and lands short.', rewards: { win: 150, loss: 60 } },

  slope: {
    id: 'slope', name: 'The Long Slope', board: 'slope', turns: 5, first: 0, deploys: 1, at: [0.74, 0.26], limit: 1100, branch: 'assault',
    zones: [rect(4, 38, 52, 48), rect(4, 5, 52, 18)], edges: [bottom(56, 48), top(56)],
    objectives: [{ id: 'breach', name: 'The breach', x: 28, y: 9.6, vp: [3, 2] }, { id: 'lower', name: 'West terrace', x: 15.4, y: 20.6, vp: [1, 1] }, { id: 'upper', name: 'East terrace', x: 41.4, y: 20.2, vp: [1, 1] }],
    secondaries: { slay: 2, first: 1 },
    enemy: { legion: 'sonsOfHorus', entries: [{ unit: 'tacticalSquad', size: 10, options: { vexilla: true }, at: [28, 12, 90, 'line'] }, { unit: 'breacherSquad', size: 10, options: { sergeant: 'thunderHammer' }, at: [28, 16] }, { unit: 'heavySquad', size: 5, options: { main: 'autocannon' }, at: [14, 9.6, 90, 'line'] },
      { unit: 'veteranSquad', size: 5, options: { main: 'disintegratorRifle' }, at: [42, 9.6, 90, 'line'] }, { unit: 'saturnineTerminators', size: 3, reserve: { turn: 2, sure: true } }, { unit: 'centurion', options: { melee: 'thunderHammer' }, attach: 'b2' }], hard: [{ unit: 'despoilerSquad', size: 10 }], easyDrop: ['veteranSquad'] },
    brief: { place: 'Fortress approaches', lead: 'There is a hole in the wall. Everyone can see it.',
      text: ['The Tenth have gone in on the centre and are not answering. The breach in front of you may be the only way anyone gets to them.', 'Every terrace looks down on the last. Take the height and use it.'],
      orders: ['Hold the breach: 3 points a turn.', 'The terraces are worth 1 each, and are better places to shoot from than to be shot at.'], intel: ['Breachers with boarding shields in the gap.', 'Autocannons on the west wall.', 'Something heavy walking about behind the wall.'] },
    story: [{ turn: 1, side: 0, who: 'Iron Hands, unknown', text: 'Whoever is on the slope. Come up. Bring everything.' }, { turn: 2, side: 1, who: ENEMY, text: 'Saturnine pattern to the breach. Walk, do not run.' }],
    win: 'You stand in the breach with the fortress open in front of you. Then the vox says reinforcements are landing at the drop site, and to fall back and let them through.', loss: 'You come down slower than you went up. The vox says fresh Legions are landing behind you. It sounds like good news.',
    rewards: { win: 170, loss: 70 }, gift: { win: { unit: 'veteranSquad', size: 5, options: { main: 'volkiteCharger' }, name: 'Medusan stragglers' }, text: 'Five Iron Hands walk out of the breach and fall in with you. They ask no one\'s permission.' } },

  aid: {
    id: 'aid', name: 'The Apothecarion', board: 'aid', turns: 5, first: 1, deploys: 0, at: [0.62, 0.72], limit: 900, branch: 'defend',
    zones: [rect(10, 21, 42, 38), rect(4, 0, 48, 9)], edges: [bottom(52, 44), top(52)], entries: { west: rect(0, 8, 6, 30), east: rect(46, 14, 52, 30) },
    objectives: [{ id: 'station', name: 'Dressing station', x: 26, y: 30.6, vp: [1, 4] }, { id: 'westGate', name: 'West line', x: 10.4, y: 29.4, vp: [1, 1] }, { id: 'eastGate', name: 'East line', x: 41.6, y: 29.4, vp: [1, 1] }],
    secondaries: { slay: 2 }, bounty: { side: 0, vp: 1 }, tie: 0,
    enemy: { legion: 'sonsOfHorus', entries: [{ unit: 'despoilerSquad', size: 10, options: { sergeant: 'powerFist', heavy: 'heavyChainsword' } }, { unit: 'despoilerSquad', size: 10, options: { sergeant: 'powerAxe' } }, { unit: 'tacticalSquad', size: 10 }, { unit: 'contemptor', reserve: { turn: 2, sure: true, zone: 'west' } },
      { unit: 'despoilerSquad', size: 10, reserve: { turn: 2, sure: true, zone: 'east' } }, { unit: 'centurion', options: { melee: 'powerFist' }, attach: 'b1' }], hard: [{ unit: 'supportSquad', size: 5, options: { main: 'flamer' }, reserve: { turn: 3, zone: 'west' } }], easyDrop: ['centurion'] },
    brief: { place: 'Forward dressing station', lead: 'Two hundred wounded and four apothecaries.',
      text: ['The slope can wait. The wounded cannot, and someone has told the reavers of the Sixteenth where they are.', 'Three ways in. The barricades cover two of them.'],
      orders: ['Keep the enemy off the dressing station. It is worth 4 points a turn to them.', 'Each enemy unit you destroy is worth 1 point.', 'A draw is a win. You only have to still be here.'], intel: ['Thirty despoilers. They will come straight at you.', 'A Contemptor on the west road by turn 2.'] },
    story: [{ turn: 1, side: 1, who: VOL, text: 'I need forty minutes, Captain. I am aware you do not have forty minutes.' }, { turn: 2, side: 1, who: HESHAR, text: 'Dreadnought. West road. It is not one of ours any more.' }],
    win: 'The last lander lifts with its ramp still down. Vol stays. He says there will be more work, and he is right.', loss: 'Some of them got away. Vol will not say how many did not. He picks up a bolter and falls in.', rewards: { win: 130, loss: 60 }, heal: true, gift: { any: { unit: 'apothecary', name: 'Apothecary Vol' }, text: 'Apothecary Vol joins your force.' } },

  betrayal: {
    id: 'betrayal', name: 'Reinforcements', board: 'dropsite', turns: 5, first: 1, deploys: 0, at: [0.4, 0.78], limit: 1100,
    zones: [rect(15, 13, 57, 34), rect(6, 0, 66, 7.5)], edges: [bottom(72, 48), top(72)], entries: { rear: rect(2, 41, 70, 48) },
    objectives: [{ id: 'fuel', name: 'Fuel dump', kind: 'once', only: 0, x: 20.4, y: 33.8, vp: [3, 0], from: 2, doneText: 'The fuel dump is burning' }, { id: 'codes', name: 'Vox codes', kind: 'once', only: 0, x: 36.4, y: 27.4, vp: [3, 0], from: 2, doneText: 'The codes are ash' }, { id: 'shells', name: 'Ammunition', kind: 'once', only: 0, x: 52.4, y: 33.8, vp: [3, 0], from: 2, doneText: 'The ammunition is gone' }],
    enemyHold: { fuel: 1, codes: 1, shells: 1 }, secondaries: {}, bounty: { side: 1, vp: 1 },
    enemy: { legion: 'ironWarriors', entries: [{ unit: 'tacticalSquad', size: 10, legion: 'sonsOfHorus', name: 'Reaver Pursuit', options: { sergeant: 'powerSword' } }, { unit: 'despoilerSquad', size: 10, legion: 'sonsOfHorus', name: 'Reaver Despoilers' },
      { unit: 'tacticalSquad', size: 10, options: { vexilla: true }, reserve: { turn: 2, sure: true, zone: 'rear' } }, { unit: 'heavySquad', size: 5, options: { main: 'autocannon' }, reserve: { turn: 2, sure: true, zone: 'rear' } }, { unit: 'saturnineTerminators', size: 3, reserve: { turn: 2, sure: true, zone: 'rear' } },
      { unit: 'breacherSquad', size: 10, reserve: { turn: 3, sure: true, zone: 'rear' } }, { unit: 'centurion', options: { melee: 'thunderHammer' }, attach: 'b3' }], hard: [{ unit: 'saturnineDreadnought', reserve: { turn: 3, sure: true, zone: 'rear' } }], easyDrop: ['despoilerSquad'] },
    brief: { place: 'Drop Site, Isstvan V', lead: 'Four fresh Legions have landed. The relief is complete.',
      text: ['The line holds long enough to be relieved. The Iron Warriors have landed behind you and are digging in on the ridge. Strange, that they are digging in facing this way.', 'Hold off the pursuit while the reinforcements come through.'],
      orders: ['Hold the trench against the Sons of Horus.', 'Stand by for orders from the relief force.'], intel: ['Two Reaver squads on your heels.', 'Iron Warriors, Fourth Legion, moving up behind you in good order.'] },
    story: [{ turn: 1, side: 0, who: HESHAR, text: 'Good to see the Fourth, Captain. They have not answered a hail, mind.' }, { turn: 1, side: 0, who: FLEET, text: 'Red flare over the fortress. Dakar, what does a red flare mean?' },
      { turn: 2, side: 1, who: 'Iron Warriors, open vox', text: 'Iron within. Iron without. Fire.' }, { turn: 2, side: 0, who: HESHAR, text: 'They are ours. They are ours and they are shooting. Burn the dumps, leave them nothing!' }],
    win: 'You leave them ash and empty crates. There is no drop site now, and no reinforcements, and no Legion. There is whoever is walking beside you.', loss: 'They have your shells and your fuel, and before nightfall they use both on you. You run with what you can carry.', rewards: { win: 0, loss: 0 } },

  causeway: {
    id: 'causeway', name: 'Causeway of Wrecks', board: 'causeway', turns: 6, first: 0, deploys: 1, at: [0.7, 0.6], limit: 1000,
    zones: [rect(0, 6, 12, 36), rect(30, 3, 62, 39)], edges: [left(42), right(72, 42)], entries: { north: rect(24, 0, 60, 6), south: rect(24, 36, 60, 42), behind: rect(0, 6, 7, 36) },
    objectives: [{ id: 'road', name: 'Road block', x: 45.6, y: 20, vp: [2, 1] }], exit: { side: 0, poly: rect(64, 2, 72, 40), from: 2, vp: 3, officer: 2, name: 'The far end' }, secondaries: {}, bounty: { side: 1, vp: 3 },
    enemy: { legion: 'ironWarriors', entries: [{ unit: 'breacherSquad', size: 10, options: { vexilla: true }, at: [46, 21, 180, 'line'] }, { unit: 'saturnineTerminators', size: 3, options: { main: 'twinHeavyDisintegrator' }, at: [56, 21.5, 180, 'line'] }, { unit: 'heavySquad', size: 5, options: { main: 'missileLauncher' }, at: [58, 35, 180, 'line'] },
      { unit: 'tacticalSquad', size: 10, legion: 'sonsOfHorus', name: 'Reaver Pursuit', reserve: { turn: 2, sure: true, zone: 'behind' } }, { unit: 'supportSquad', size: 5, options: { main: 'plasmaGun' }, reserve: { turn: 2, zone: 'north' } }, { unit: 'centurion', options: { melee: 'powerFist' }, attach: 'b1' }], hard: [{ unit: 'contemptor', reserve: { turn: 3, zone: 'south' } }], easyDrop: ['supportSquad'] },
    brief: { place: 'The old ore road', lead: 'East is the only direction nobody has shot at you from.',
      text: ['The causeway crosses a field of dead armour. The Fourth have put a wall of shields across it, because of course they have.', 'You do not need to beat them. You need to be somewhere else.'],
      orders: ['Get units off the far end from turn 2: 3 points each, 2 more for officers.', 'Leave by moving every model into the exit area, then choosing Withdraw.', 'Each unit you lose is worth 3 points to them.'], intel: ['Breachers on the road, Saturnine Terminators behind them.', 'Missile launchers in the south.', 'Pursuit will be on your tail by turn 2.'] },
    story: [{ turn: 1, side: 0, who: HESHAR, text: 'We could sit in the wrecks and trade shots till dark. I would rather not be here at dark.' }, { turn: 2, side: 1, who: ENEMY, text: 'There. On the road. Run them down.' }],
    win: 'Behind you the road is burning from end to end. Ahead, very faintly, a beacon answers.', loss: 'Not many of you come off the causeway. Those who do keep walking, because the beacon is still there.', rewards: { win: 0, loss: 0 } },

  ships: {
    id: 'ships', name: 'The Last Ships', board: 'ships', turns: 6, first: 1, deploys: 0, at: [0.88, 0.8], limit: 2000, finale: true,
    zones: [rect(12, 27, 60, 39.5), rect(4, 0, 68, 9)], edges: [bottom(72, 48), top(72)], entries: { west: rect(0, 6, 7, 30), east: rect(65, 6, 72, 30) },
    objectives: [{ id: 'ramp', name: 'The ramp', x: 36, y: 34.4, vp: [1, 4] }, { id: 'hut', name: 'Survey hut', x: 14.4, y: 32, vp: [1, 1] }, { id: 'signal', name: 'Signal hut', x: 58, y: 32, vp: [1, 1] }],
    exit: { side: 0, poly: rect(26.5, 33.4, 45.5, 39.7), from: 4, vp: 3, officer: 2, name: 'Stormbird ramp' }, secondaries: { slay: 2 }, bounty: { side: 1, vp: 2 },
    strikes: { side: 1, name: 'Siege mortars', from: 2, to: 6, count: 2, size: 5, s: 6, ap: 4 },
    enemy: { legion: 'ironWarriors', entries: [{ unit: 'tacticalSquad', size: 10, options: { vexilla: true, sergeant: 'powerFist' } }, { unit: 'breacherSquad', size: 10, options: { sergeant: 'thunderHammer' } }, { unit: 'saturnineTerminators', size: 3 }, { unit: 'saturninePraetor', attach: 'b3' }, { unit: 'saturnineDreadnought', reserve: { turn: 2, sure: true } },
      { unit: 'despoilerSquad', size: 10, legion: 'sonsOfHorus', name: 'Reaver Despoilers', reserve: { turn: 2, sure: true, zone: 'west' } }, { unit: 'veteranSquad', size: 5, options: { main: 'disintegratorRifle' }, reserve: { turn: 3, sure: true, zone: 'east' } }], hard: [{ unit: 'heavySquad', size: 5, options: { main: 'lascannon' } }], easyDrop: ['veteranSquad'] },
    brief: { place: 'Eastern shelf', lead: 'One Stormbird. Engines cold. Three turns to light them.',
      text: ['The pilot is a Raven Guard with one arm who has not asked how many of you there are. He says the ramp opens when the turbines stop screaming.', 'The Fourth Legion have found the shelf. Their Praetor has come himself, in Saturnine plate, to see it finished.'],
      orders: ['Hold until turn 4, when the ramp opens.', 'Then get units onto the ramp and withdraw them: 3 points each, 2 more for officers.', 'Someone will have to be last.'], intel: ['A Saturnine Praetor with his Terminators.', 'A Saturnine Dreadnought by turn 2.', 'Siege mortars. Marked ground is where they will land.'] },
    story: [{ turn: 1, side: 0, who: 'Pilot Nex', text: 'Do not stand behind it. Do not stand in front of it either.' }, { turn: 2, side: 1, who: 'Iron Warriors, open vox', text: 'The large one goes up the middle. Take the ramp.' }, { turn: 4, side: 0, who: 'Pilot Nex', text: 'Ramp is down. If you are coming, come.' }, { turn: 6, side: 0, who: 'Pilot Nex', text: 'That is all the time there is.' }],
    win: 'The Stormbird goes up through its own smoke. Someone counts, and then counts again, and nobody asks him for the number.', loss: 'The shelf is lost. What gets off it gets off clinging to the ramp. It is still more than anyone in the fortress meant to leave alive.', rewards: { win: 0, loss: 0 } },
}
for (const mission of Object.values(CAMPAIGN)) mission.noLine = true // briefings quote exact points; Line still adds Tactical Strength
export const ORDER = ['planetfall', 'works', 'guns', ['slope', 'aid'], 'betrayal', 'causeway', 'ships']

// ---------------------------------------------------------------- core missions for skirmish
export const DEPLOYMENTS = {
  dawn: { name: 'Dawn of War', text: 'Long edges, 12 inches deep.' }, hammer: { name: 'Hammer and Anvil', text: 'Short edges, 24 inches deep.' }, search: { name: 'Search and Destroy', text: 'Opposite quarters, 9 inches clear of the centre.' },
}
export const CORE = {
  heart: { name: 'The Heart of Battle', text: 'Centre worth 3, two flanks worth 1. Slay the Warlord 3, Last Man Standing 3, First Strike 3.', secondaries: { slay: 3, last: 3, first: 3 }, points: [[0.5, 0.5, 3, 'The heart'], [0.22, 0.5, 1, 'West marker'], [0.78, 0.5, 1, 'East marker']] },
  crucible: { name: 'The Crucible of War', text: 'Four objectives worth 2. Slay the Warlord 2, Last Man Standing 2, First Strike 4.', secondaries: { slay: 2, last: 2, first: 4 }, points: [[0.27, 0.33, 2, 'North-west'], [0.73, 0.33, 2, 'North-east'], [0.27, 0.67, 2, 'South-west'], [0.73, 0.67, 2, 'South-east']] },
  hold: { name: 'Take and Hold', text: 'Two objectives worth 3, fading by 1 each time you score them. Slay the Warlord 2, Last Man Standing 4, First Strike 2.', secondaries: { slay: 2, last: 4, first: 2 }, fades: 1, points: [[0.3, 0.5, 3, 'West ground'], [0.7, 0.5, 3, 'East ground']] },
}
function deployment(id, w, h) {
  if (id === 'hammer') { const d = w / 3; return { zones: [rect(0, 0, d, h), rect(w - d, 0, w, h)], edges: [left(h), right(w, h)] } }
  if (id === 'search') {
    const cx = w / 2, cy = h / 2, R = 9 * h / 48, arc = (from, to) => Array.from({ length: 7 }, (_, i) => { const a = (from + (to - from) * i / 6) * D; return [cx + cos(a) * R, cy + sin(a) * R] })
    return { zones: [[[cx, h], [w, h], [w, cy], ...arc(0, 90)], [[cx, 0], [0, 0], [0, cy], ...arc(180, 270)]], edges: [bottom(w, h), top(w)] }
  }
  const d = h / 4
  return { zones: [rect(0, h - d, w, h), rect(0, 0, w, d)], edges: [bottom(w, h), top(w)] }
}
/** A core mission on any board, objectives nudged clear of walls. */
export function coreMission(id, { board = 'guns', map = 'dawn', turns = 4, first = 0 } = {}) {
  const core = CORE[id], field = BOARDS[board], t = terrain(field)
  const objectives = core.points.map(([fx, fy, vp, name], i) => { const [x, y] = nearestFree(t, fx * field.w, fy * field.h, 1.1, [], 8); return { id: `o${i + 1}`, name, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, vp: [vp, vp], ...(core.fades ? { fades: core.fades } : {}) } })
  return { id: `core-${id}`, core: id, name: core.name, board, map, turns, first, deploys: first, seize: true, counter: true, ...deployment(map, field.w, field.h), objectives, secondaries: core.secondaries }
}

export const DIFFICULTY = {
  recruit: { name: 'Recruit', text: 'The enemy fields fewer men and plans one step at a time.' },
  veteran: { name: 'Veteran', text: 'Even fights. The enemy looks for crossfire, cover and good charges.' },
  praetor: { name: 'Praetor', text: 'More men against you, and an enemy that plans whole turns and saves its reactions.' },
}
/** Enemy list for a campaign mission at a difficulty. */
export function enemyFor(mission, difficulty) {
  let entries = mission.enemy.entries.map((e, i) => ({ key: `b${i + 1}`, ...e }))
  if (difficulty === 'recruit' && mission.enemy.easyDrop) entries = entries.filter(e => !mission.enemy.easyDrop.includes(e.unit) || e.legion)
  if (difficulty === 'praetor' && mission.enemy.hard) entries = [...entries, ...mission.enemy.hard]
  return { legion: mission.enemy.legion, entries }
}
