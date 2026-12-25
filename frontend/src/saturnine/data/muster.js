/** Army building: validation, ready-made forces and default options. Points and options come from data/units.js. */
import { UNITS, pointsFor } from './units.js'

export const LIMITS = [500, 750, 1000, 1500]
/** Points for an entry, scaled down when a squad is short of men. */
export const cost = entry => { const full = pointsFor(entry), size = entry.size || UNITS[entry.unit].min; return entry.strength && entry.strength < size ? Math.round(full * entry.strength / size) : full }
export const total = entries => entries.reduce((sum, e) => sum + cost(e), 0)
/**
 * Muster limits. A light version of the force chart: officers lead, troops hold, and one warlord at most.
 * Returns [{ ok, text }] so the armoury can show what is missing.
 */
export function musterRules(entries, limit) {
  const of = (...roles) => entries.filter(e => roles.includes(UNITS[e.unit].role)).length, points = total(entries), officers = of('Command', 'High Command'), troops = of('Troops'), squads = entries.filter(e => !UNITS[e.unit].character && !UNITS[e.unit].vehicle && UNITS[e.unit].role !== 'War-Engine').length
  return [
    { ok: points <= limit, text: `${points} of ${limit} points` },
    { ok: of('High Command', 'Command') >= 1, text: 'An officer to lead' },
    { ok: troops >= 1, text: 'At least one Troops squad' },
    { ok: of('High Command') <= 1, text: 'One High Command at most' },
    { ok: entries.filter(e => e.unit === 'apothecary' || UNITS[e.unit].role === 'High Command' || e.unit === 'centurion').length <= Math.max(1, squads), text: 'No more officers than squads' },
    { ok: of('War-Engine') <= Math.max(1, Math.floor(limit / 750)), text: `${Math.max(1, Math.floor(limit / 750))} war-engine${limit >= 1500 ? 's' : ''} at most` },
  ]
}
export const valid = (entries, limit) => musterRules(entries, limit).every(r => r.ok)
export const canLead = (officer, squad) => UNITS[officer.unit].character && !UNITS[squad.unit].character && !UNITS[squad.unit].vehicle && UNITS[squad.unit].role !== 'War-Engine'

const e = (unit, size, options = {}, more = {}) => ({ unit, size, options, ...more })
/** Forces built from the contents of the boxed set, and one of each fighting style. */
export const PRESETS = [
  { id: 'patrol', name: 'Vanguard Patrol', points: 500, text: 'Two line squads, veterans and flamers. A gentle place to start.', entries: [e('centurion', 1, {}, { key: 'c', attach: 'l' }), e('tacticalSquad', 10, { vexilla: true, nuncio: true }, { key: 'l' }), e('veteranSquad', 5, { main: 'volkiteCharger' }), e('supportSquad', 5, { main: 'flamer' }), e('tacticalSquad', 10)] },
  { id: 'spearhead', name: 'Saturnine Spearhead', points: 1000, box: true, text: 'Three walking fortresses with a line squad to hold what they take.', entries: [e('saturninePraetor', 1, {}, { key: 'c', attach: 's' }), e('saturnineTerminators', 3, {}, { key: 's' }), e('tacticalSquad', 10, { vexilla: true, nuncio: true }), e('saturnineDreadnought', 1), e('heavySquad', 5, { main: 'heavyBolter' })] },
  { id: 'line', name: 'Isstvan Line', points: 1000, box: true, text: 'Bolters, more bolters, and an Araknae to keep heads down.', entries: [e('centurion', 1, {}, { key: 'c', attach: 'l' }), e('tacticalSquad', 20, { vexilla: true, nuncio: true, sergeant: 'powerFist' }, { key: 'l' }), e('tacticalSquad', 10, { vexilla: true }), e('araknae', 1), e('veteranSquad', 5, { main: 'disintegratorRifle' }), e('heavySquad', 5, { main: 'heavyBolter' }), e('breacherSquad', 10), e('supportSquad', 5, { main: 'flamer' })] },
  { id: 'storm', name: 'Storm Assault', points: 1000, text: 'Shields in front, chainswords behind. Get there quickly.', entries: [e('praetor', 1, {}, { key: 'c', attach: 'd' }), e('despoilerSquad', 10, { sergeant: 'powerFist', heavy: 'heavyChainsword', vexilla: true }, { key: 'd' }), e('breacherSquad', 10, { sergeant: 'thunderHammer' }, { key: 'b' }), e('despoilerSquad', 10, { sergeant: 'powerAxe' }), e('contemptor', 1), e('supportSquad', 5, { main: 'meltagun' }), e('veteranSquad', 5, { sergeant: 'powerSword' }), e('apothecary', 1, {}, { attach: 'b' })] },
  { id: 'box', name: 'The Boxed Host', points: 1500, box: true, text: 'Everything in the box that fits on one side of the table.', entries: [e('saturninePraetor', 1, {}, { key: 'c', attach: 's' }), e('saturnineTerminators', 4, {}, { key: 's' }), e('tacticalSquad', 20, { vexilla: true, nuncio: true, sergeant: 'powerSword' }, { key: 'l' }), e('centurion', 1, {}, { attach: 'l' }), e('saturnineDreadnought', 1), e('araknae', 1), e('supportSquad', 5, { main: 'plasmaGun' }), e('veteranSquad', 5, { main: 'disintegratorRifle' })] },
]
export const freshEntry = unit => ({ unit, size: UNITS[unit].min, options: {} })
/** Forces that fit a points limit, nearest first. */
export const presetsFor = limit => PRESETS.filter(p => total(p.entries) <= limit).sort((a, b) => total(b.entries) - total(a.entries))
