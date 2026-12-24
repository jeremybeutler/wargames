/** Shooting attacks: fire groups, hits, wounds, saves, casualties and the checks they cause. */
import { profileOf, rangeOf, WEAPONS } from '../data/weapons.js'
import { alive, allHeavy, check, checkValue, closest, coverOf, emit, gap, giveStatus, has, hasStatus, isVehicle, isWalker, log, majority, modelOf,
  other, profile, removeUnit, rollEvent, rule, sees, standing, stat, STATUS_NAMES, tacticaOf, unitCoherent, unitOf, unitRule, fielded } from './core.js'
import { atLeast, shootNeed, woundNeed } from './tables.js'
import { d6, next, roll } from './rng.js'
import { clamp, dist, TAU } from './geometry.js'
import { atan2, cos, sin } from './exact.js'

const FLAME = { length: 8, wide: 1.35 }

export const gunsOf = model => model.arms.map((id, slot) => ({ id, slot, weapon: WEAPONS[id] })).filter(item => item.weapon.kind === 'ranged')
export const isStationary = (g, unit, reaction) => reaction || (!unit.turn.moved && !hasStatus(unit))
const spent = (model, id) => WEAPONS[id].rules?.limited && model.spent?.[id]

/** How many weapons a model may fire in one attack. */
export function gunsAllowed(g, unit, model, picks) {
  if (isWalker(g, unit)) return 9
  if (unitRule(g, unit, 'firingProtocols') && isStationary(g, unit)) return unitRule(g, unit, 'firingProtocols')
  if (picks?.length && picks.every(p => profileOf(p.id, p.mode).rules.pistol)) return 2
  return 1
}

/** Everything that decides how one weapon performs against a unit. Used by the resolver, the forecast and the AI. */
export function shotSpec(g, attack, shooter, id, mode) {
  const from = unitOf(g, attack.from), to = unitOf(g, attack.to), p = profileOf(id, mode)
  const still = isStationary(g, from, attack.reaction)
  const assault = p.traits.includes('Assault') || (rule(g, shooter, 'implacable') && !p.rules.heavy)
  let fp = p.fp + (attack.bonusFp || 0), s = p.s, d = p.d, ap = p.ap
  const notes = []
  if (still && p.rules.heavy === 'fp') { fp += 1; notes.push('+1 firepower, stationary') }
  if (still && p.rules.heavy === 's') { s += 1; notes.push('+1 strength, stationary') }
  if (still && p.rules.heavy === 'd') { d += 1; notes.push('+1 damage, stationary') }
  if (still && unitRule(g, from, 'fury') && id === 'bolter' && !attack.volley) { fp += 1; notes.push('+1 firepower, Fury of the Legion') }
  if (p.traits.some(trait => ['Las', 'Plasma', 'Melta', 'Flame'].includes(trait)) && alive(g, to).some(m => rule(g, m, 'diffraction'))) { s -= 1; notes.push('-1 strength, diffraction field') }
  const legion = tacticaOf(g, to)
  if (legion === 'gorgonScales' && !isVehicle(g, to)) { s -= 1; notes.push('-1 strength, Gorgon\'s Scales') }
  const overload = (p.rules.overload || 0) + (attack.addOverload || 0)
  return { p, fp, s, d, ap, notes, assault, overload, bs: stat(g, shooter, 'BS') }
}
/** Must this attack be made as snap shots, and why? */
export function snapReason(g, attack) {
  const from = unitOf(g, attack.from), to = unitOf(g, attack.to)
  if (from.status.suppressed) return 'suppressed'
  if (from.status.routed) return 'routed'
  if (attack.full) return ''
  if (attack.snap) return attack.snapWhy || 'snap shots'
  if (attack.volley && tacticaOf(g, from) !== 'deathDealers') return 'volley fire'
  if (tacticaOf(g, to) === 'shadowWalkers' && !isVehicle(g, to) && closest(g, alive(g, from), alive(g, to)).d >= 18) return 'Shadow Walkers'
  return ''
}

/** Can this model use this weapon on the target? Returns '' or the reason it cannot. */
export function cannotFire(g, attack, model, id, mode = 0) {
  const p = profileOf(id, mode), to = standing(g, unitOf(g, attack.to))
  if (spent(model, id)) return 'already used'
  if (attack.volley && !attack.full && !shotSpec(g, attack, model, id, mode).assault) return 'not an Assault weapon'
  const near = to.filter(n => gap(model, n) <= rangeOf(p) + 0.001)
  if (!near.length) return 'out of range'
  if (p.rules.barrage && !attack.reaction) return ''
  return near.some(n => sees(g, model, n)) ? '' : 'no line of sight'
}

// ---------------------------------------------------------------- templates
/** Best legal spot for a blast marker: its centre must sit over a target model's base. */
export function bestBlast(g, attack, size) {
  const target = standing(g, unitOf(g, attack.to)), from = unitOf(g, attack.from), half = size / 2
  const friends = fielded(g, from.side).flatMap(u => alive(g, u))
  let best = null
  for (const m of target) {
    const r = profile(m).base * 0.9
    for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      const x = m.x + dx, y = m.y + dy
      const under = target.filter(n => dist(n.x, n.y, x, y) <= half + profile(n).base).length
      const own = friends.filter(n => dist(n.x, n.y, x, y) <= half + profile(n).base).length
      const value = under - own * 1.5
      if (!best || value > best.value) best = { x, y, value, under }
    }
  }
  return best
}
const underBlast = (g, x, y, size) => fielded(g).flatMap(u => {
  const n = standing(g, u).filter(m => dist(m.x, m.y, x, y) <= size / 2 + profile(m).base).length
  return n ? [{ unit: u, n }] : []
})
export function inFlame(model, angle, target) {
  const r = profile(model).base, tr = profile(target).base
  const dx = target.x - model.x, dy = target.y - model.y
  const along = dx * cos(angle) + dy * sin(angle) - r, across = Math.abs(-dx * sin(angle) + dy * cos(angle))
  if (along < -tr || along > FLAME.length + tr) return false
  return across <= FLAME.wide * clamp(along / FLAME.length, 0.12, 1) + tr
}
/** Best direction for a flame template that touches no friends. */
export function bestFlame(g, attack, model) {
  const target = standing(g, unitOf(g, attack.to))
  const friends = fielded(g, unitOf(g, attack.from).side).flatMap(u => alive(g, u)).filter(m => m.id !== model.id && gap(m, model) < 9)
  let best = null
  for (const m of target) {
    if (gap(model, m) > FLAME.length || !sees(g, model, m)) continue
    const base = atan2(m.y - model.y, m.x - model.x)
    for (const turn of [0, 0.12, -0.12]) {
      const angle = base + turn
      if (friends.some(f => inFlame(model, angle, f))) continue
      const n = target.filter(t => inFlame(model, angle, t)).length
      if (n && (!best || n > best.n)) best = { angle, n }
    }
  }
  return best
}

// ---------------------------------------------------------------- resolution
/** Split an attack into fire groups that share a weapon, mode and skill. */
export function fireGroups(g, attack) {
  const from = unitOf(g, attack.from), groups = new Map()
  for (const model of alive(g, from)) {
    for (const pick of attack.weapons[model.id] || []) {
      if (cannotFire(g, attack, model, pick.id, pick.mode)) continue
      const spec = shotSpec(g, attack, model, pick.id, pick.mode)
      const key = `${pick.id}:${pick.mode || 0}:${spec.bs}`
      if (!groups.has(key)) groups.set(key, { key, id: pick.id, mode: pick.mode || 0, spec, models: [] })
      groups.get(key).models.push(model)
    }
  }
  return [...groups.values()]
}

export function resolveAttack(g, attack) {
  const from = unitOf(g, attack.from), to = unitOf(g, attack.to)
  attack.counts ||= {}
  countNow(g, attack, to); countNow(g, attack, from)
  const reason = snapReason(g, attack)
  const groups = fireGroups(g, attack)
  if (!groups.length) { log(g, `${from.name} has no shot at ${to.name}.`, { side: from.side }); return }
  for (const group of groups) {
    if (!standing(g, to).length) break
    fireGroup(g, attack, group, reason)
  }
}
export function countNow(g, attack, unit) { attack.counts[unit.id] ??= alive(g, unit).length }

function fireGroup(g, attack, group, snap) {
  const from = unitOf(g, attack.from), to = unitOf(g, attack.to), { spec, models } = group, { p } = spec
  for (const m of models) if (p.rules.limited) (m.spent ||= {})[group.id] = 1
  const shots = spec.fp * models.length
  const shot = emit(g, { t: 'fire', from: from.id, to: to.id, weapon: p.name, look: p.look, shooters: models.map(m => m.id), shots, marks: [], reaction: Boolean(attack.reaction), kind: attack.kind })
  const label = `${from.name}: ${p.name}`
  let misfires = 0
  const bundles = [] // { unit, normal, auto (rending or critical hits) }
  if (p.rules.template) {
    const sprays = models.map(m => ({ m, best: bestFlame(g, attack, m) })).filter(item => item.best)
    const hits = sprays.reduce((sum, item) => sum + item.best.n * spec.fp, 0)
    shot.flames = sprays.map(item => ({ id: item.m.id, angle: item.best.angle }))
    if (spec.overload) {
      const dice = roll(g.state, spec.fp * models.length)
      misfires = dice.filter(v => v <= spec.overload).length
      rollEvent(g, { kind: 'overload', title: 'Overload', why: label, side: from.side, unit: from.id, dice, need: spec.overload + 1, ok: dice.map(v => v > spec.overload) })
    }
    log(g, `${label}: the template touches for ${hits} hit${hits === 1 ? '' : 's'}.`, { side: from.side, unit: from.id })
    bundles.push({ unit: to, normal: hits, crit: 0 })
  } else if (p.rules.blast) {
    const size = p.rules.blast, spot = bestBlast(g, attack, size)
    const land = (x, y, times) => { for (const { unit, n } of underBlast(g, x, y, size)) bundles.push({ unit, normal: n * times, crit: 0 }) }
    if (p.rules.barrage) {
      const { x, y, text, dice, hit } = scatter(g, spot, p.rules.barrage, true)
      if (spec.overload) {
        const over = roll(g.state, shots); misfires = over.filter(v => v <= spec.overload).length
        rollEvent(g, { kind: 'overload', title: 'Overload', why: label, side: from.side, unit: from.id, dice: over, need: spec.overload + 1, ok: over.map(v => v > spec.overload) })
      }
      rollEvent(g, { kind: 'scatter', title: 'Barrage', why: `${label}. ${text}`, side: from.side, unit: from.id, dice, hit })
      shot.marks.push({ x, y, size, n: shots })
      land(x, y, shots)
      log(g, `${label}: ${text}`, { side: from.side, unit: from.id, rolls: dice })
    } else {
      const { need } = shootNeed(spec.bs, snap), dice = roll(g.state, shots), hits = dice.filter(v => v >= need && need < 7).length
      misfires = dice.filter(v => v <= spec.overload).length
      rollEvent(g, { kind: 'hit', title: 'To hit', why: label, side: from.side, unit: from.id, dice, need, ok: dice.map(v => v >= need), mods: snap ? [`snap shots: ${snap}`] : [] })
      if (hits) { shot.marks.push({ x: spot.x, y: spot.y, size, n: hits }); land(spot.x, spot.y, hits) }
      if (shots - hits) {
        const s = scatter(g, spot, 1, false)
        rollEvent(g, { kind: 'scatter', title: 'Scatter', why: s.text, side: from.side, unit: from.id, dice: s.dice, hit: s.hit })
        shot.marks.push({ x: s.x, y: s.y, size, n: shots - hits }); land(s.x, s.y, shots - hits)
      }
      log(g, `${label}: ${hits} of ${shots} on target${shots - hits ? `, ${shots - hits} scatter` : ''}.`, { side: from.side, unit: from.id, rolls: dice })
    }
  } else {
    const { need, crit } = shootNeed(spec.bs, snap)
    const dice = need === 0 ? Array(shots).fill(6) : roll(g.state, shots)
    const autoAt = Math.min(crit || 7, p.rules.critical || 7), rend = p.rules.rending || 7
    const ok = dice.map(v => need < 7 && v >= need), hits = ok.filter(Boolean).length
    const crits = dice.filter((v, i) => ok[i] && v >= autoAt).length, rends = isVehicle(g, to) ? 0 : dice.filter((v, i) => ok[i] && v >= rend && v < autoAt).length
    misfires = need === 0 ? 0 : dice.filter(v => v <= spec.overload).length
    rollEvent(g, { kind: 'hit', title: 'To hit', why: label, side: from.side, unit: from.id, dice, need, ok, mods: [...(snap ? [`snap shots: ${snap}`] : []), ...spec.notes.filter(n => n.includes('firepower'))], overload: spec.overload })
    log(g, `${label} at ${to.name}: ${hits} of ${shots} hit (${need === 0 ? 'automatic' : need > 6 ? 'cannot hit' : `${need}+`}${snap ? `, ${snap}` : ''}).`, { side: from.side, unit: from.id, rolls: dice })
    bundles.push({ unit: to, normal: hits - crits - rends, crit: crits, rend: rends })
  }
  let hurt = 0
  for (const b of bundles) {
    if (!(b.normal + b.crit + (b.rend || 0))) continue
    countNow(g, attack, b.unit)
    const result = inflict(g, attack, b.unit, b, spec, { label, cover: !attack.noCover, source: models[0] })
    if (b.unit === to) hurt += result.unsaved
    if (!attack.reaction) mark(g, b.unit, p, result)
  }
  if (p.rules.deflagrate && hurt && standing(g, to).length) {
    log(g, `${label}: ${hurt} deflagrate.`, { side: from.side })
    inflict(g, attack, to, { normal: hurt, crit: 0 }, { p: { ...p, rules: {}, name: 'Deflagrate' }, s: p.rules.deflagrate, ap: 0, d: 1, notes: [] }, { label: 'Deflagrate', cover: !attack.noCover, source: models[0] })
  }
  if (misfires && standing(g, from).length) {
    log(g, `${label}: ${misfires} misfire${misfires === 1 ? '' : 's'} on the firing unit.`, { side: from.side, unit: from.id, mark: 'loss' })
    emit(g, { t: 'misfire', unit: from.id, models: models.slice(0, misfires).map(m => m.id) })
    inflict(g, attack, from, { normal: misfires, crit: 0 }, spec, { label: 'Overload', cover: true, source: models[0], prefer: models.map(m => m.id) })
  }
}

function scatter(g, spot, dicePerInch, indirect) {
  const face = d6(g.state), dice = roll(g.state, dicePerInch), inches = dice.reduce((a, b) => a + b, 0)
  if (indirect && face <= 2) return { ...spot, dice, hit: true, text: 'The barrage lands on target.' }
  const angle = next(g.state) * TAU
  return { x: spot.x + cos(angle) * inches, y: spot.y + sin(angle) * inches, dice, hit: false, text: `${indirect ? 'The barrage scatters' : 'Scatters'} ${inches} inch${inches === 1 ? '' : 'es'}.` }
}

/** Remember which checks a unit owes at the end of the Shooting phase. */
function mark(g, unit, p, { hits, wounds }) {
  const legion = tacticaOf(g, unit)
  if (legion === 'endurance' && p.traits.includes('Flame')) return
  const owed = (g.state.morale[unit.id] ||= {})
  const add = (status, x, earned) => { if (x !== undefined && earned) owed[status] = Math.max(owed[status] ?? 0, x) }
  add('pinned', p.rules.pinning, wounds); add('suppressed', p.rules.suppressive, hits); add('stunned', p.rules.stun, hits); add('routed', p.rules.panic, wounds)
}

/** Who takes the next wound: an already wounded model first, then the least valuable, nearest the danger. */
export function nextCasualty(g, unit, source, prefer) {
  const models = standing(g, unit).filter(m => !g.state.duelists?.includes(m.id))
  if (!models.length) return null
  const wounded = models.find(m => m.w < stat(g, m, 'W') && !has(m, 'Command'))
  if (wounded) return wounded
  const rank = m => (prefer?.includes(m.id) ? -20 : 0) + (has(m, 'Command') ? 60 : has(m, 'Specialist') ? 40 : has(m, 'Sergeant') ? 24 : 0)
    + (m.rules?.vexilla || m.rules?.nuncio ? 14 : 0) + (m.special ? 12 : 0) + (source ? Math.min(11, gap(m, source) * 0.4) : 0)
  return models.reduce((best, m) => (rank(m) < rank(best) ? m : best))
}

/** Saves open to a model against one wound: the best single roll, or null. */
export function bestSave(g, model, { ap, melee = false, cover = true, shooting = !melee, penetrating = false }) {
  const saves = []
  const sv = profile(model).SV
  if (sv && !penetrating && (!ap || ap > sv)) saves.push({ need: sv, kind: 'armour' })
  let inv = profile(model).INV
  if (shooting) for (const u of fielded(g, model.side)) for (const p of alive(g, u)) if (rule(g, p, 'pavise') && dist(p.x, p.y, model.x, model.y) + profile(model).base <= rule(g, p, 'pavise') + profile(p).base) inv = inv ? Math.min(inv, 5) : 5
  if (inv) saves.push({ need: inv, kind: 'invulnerable' })
  if (!melee && cover) { const c = coverOf(g, model); if (c) saves.push({ need: c, kind: 'cover' }) }
  return saves.sort((a, b) => a.need - b.need)[0] || null
}

/**
 * Roll wounds and saves for a set of hits on a unit. Shared by shooting, melee and explosions.
 * Models that drop to 0 wounds stay in place until removeCasualties runs.
 */
export function inflict(g, attack, unit, { normal = 0, crit = 0, rend = 0 }, spec, { label, cover = true, melee = false, source, prefer, only, mitigation = true }) {
  const side = attack ? unitOf(g, attack.from)?.side : other(unit.side)
  const { p, s, ap, d } = spec, result = { hits: normal + crit + rend, wounds: 0, unsaved: 0, damage: 0, killed: 0 }
  if (isVehicle(g, unit)) return penetrate(g, attack, unit, normal + crit + rend, spec, { label, side, melee })
  const wounds = []
  const autoWound = (n, extra) => { for (let i = 0; i < n; i += 1) wounds.push({ ap, d: d + extra }) }
  autoWound(crit, 1); autoWound(rend, 0)
  if (normal) {
    const t = only ? stat(g, only, 'T') : majority(g, unit, 'T')
    let need = woundNeed(s, t)
    const mods = [...(spec.notes || []).filter(n => n.includes('strength'))]
    const stubborn = tacticaOf(g, unit) === 'endurance'
    if (stubborn && need && need < 3) { need = 3; mods.push('Promethean Endurance') }
    const dice = need ? roll(g.state, normal) : []
    const breach = p.rules?.breaching || 7, shred = p.rules?.shred || 7
    const ok = dice.map(v => v >= need && !(stubborn && v <= 2))
    dice.forEach((v, i) => { if (ok[i]) wounds.push({ ap: v >= breach ? 2 : ap, d: d + (v >= shred ? 1 : 0), breach: v >= breach }) })
    rollEvent(g, { kind: 'wound', title: 'To wound', why: `Strength ${s} against toughness ${t}`, side, unit: unit.id, dice, need: need || 7, ok, mods, special: breach < 7 ? { at: breach, name: 'Breaching: AP2' } : shred < 7 ? { at: shred, name: 'Shred: +1 damage' } : null })
    log(g, need ? `${label}: ${ok.filter(Boolean).length} of ${normal} wound ${unit.name} (${need}+)${wounds.some(w => w.breach) ? `, ${wounds.filter(w => w.breach).length} breaching` : ''}.` : `${label}: strength ${s} cannot hurt toughness ${t}.`, { side, unit: unit.id, rolls: dice })
  }
  result.wounds = wounds.length
  // Take the most dangerous wounds last so ordinary armour absorbs what it can first.
  wounds.sort((a, b) => (b.ap || 9) - (a.ap || 9) || a.d - b.d)
  const saves = new Map(), shrouds = []
  for (const wound of wounds) {
    const model = only ? (only.w > 0 ? only : null) : nextCasualty(g, unit, source, prefer)
    if (!model) break
    const save = bestSave(g, model, { ap: wound.ap, melee, cover })
    if (save) {
      const v = d6(g.state), key = `${save.kind}:${save.need}`
      if (!saves.has(key)) saves.set(key, { ...save, dice: [], ok: [] })
      saves.get(key).dice.push(v); saves.get(key).ok.push(v >= save.need)
      if (v >= save.need) continue
    } else {
      if (!saves.has('none')) saves.set('none', { kind: 'none', need: 7, dice: [], ok: [], count: 0 })
      saves.get('none').count += 1
    }
    const shroud = !melee && mitigation && !attack?.noCover && attack?.shrouded?.[unit.id]
    if (shroud) { const v = d6(g.state); shrouds.push(v); if (v >= shroud) continue }
    result.unsaved += 1
    const dealt = Math.min(model.w, wound.d)
    model.w -= wound.d
    result.damage += dealt
    model.lastHit = { d: wound.d }
    if (model.w <= 0) result.killed += 1
    emit(g, { t: 'wounded', model: model.id, w: Math.max(0, model.w), d: wound.d })
  }
  for (const save of saves.values()) {
    if (save.kind === 'none') { rollEvent(g, { kind: 'nosave', title: 'No save', why: `${save.count} wound${save.count === 1 ? '' : 's'} pierce ${unit.name}`, side: unit.side, unit: unit.id, dice: [], count: save.count }); continue }
    rollEvent(g, { kind: 'save', title: `${save.kind[0].toUpperCase()}${save.kind.slice(1)} save`, why: unit.name, side: unit.side, unit: unit.id, dice: save.dice, need: save.need, ok: save.ok })
    log(g, `${unit.name}: ${save.ok.filter(Boolean).length} of ${save.dice.length} saved (${save.kind} ${save.need}+).`, { side: unit.side, unit: unit.id, rolls: save.dice })
  }
  if (saves.has('none')) log(g, `${unit.name}: ${saves.get('none').count} wound${saves.get('none').count === 1 ? '' : 's'} allow no save.`, { side: unit.side, unit: unit.id })
  if (shrouds.length) rollEvent(g, { kind: 'save', title: 'Shrouded', why: unit.name, side: unit.side, unit: unit.id, dice: shrouds, need: attack.shrouded[unit.id], ok: shrouds.map(v => v >= attack.shrouded[unit.id]) })
  if (side !== unit.side) {
    const by = unitOf(g, attack?.from)
    if (by) { by.record.damage = (by.record.damage || 0) + result.damage; by.record.kills = (by.record.kills || 0) + result.killed }
  }
  return result
}

function penetrate(g, attack, unit, hits, spec, { label, side, melee }) {
  const model = standing(g, unit)[0], result = { hits, wounds: 0, unsaved: 0, damage: 0, killed: 0 }
  if (!model || !hits) return result
  const armour = profile(model).armour[melee ? 2 : 0], { p } = spec
  const near = attack && !melee ? closest(g, alive(g, unitOf(g, attack.from)), [model]).d : 99
  const melta = p.rules?.melta && near <= p.rules.melta, bane = p.rules?.armourbane || melta
  const dice = roll(g.state, hits)
  let pens = 0, glances = 0
  const ok = dice.map(v => {
    const total = v + spec.s
    if (total > armour || (bane && total === armour)) { pens += 1; return true }
    if (total === armour) { glances += 1; return true }
    return false
  })
  rollEvent(g, { kind: 'pierce', title: 'Armour penetration', why: `Strength ${spec.s} against armour ${armour}`, side, unit: unit.id, dice, need: Math.max(1, armour - spec.s + (bane ? 0 : 1)), ok, mods: melta ? ['Melta: double damage'] : [] })
  log(g, `${label}: ${pens} penetrating and ${glances} glancing on ${unit.name} (armour ${armour}).`, { side, unit: unit.id, rolls: dice })
  result.wounds = pens + glances
  for (let i = 0; i < pens + glances && model.w > 0; i += 1) {
    const save = bestSave(g, model, { ap: 1, melee, penetrating: true })
    if (save) {
      const v = d6(g.state)
      rollEvent(g, { kind: 'save', title: `${save.kind} save`, why: unit.name, side: unit.side, unit: unit.id, dice: [v], need: save.need, ok: [v >= save.need] })
      if (v >= save.need) continue
    }
    if (i < pens) { const d = spec.d * (melta ? 2 : 1); result.damage += Math.min(model.w, d); model.w -= d; result.unsaved += 1; emit(g, { t: 'wounded', model: model.id, w: Math.max(0, model.w), d }) } else vehicleDamage(g, unit, model)
  }
  if (model.w <= 0) result.killed = 1
  const by = attack && unitOf(g, attack.from)
  if (by && by.side !== unit.side) { by.record.damage = (by.record.damage || 0) + result.damage; by.record.kills = (by.record.kills || 0) + result.killed }
  return result
}
function vehicleDamage(g, unit, model) {
  const v = d6(g.state), status = v <= 2 ? 'stunned' : v <= 4 ? 'pinned' : 'suppressed'
  rollEvent(g, { kind: 'table', title: 'Vehicle damage', why: STATUS_NAMES[status], side: other(unit.side), unit: unit.id, dice: [v] })
  if (!giveStatus(g, unit, status, 'glancing hit')) { model.w -= 1; emit(g, { t: 'wounded', model: model.id, w: Math.max(0, model.w), d: 1 }) }
}

/** Take away everyone at 0 wounds, resolve explosions, and note the checks owed. */
export function removeCasualties(g, attack = {}, { shooting = false, exempt } = {}) {
  attack.counts ||= {}
  let blasts = []
  const lost = {}
  for (let pass = 0; pass < 6; pass += 1) {
    const dead = fielded(g).flatMap(u => alive(g, u).filter(m => m.w <= 0).map(m => ({ u, m })))
    if (!dead.length) break
    for (const { u, m } of dead) {
      const x = rule(g, m, 'explodes')
      if (x) {
        const v = d6(g.state)
        rollEvent(g, { kind: 'explode', title: `${profile(m).name} explodes?`, side: u.side, unit: u.id, dice: [v], need: x, ok: [v >= x] })
        if (v >= x) blasts.push({ x: m.x, y: m.y, n: profile(m).W, r: profile(m).base, name: profile(m).name, id: m.id })
      }
      m.alive = false; m.w = 0
      lost[u.id] = (lost[u.id] || 0) + 1
      u.lost = (u.lost || 0) + 1
    }
    emit(g, { t: 'casualties', models: dead.map(({ m }) => m.id), exploded: blasts.map(b => b.id) })
    for (const { u, m } of dead) {
      const home = g.state.units[m.home]
      if (home.id !== u.id) { u.models = u.models.filter(id => id !== m.id); home.joinedTo = null; removeUnit(g, home, 'destroyed') }
      if (!alive(g, u).length) removeUnit(g, u, 'destroyed')
    }
    const now = blasts; blasts = []
    for (const b of now) {
      emit(g, { t: 'explosion', x: b.x, y: b.y, size: 6 })
      log(g, `The ${b.name} explodes.`, { mark: 'loss' })
      for (const u of fielded(g)) if (standing(g, u).some(m => dist(m.x, m.y, b.x, b.y) - profile(m).base - b.r <= 6)) {
        countNow(g, attack, u)
        inflict(g, null, u, { normal: b.n }, { p: { rules: {}, traits: [], name: 'Explosion' }, s: 8, ap: 0, d: 1 }, { label: 'Explosion', source: b.m })
      }
    }
  }
  if (shooting) for (const [id, n] of Object.entries(lost)) {
    const unit = unitOf(g, id)
    if (unit.gone || id === exempt || isVehicle(g, unit)) continue
    const owed = (g.state.morale[id] ||= {})
    if (n / (attack.counts[id] || n) >= 0.25) { owed.routed = Math.max(owed.routed ?? 0, 0); owed.why = `lost ${n} of ${attack.counts[id]}` }
    if (!unitCoherent(g, unit)) owed.scattered = true
  }
  return lost
}

/** The Morale sub-phase: one check per status, Routed first; failing that ends the unit's checks. */
export function resolveMorale(g) {
  const owedBy = g.state.morale
  g.state.morale = {}
  for (const [id, owed] of Object.entries(owedBy)) {
    const unit = unitOf(g, id)
    if (unit.gone || isVehicle(g, unit)) continue
    const stubborn = tacticaOf(g, unit) === 'bitterEnd'
    const mod = x => (stubborn ? 0 : -x)
    if (owed.routed !== undefined && !unit.status.routed) {
      if (!check(g, unit, 'LD', owed.why ? `Panic, ${owed.why}` : 'Panic', { mod: mod(owed.routed), avoid: true, medic: true })) { giveStatus(g, unit, 'routed', 'panic'); continue }
    }
    for (const status of ['pinned', 'suppressed', 'stunned']) {
      if (owed[status] === undefined || unit.status[status] || unit.status.routed) continue
      if (!check(g, unit, 'CL', `Avoid being ${STATUS_NAMES[status].toLowerCase()}`, { mod: mod(owed[status]), avoid: true, medic: true })) giveStatus(g, unit, status)
    }
    if (owed.scattered && !unit.status.suppressed && !unit.status.routed && !unitCoherent(g, unit) && !check(g, unit, 'CL', 'Out of coherency', { avoid: true, medic: true })) giveStatus(g, unit, 'suppressed', 'scattered')
  }
}

// ---------------------------------------------------------------- choosing weapons and forecasting
/** Expected result of one model firing one weapon mode: { damage, kills, self }. */
export function expectShot(g, attack, model, id, mode, snap = snapReason(g, attack)) {
  const to = unitOf(g, attack.to), from = unitOf(g, attack.from), spec = shotSpec(g, attack, model, id, mode), { p } = spec
  const target = standing(g, to)
  if (!target.length) return { damage: 0, kills: 0, self: 0, hits: 0 }
  const sample = target.find(m => !has(m, 'Command') && !has(m, 'Sergeant')) || target[0]
  let hits
  if (p.rules.template) hits = (bestFlame(g, attack, model)?.n || 0) * spec.fp
  else if (p.rules.blast) {
    const under = bestBlast(g, attack, p.rules.blast)?.under || 0
    hits = spec.fp * under * (p.rules.barrage ? 0.5 : (() => { const h = atLeast(shootNeed(spec.bs, snap).need); return h + (1 - h) * 0.4 })())
  } else { const { need } = shootNeed(spec.bs, snap); hits = spec.fp * (need === 0 ? 1 : atLeast(need)) }
  let through
  const W = stat(g, sample, 'W')
  if (isVehicle(g, to)) {
    const need = profile(sample).armour[0] - spec.s + (p.rules.armourbane || p.rules.melta ? 0 : 1)
    through = atLeast(Math.max(1, need)) * (1 - atLeast(bestSave(g, sample, { ap: 1, penetrating: true })?.need || 7))
  } else {
    let need = woundNeed(spec.s, majority(g, to, 'T'))
    if (tacticaOf(g, to) === 'endurance' && need && need < 3) need = 3
    const pw = need ? atLeast(need) : 0, breach = p.rules.breaching ? Math.min(pw, atLeast(p.rules.breaching)) : 0
    const fail = ap => 1 - atLeast(bestSave(g, sample, { ap, cover: !attack.noCover })?.need || 7)
    through = (pw - breach) * fail(spec.ap) + breach * fail(2)
  }
  const each = Math.min(spec.d, W), shroud = attack.shrouded?.[to.id]
  const damage = hits * through * each * (shroud ? 1 - atLeast(shroud) : 1)
  let self = 0
  if (spec.overload) {
    const need = woundNeed(spec.s, majority(g, from, 'T')), pw = need ? atLeast(need) : 0
    self = spec.fp * spec.overload / 6 * pw * (1 - atLeast(bestSave(g, model, { ap: spec.ap })?.need || 7)) * Math.min(spec.d, stat(g, model, 'W'))
  }
  return { hits, damage, kills: damage / W, self }
}

/** Best weapons for every model against a target: { modelId: [{ id, mode }] }. attack.wish = { weaponId: mode | 'hold' } narrows the choice. */
export function bestWeapons(g, attack) {
  const from = unitOf(g, attack.from), picks = {}, snap = snapReason(g, attack)
  for (const model of alive(g, from)) {
    const options = []
    for (const gun of gunsOf(model)) {
      const modes = gun.weapon.modes ? gun.weapon.modes.length : 1, wish = attack.wish?.[gun.id]
      let best = null
      for (let mode = 0; mode < modes; mode += 1) {
        if (wish === 'hold' || (typeof wish === 'number' && wish !== mode)) continue
        if (cannotFire(g, attack, model, gun.id, mode)) continue
        const e = expectShot(g, attack, model, gun.id, mode, snap), value = e.damage - e.self * 1.1 - (gun.weapon.rules?.limited ? 0.15 : 0)
        if (!best || value > best.value) best = { id: gun.id, mode, value, pistol: Boolean(profileOf(gun.id, mode).rules.pistol) }
      }
      if (best) options.push(best)
    }
    if (!options.length) continue
    options.sort((a, b) => b.value - a.value)
    const chosen = [options[0]]
    const most = gunsAllowed(g, from, model, chosen)
    for (const option of options.slice(1)) {
      if (chosen.length >= most) break
      if (isWalker(g, from) || unitRule(g, from, 'firingProtocols') ? option.value > 0 : option.pistol && chosen[0].pistol) chosen.push(option)
    }
    picks[model.id] = chosen.map(({ id, mode }) => ({ id, mode }))
  }
  return picks
}

/** What the player sees before committing: shooters, range, sight, cover and average results. */
export function forecast(g, attack) {
  const from = unitOf(g, attack.from), to = unitOf(g, attack.to)
  const weapons = attack.weapons || bestWeapons(g, attack), full = { ...attack, weapons }
  const snap = snapReason(g, full), models = alive(g, from)
  const out = { weapons, snap, damage: 0, kills: 0, self: 0, firing: 0, total: models.length, lines: [], blocked: {}, notes: new Set() }
  const lines = new Map()
  for (const model of models) {
    const picks = weapons[model.id] || []
    let fired = false
    for (const pick of picks) {
      const no = cannotFire(g, full, model, pick.id, pick.mode)
      if (no) { out.blocked[no] = (out.blocked[no] || 0) + 1; continue }
      const e = expectShot(g, full, model, pick.id, pick.mode, snap), spec = shotSpec(g, full, model, pick.id, pick.mode)
      spec.notes.forEach(n => out.notes.add(n))
      const line = lines.get(spec.p.name) || { name: spec.p.name, count: 0, shots: 0, spec, damage: 0, need: spec.p.rules.template ? null : spec.p.rules.barrage ? null : shootNeed(spec.bs, snap).need }
      line.count += 1; line.shots += spec.fp; line.damage += e.damage
      lines.set(spec.p.name, line)
      out.damage += e.damage; out.kills += e.kills; out.self += e.self; fired = true
    }
    if (fired) out.firing += 1
    else if (!picks.length) {
      const why = gunsOf(model).map(gun => cannotFire(g, full, model, gun.id, 0)).find(Boolean) || 'no ranged weapon'
      out.blocked[why] = (out.blocked[why] || 0) + 1
    }
  }
  const target = standing(g, to)
  const sample = target.find(m => !has(m, 'Command') && !has(m, 'Sergeant')) || target[0]
  out.lines = [...lines.values()].map(line => ({ ...line, wound: isVehicle(g, to) ? null : woundNeed(line.spec.s, majority(g, to, 'T')), save: sample && bestSave(g, sample, { ap: line.spec.ap, cover: !attack.noCover, penetrating: isVehicle(g, to) }) }))
  out.kills = Math.min(out.kills, target.length)
  out.damage = Math.min(out.damage, target.reduce((sum, m) => sum + m.w, 0))
  out.cover = target.length ? target.filter(m => coverOf(g, m)).length / target.length : 0
  out.coverSave = target.reduce((best, m) => { const c = coverOf(g, m); return c && (!best || c < best) ? c : best }, 0)
  out.gap = closest(g, models, target).d
  out.panicAt = Math.ceil(target.length * 0.25)
  out.panicTarget = isVehicle(g, to) ? null : checkValue(g, to, 'LD')
  out.notes = [...out.notes]
  return out
}
export { allHeavy }
