/**
 * Runs one battle: turns clicks into legal actions, keeps the interface in step with the animations, and asks the
 * AI for its orders. The rules live in engine/; nothing here changes the outcome of anything.
 */
import { markRaw, reactive } from 'vue'
import { LEGIONS } from '../data/legions.js'
import { UNITS } from '../data/units.js'
import { profileOf, rangeOf, WEAPONS } from '../data/weapons.js'
import { act, arrange, bestWeapons, chargeInfo, control, entryZone, forecast, meleeForecast, objectiveValue, open, options, planner } from '../engine/game.js'
import { alive, body, fielded, isVehicle, majority, modelOf, profile, sees, STATUSES, STATUS_NAMES, unitOf } from '../engine/core.js'
import { inZone, zoneOf } from '../engine/setup.js'
import { areaAt, canSee, COVER } from '../engine/terrain.js'
import { centroid } from '../engine/geometry.js'
import { INK, outline, rgb } from '../gfx/marks.js'
import { PACE } from '../gfx/stage.js'
import { play } from '../audio.js'
import { settings } from '../store.js'
import { acting, apply, commanderOf, stamp } from '../net/table.js'

export const PHASES = [{ id: 'move', name: 'Move', icon: 'move' }, { id: 'shoot', name: 'Shoot', icon: 'shoot' }, { id: 'assault', name: 'Assault', icon: 'charge' }, { id: 'end', name: 'End', icon: 'hold' }]
export const TONES = { legion: { mine: '#ffd07a', theirs: '#ff5136' }, clear: { mine: '#62b4ff', theirs: '#ffa02e' } }
const wait = s => new Promise(r => setTimeout(r, s * 1000)), nap = () => new Promise(r => requestAnimationFrame(() => r()))
const inches = v => `${v.toFixed(1)}"`

export class Battle {
  /** `net` is set at a shared table: { wire, table, me }. Orders then go to the server and come back in the common list. */
  constructor({ state, setup, meta = {}, script = null, net = null, onSave = () => {}, onOver = () => {}, onStep = () => {} }) {
    Object.assign(this, { state: markRaw(state), setup, meta, script, net, onSave, onOver, onStep }); this.t = null; this.jobs = new Map(); this.job = 0; this.tally = {}; this.alive = true; this.shown = 0
    const human = state.sides.findIndex(s => s.control === 'human'); this.home = net ? Math.max(0, this.place) : human < 0 ? 0 : human; this.seats = net ? 1 : state.sides.filter(s => s.control === 'human').length
    this.ui = reactive({ loading: { text: '', part: 0 }, ready: false, turn: state.turn, turns: state.mission.turns, active: state.active, phase: state.phase, sub: state.sub, sides: [], units: [], objectives: [], selected: null, hovered: null, target: null, inspect: null, mode: '', rush: false, formation: 'block', angle: 0,
      plan: null, shot: null, charge: null, prompt: null, busy: false, thinking: false, notice: '', banner: null, story: [], roll: null, floats: [], log: state.log.slice(-160), over: null, grid: false, sight: false, view: 1, side: this.home, warn: false, able: 0, wish: {}, paused: false, can: {}, menu: false, sending: false, waiting: [], finished: false, team: [], away: false })
    this.refresh()
  }
  get me() { return this.ui.side }
  get tones() { return TONES[settings.colours] || TONES.legion }
  g() { return open(this.state) }
  isHuman(side) { return this.net ? side === this.place && !this.net.table.people[this.net.me].away : !this.script && this.state.sides[side].control === 'human' }
  /** The side this seat fights for at a shared table, or -1 when watching. */
  get place() { return this.net.table.people[this.net.me]?.side ?? -1 }
  /** Squads this player gives orders to. With no teammates that is the whole side. */
  ours(unit) { return !this.net || commanderOf(this.net.table, unit.id) === this.net.me }
  /** True when the player at this screen may act now. */
  get mine() { return !this.ui.busy && !this.ui.sending && !this.state.result && !this.state.pending && this.isHuman(this.state.active) }

  // ---------------------------------------------------------------- setting up
  async mount(stage, tray) {
    this.stage = stage; this.tray = tray; const moods = { sand: 'ash', works: 'smoke', guns: 'smoke', slope: 'ember', aid: 'ash', dropsite: 'flare', causeway: 'ember', ships: 'night' }
    await stage.load(this.state, { mood: moods[this.state.board] || 'ash', progress: (part, text) => Object.assign(this.ui.loading, { part, text }) }); if (!this.alive) return
    stage.follow = settings.follow; stage.rig.onGrab = (e, grab) => this.grab(e, grab); stage.rig.onDragModel = p => this.dragging(p); stage.rig.onDropModel = () => { this.held = null }
    stage.rig.lead = [0, 1].map(side => { const xs = Object.values(this.state.models).filter(m => m.side === side && this.state.units[m.unit].placed).map(m => m.x); return xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length - stage.board.w / 2) * 0.62 : 0 }) // open on your own men, wherever they start
    stage.rig.home(this.home ? Math.PI : 0); Object.assign(stage.rig.at, stage.rig.goal); stage.rig.touched = -9e9; this.ui.ready = true; this.tune(); this.paint(); this.marks(); if (this.net) { this.net.wire.onEntries = this.feed = () => this.pump(); this.pump() } this.next()
  }
  destroy() { this.alive = false; clearTimeout(this.turnTimer); if (this.net && this.net.wire.onEntries === this.feed) this.net.wire.onEntries = null; this.worker?.terminate(); this.worker = null }
  tune() { if (!this.stage) return; this.stage.pace = PACE[settings.pace]; this.stage.follow = settings.follow; this.stage.setCalm(settings.calm); if (this.stage.scenery.level !== settings.quality) this.stage.setQuality(settings.quality); this.marks(); this.paint() }

  // ---------------------------------------------------------------- acting
  /** Carry out one action, act it out, then hand over to whoever is next. */
  async commit(action) {
    if (this.net) return this.give(action.type === 'endPhase' || action.type === 'ready' ? { type: 'done', on: !this.ui.finished } : action)
    if (this.ui.busy) return false
    const before = this.state.phase, r = act(this.state, action); if (!r.ok) { this.refuse(r.reason); return false }
    this.ui.busy = true; this.ui.prompt = null; this.ui.warn = false; this.ui.target = this.ui.shot = this.ui.charge = null; this.clearPlan(); this.stage?.strips.clear(); this.stage?.strips.commit(); this.stage?.reach.clear(); this.stage?.reach.commit()
    if (!this.script) this.onSave(); this.onStep({ type: 'act', action, events: r.events }); if (!this.state.result && !this.isHuman(this.state.pending ? this.state.pending.side : this.state.active)) this.ask() // think during the animation
    await this.show(r.events); if (!this.alive) return true
    this.stage?.settle(this.state); this.ui.roll = null; this.tray?.clear(); this.ui.busy = false; if (this.state.phase !== before) this.ui.mode = ''; this.refresh(); this.next(); return true
  }
  // ---------------------------------------------------------------- at a shared table
  /** Send an order to the common list. It takes effect when it comes back, in its turn, with the server's dice. */
  async give(order, strict = false) {
    const { net, ui } = this; if (ui.busy || ui.sending) return false; ui.sending = true; ui.prompt = null; let sent = null
    try { sent = await net.wire.order({ ...order, seen: { n: net.table.n, v: stamp(this.state) } }, strict ? net.table.n : undefined) } catch (e) { this.refuse(e.message) }
    ui.sending = false; if (!this.alive) return false; if (sent) net.wire.take(sent.entries, sent.battle); await this.pump(); if (!this.pumping && !ui.busy) { if (!sent && order.ai) this.turnTimer = setTimeout(() => this.next(), 2500); else this.next() } return Boolean(sent?.accepted)
  }
  /** Play whatever has come in, one entry at a time. */
  async pump() {
    if (this.pumping || !this.alive || !this.ui.ready) return; this.pumping = true; const { wire } = this.net; let any = false
    while (this.alive && wire.inbox.length) { any = true; await this.take(wire.inbox.shift(), wire.inbox.length > 3 || document.hidden) } this.pumping = false; if (any && this.alive) this.next()
  }
  async take(entry, quick) {
    const { ui, state, net } = this, own = entry.by === net.me, { type, ai } = entry.order, r = apply(net.table, entry), before = ui.phase; if (net.table.drift) this.onStep({ type: 'drift' })
    if (own && !ai) this.kept = null; else if (!this.kept) this.kept = this.bookmark() // a teammate's order must not lose the one being planned here
    this.stuck = Boolean(ai && !r.ok); if (!r.ok) { if (own && !ai) this.refuse(r.reason); return } this.last = own ? net.table.n : 0
    if (['place', 'attach', 'detach'].includes(type) || !r.events.length) { this.stage.settle(state); this.onStep({ type: type === 'place' ? 'placed' : 'act', action: entry.order, events: [] }); this.refresh(); if (own && type === 'attach') this.pick(entry.order.to); return }
    ui.busy = true; ui.prompt = null; ui.warn = false; ui.target = ui.shot = ui.charge = null; this.clearPlan(); this.stage.reach.clear(); this.stage.reach.commit(); this.onStep({ type: 'act', action: entry.order, events: r.events })
    if (quick) for (const e of r.events) { if (e.t === 'log') ui.log.push(e.line) } else await this.show(r.events); if (!this.alive) return
    this.stage.settle(state); ui.roll = null; this.tray?.clear(); ui.busy = false; if (state.phase !== before) ui.mode = ''; this.refresh()
  }
  bookmark() { const { ui } = this, p = ui.plan; return ui.selected ? { unit: ui.selected, phase: `${this.state.phase}${this.state.playerTurn}`, mode: ui.mode, dest: p?.locked ? p.dest : null, target: ui.target, rush: ui.rush, angle: ui.angle } : null }
  /** Whose decision is it, and does that mean this player, somebody else, or the AI? */
  turnTo() {
    const { net, ui, state } = this, now = acting(net.table), names = ids => ids.map(id => net.table.people[id].name), mine = now.ids.includes(net.me), p = state.pending, place = this.place, me = net.table.people[net.me]
    ui.side = Math.max(0, place); ui.away = Boolean(me?.away); ui.finished = net.table.done.includes(net.me); ui.waiting = names(now.ids.filter(id => id !== net.me)); ui.thinking = now.ai; ui.team = net.table.order.filter(id => id !== net.me && place >= 0 && net.table.people[id].side === place && !net.table.people[id].away).map(id => ({ id, name: net.table.people[id].name }))
    net.wire.every = mine && !p ? 2200 : 900; clearTimeout(this.turnTimer)
    if (now.ai) { // any device can work out the AI's order; the host's goes first and the others only step in if it does not
      const view = net.wire.net.view, here = view.people.filter(x => x.id === net.me || x.gone < 8).map(x => x.id).sort((a, b) => (b === view.host) - (a === view.host)), n = net.table.n
      this.turnTimer = setTimeout(async () => { const action = this.stuck ? this.fallback() : await this.ask(); if (this.alive && net.table.n === n && !this.pumping) this.give({ ...action, ai: true }, true) }, Math.max(0, here.indexOf(net.me)) * 5000 + 60)
    }
    if (this.last === net.table.n && net.wire.net.view.alerts) net.wire.report(now.ids)
    const keep = this.kept; this.kept = null; if (p && mine) this.offer(p); else { ui.prompt = null; if (!p) this.reselect(state.active) }
    if (keep && !p && keep.phase === `${state.phase}${state.playerTurn}` && !state.units[keep.unit].gone) { if (ui.selected !== keep.unit) this.pick(keep.unit, { quiet: true }); if (ui.mode === keep.mode && keep.dest) { Object.assign(ui, { rush: keep.rush, angle: keep.angle }); this.propose(keep.dest, { lock: true }) } else if (keep.target && this.targets?.has(keep.target)) { ui.target = keep.target; this.preview(keep.target); this.marks() } }
    this.onStep({ type: 'ready' }); this.refresh()
  }
  hand(unit, to) { this.give({ type: 'hand', unit, to }) }

  refuse(reason) { this.ui.notice = reason; play('refuse', { ui: true }); clearTimeout(this.noticeTimer); this.noticeTimer = setTimeout(() => { this.ui.notice = '' }, 3200) }
  async next() {
    const { state, ui } = this; if (!this.alive) return
    if (state.result) { if (!ui.over) { ui.over = state.result; play(state.result.winner === this.home ? 'win' : 'lose', { ui: true }); this.onOver(state) } return }
    if (this.net) { if (!this.pumping && !ui.busy) this.turnTo(); return }
    while (ui.paused && this.alive) await wait(0.15)
    if (this.script) { const a = this.script.shift(); if (a) { await wait(0.12); this.commit(a) } return }
    const p = state.pending, side = p ? p.side : state.active
    if (!this.isHuman(side)) { ui.thinking = true; this.pick(null); const action = await this.ask(); ui.thinking = false; if (!this.alive) return; if (!await this.commit(action)) await this.commit(this.fallback()); return }
    if (this.seats > 1 && !p && ui.side !== side) { ui.side = side; this.pick(null); if (this.stage) { this.stage.rig.home(side ? Math.PI : 0); this.stage.rig.touched = -9e9 } } // the other player takes the table, from their own edge
    if (p) this.offer(p); else this.reselect(side)
    this.onStep({ type: 'ready' }); this.refresh()
  }
  /** Put a decision to this player. */
  offer(p) {
    const { state, ui } = this; if (ui.prompt?.id !== p.id && this.rang !== p.id) play(p.kind === 'reaction' ? 'alarm' : 'confirm', { ui: true }); this.rang = p.id; ui.prompt = p; if (p.by && this.stage) this.stage.attend(this.stage.spots([...this.stage.unitIds(state.units[p.by] ? p.by : modelOf(this.g(), p.by)?.unit), ...this.stage.unitIds(p.target || p.options[0]?.unit)]), { foot: p.kind === 'gambit' ? 0.55 : 0.36 })
  }
  reselect(side) { const u = this.state.units[this.ui.selected]; if (u && (u.gone || u.side !== side)) this.pick(null); else if (u) this.pick(u.id, { quiet: true, keep: true }) }
  fallback() { const p = this.state.pending; return p ? { type: 'respond', side: p.side, choice: p.kind === 'aftermath' ? { option: p.options[0] } : p.kind === 'gambit' ? { gambit: p.options[0] } : {} } : { type: this.state.phase === 'deploy' ? 'ready' : 'endPhase' } }
  /** The AI's next order, worked out off the main thread. Asking twice for the same position gives the same promise. */
  ask() {
    const key = this.state.actions.length; if (this.asked?.key === key) return this.asked.answer
    const answer = new Promise(resolve => {
      const local = () => import('../ai/brain.js').then(({ decide }) => resolve(decide(this.state))).catch(() => resolve(this.fallback()))
      try { this.worker ||= new Worker(new URL('../ai/worker.js', import.meta.url), { type: 'module' }) } catch { local(); return }
      const id = (this.job += 1); this.jobs.set(id, resolve); this.worker.onmessage = ({ data }) => { const done = this.jobs.get(data.id); this.jobs.delete(data.id); if (data.error) { console.error(data.error); local() } else done?.(data.action) }; this.worker.onerror = local; this.worker.postMessage({ id, state: this.state })
    })
    this.asked = { key, answer }; return answer
  }
  respond(choice) { const p = this.state.pending; if (p && this.isHuman(p.side)) return this.commit({ type: 'respond', side: p.side, choice }) }
  async mute(key, on) { if (this.net) return this.give({ type: 'mute', key, on }); act(this.state, { type: 'mute', side: this.state.pending?.side ?? this.me, key, on }); this.refresh() }
  endPhase() {
    if (!this.mine) return; const { ui, state } = this
    if (state.phase === 'deploy') { this.commit({ type: 'ready' }); return } if (ui.finished) { this.commit({ type: 'endPhase' }); return }
    if (ui.able && !ui.warn && settings.confirm) { ui.warn = true; play('pick', { ui: true }); setTimeout(() => { ui.warn = false }, 5000); return }
    this.commit({ type: 'endPhase' })
  }

  // ---------------------------------------------------------------- the interface's picture of the battle
  summary(g, u) {
    const models = alive(g, u), type = UNITS[u.type], ours = this.ours(u), mine = u.side === this.state.active && ours, phase = this.state.phase, o = mine && !this.state.pending && !u.gone && !u.joinedTo ? options(g, u) : {}, able = u.reserve ? Boolean(u.reserve.ready) && phase === 'move' && mine : phase === 'move' ? o.move === '' : phase === 'shoot' ? o.shoot === '' : phase === 'assault' ? o.charge === '' : false
    return { ours, by: this.net && !ours ? this.net.table.people[commanderOf(this.net.table, u.id)]?.name || 'The AI' : '', id: u.id, side: u.side, name: u.name, type: u.type, short: type.short || type.name, icon: type.icon, n: models.length, of: u.models.length, w: models.reduce((s, m) => s + Math.max(0, m.w), 0), most: u.models.reduce((s, id) => s + profile(this.state.models[id]).W, 0), status: STATUSES.filter(s => u.status[s]), combat: Boolean(u.combat), gone: u.gone, reserve: u.reserve ? { turn: u.reserve.turn || 1, ready: Boolean(u.reserve.ready) } : null, joined: u.joinedTo, able,
      leaders: u.models.map(id => this.state.models[id]).filter(m => m.home !== u.id && m.alive).map(m => ({ name: m.name, icon: UNITS[this.state.units[m.home].type].icon })), done: mine && !able && ['move', 'shoot', 'assault'].includes(phase) }
  }
  refresh() {
    const { state, ui } = this, g = this.g(); Object.assign(ui, { turn: state.turn, active: state.active, phase: state.phase, sub: state.sub }); ui.sides = state.sides.map((s, i) => ({ vp: s.vp, reactions: s.reactions, most: s.most, name: s.name, legion: s.legion, control: s.control, color: LEGIONS[s.legion].ui, emblem: LEGIONS[s.legion].emblem, legionUsed: s.legionUsed, mute: { ...s.mute }, index: i }))
    ui.units = Object.values(state.units).map(u => this.summary(g, u)); this.tally = Object.fromEntries(ui.units.map(u => [u.id, u])); ui.able = this.isHuman(state.active) && !state.pending ? ui.units.filter(u => u.side === state.active && u.able && !this.idle(g, u)).length : 0
    const claims = state.phase === 'deploy' ? new Map() : control(g), me = this.me
    ui.objectives = state.objectives.map(o => { const c = claims.get(o.id), who = c?.contested && c.side === null ? 'contested' : c?.side === me ? 'mine' : c?.side === 1 - me ? 'theirs' : null; return { id: o.id, name: o.name, kind: o.kind, x: o.x, y: o.y, done: o.done, from: o.from, only: o.only, who, contested: c?.contested, strength: c?.strength || [0, 0], worth: [0, 1].map(s => (o.only !== undefined && o.only !== s ? 0 : objectiveValue(g, o, s, c?.units[s] || []))) } })
    if (this.stage?.posts) for (const p of this.stage.posts) { const o = ui.objectives.find(x => x.id === p.id); p.lit.set(o.done ? '#201a14' : o.who === 'mine' ? this.tones.mine : o.who === 'theirs' ? this.tones.theirs : o.who === 'contested' ? INK.amber : INK.bone) }
    ui.can = ui.selected && state.units[ui.selected] ? options(g, state.units[ui.selected]) : {}; this.marks(); this.paint()
  }
  /** A unit that could act but has nothing useful to do (no target, no charge) should not hold up the phase. */
  idle(g, u) { const unit = this.state.units[u.id], foes = fielded(g, 1 - u.side); if (this.state.phase === 'assault') return !foes.some(f => chargeInfo(g, unit, f).ok); if (this.state.phase === 'shoot') return !foes.some(f => !f.combat && Object.keys(bestWeapons(g, { from: u.id, to: f.id, kind: 'shoot' })).length); return false }

  // ---------------------------------------------------------------- selecting and pointing
  pick(id, { quiet = false, keep = false } = {}) {
    const { ui, state } = this, u = state.units[id]; if (u?.joinedTo) id = u.joinedTo
    if (!keep) { ui.angle = 0; ui.wish = {} } this.clearPlan(); ui.selected = id && !state.units[id].gone ? id : null; ui.target = null; ui.inspect = null; ui.rush = false; this.planners = {}; this.targets = null; this.views = null
    ui.can = {}; ui.mode = ''; if (!ui.selected) { this.reaches = null; this.marks(); this.paint(); return }
    const g = this.g(), unit = state.units[ui.selected], can = ui.can = options(g, unit), own = unit.side === this.me && this.ours(unit)
    if (own && this.mine) ui.mode = state.phase === 'deploy' && !unit.reserve && unit.side === state.active ? 'place' : state.phase === 'move' ? (unit.reserve ? (unit.reserve.ready ? 'arrive' : '') : can.move === '' ? 'move' : '') : state.phase === 'shoot' && can.shoot === '' ? 'shoot' : state.phase === 'assault' && can.charge === '' ? 'charge' : ''
    if (!quiet) { play('pick', { ui: true }); this.onStep({ type: 'pick', unit: ui.selected }) }
    this.survey(); this.marks(); this.paint(); if (!quiet) this.frame()
  }
  /** If this unit has targets but none is on screen, bring the nearest into view together with it. */
  frame() {
    const s = this.stage, me = s?.centre(this.ui.selected); if (!me || !this.targets?.size) return; const [w, h] = s.scenery.size, foes = [...this.targets.keys()].map(id => ({ id, c: s.centre(id) })).filter(f => f.c)
    if (!foes.length || foes.some(({ c }) => { const [x, y, ok] = s.screen(c.x, c.y, 0.8); return ok && x > 30 && x < w - 30 && y > 70 && y < h - 90 })) return
    const near = foes.sort((a, b) => Math.hypot(a.c.x - me.x, a.c.y - me.y) - Math.hypot(b.c.x - me.x, b.c.y - me.y))[0]; s.attend([...s.spots(s.unitIds(this.ui.selected)), ...s.spots(s.unitIds(near.id))])
  }
  /** Work out what this unit could do: ground it can reach, enemies it can hurt. */
  survey() {
    const { ui, state } = this, g = this.g(), unit = state.units[ui.selected]; this.reaches = null; this.targets = null; const key = `${ui.selected}:${state.actions.length}`; if (!unit) return
    if (ui.mode === 'move' || ui.mode === 'reposition') setTimeout(() => { if (key !== `${this.ui.selected}:${this.state.actions.length}` || !this.stage) return; const t = this.stage.t, draw = p => outline(p.area(), t.cols, t.rows, t.cell); this.reaches = { move: draw(this.planner(false)) }; this.paint(); if (ui.mode === 'move' && !ui.can.rush) setTimeout(() => { if (key === `${this.ui.selected}:${this.state.actions.length}` && this.reaches) { this.reaches.rush = draw(this.planner(true)); this.paint() } }, 30) }, 20)
    if (ui.mode === 'shoot') this.targets = new Map(fielded(g, 1 - unit.side).filter(f => !f.combat).map(f => { const s = forecast(g, { from: unit.id, to: f.id, kind: 'shoot', wish: { ...ui.wish } }); return [f.id, s.firing ? s : null] }).filter(([, s]) => s))
    if (ui.mode === 'charge') this.targets = new Map(fielded(g, 1 - unit.side).map(f => [f.id, chargeInfo(g, unit, f)]).filter(([, c]) => c.ok))
    this.ranges()
  }
  planner(rush) { const { ui } = this, g = this.g(), unit = this.state.units[ui.selected], key = ui.mode === 'reposition' ? 'react' : rush ? 'rush' : 'move'; return (this.planners[key] ||= planner(g, unit, ui.mode === 'reposition' ? { max: majority(g, unit, 'I') } : { rush })) }
  ranges() {
    const s = this.stage, { ui } = this; if (!s?.reach) return; s.reach.clear(); const u = this.state.units[ui.selected]
    if (u && ui.mode === 'shoot') { const g = this.g(), ids = [...new Set(alive(g, u).flatMap(m => m.arms))].filter(id => WEAPONS[id].kind === 'ranged'), far = [...new Set(ids.map(id => rangeOf(profileOf(id))))].sort((a, b) => b - a).slice(0, 2), c = centroid(alive(g, u)); far.forEach((r, i) => s.reach.arc(c.x, c.y, r, rgb(INK.bone), { width: 0.06, alpha: i ? 0.3 : 0.5, style: 2, w: s.board.w, h: s.board.h })) }
    if (u && ui.mode === 'charge') { const g = this.g(), c = centroid(alive(g, u)); s.reach.arc(c.x, c.y, 12, rgb(INK.amber), { width: 0.06, alpha: 0.5, style: 2, w: s.board.w, h: s.board.h }) }
    s.reach.commit(); s.nudge = true
  }
  tap(probe, e) {
    const { ui, state } = this; if (!ui.ready) return; if (ui.busy) { this.stage.hurry(); return }
    const unit = probe.unit && state.units[probe.unit], own = unit && unit.side === this.me
    if (ui.mode === 'reposition') { if (probe.at) this.lock(probe.at); return }
    if (this.state.pending) { if (unit) ui.inspect = unit.id; return }
    if (unit && !own) { if (ui.mode === 'shoot' || ui.mode === 'charge') { if (ui.target === unit.id && this.go()) return; this.aim(unit.id) } else { ui.inspect = ui.inspect === unit.id ? null : unit.id; play('pick', { ui: true }) } return }
    if (own && unit.id !== ui.selected) { this.pick(unit.id); return }
    // The squad's own models reach over the ground in front of it. If ghosts are showing there, the click means that ground.
    const near = own && ui.mode === 'move' && (() => { if (!ui.plan) return true; const c = centroid(alive(this.g(), unit)); return Math.hypot(ui.plan.dest.x - c.x, ui.plan.dest.y - c.y) < 1.5 })()
    if (probe.at && ['move', 'place', 'arrive'].includes(ui.mode) && !near) { const c = ui.plan?.locked && ui.plan.dest; if (c && Math.hypot(c.x - probe.at.x, c.y - probe.at.y) < 1.4 && this.go()) return; this.lock(probe.at); void e; return }
    if (!unit) { if (ui.target || ui.inspect) { ui.target = null; ui.shot = ui.charge = null; ui.inspect = null; this.marks() } else this.pick(null) }
  }
  menu() { const { ui } = this; if (ui.plan?.locked || ui.target) this.cancel(); else if (ui.inspect) ui.inspect = null; else if (ui.mode !== 'reposition') this.pick(null) }
  cancel() { const { ui } = this; if (ui.mode === 'reposition') { if (ui.plan?.locked) { this.clearPlan(); return } ui.mode = ''; this.pick(null); ui.prompt = this.state.pending; return } if (ui.plan?.locked || ui.target) { this.clearPlan(); ui.target = null; ui.shot = ui.charge = null; this.marks(); play('pick', { ui: true }) } else if (ui.inspect) ui.inspect = null; else this.pick(null) }
  hover(probe) {
    const { ui } = this, unit = probe?.unit || null; if (ui.hovered !== unit) { ui.hovered = unit; if (['shoot', 'charge'].includes(ui.mode) && !ui.target) { if (unit && this.targets?.has(unit)) this.preview(unit); else { ui.shot = ui.charge = null; this.lines([]) } } }
    this.pointer = probe?.client; if (!ui.busy && ['move', 'place', 'arrive', 'reposition'].includes(ui.mode) && !ui.plan?.locked) { if (probe?.at && (!unit || unit === ui.selected)) this.propose(probe.at); else if (ui.plan) this.clearPlan() }
  }
  grab(e, grab) {
    const { ui } = this; if (e.button || ui.busy || !this.stage) return false; const p = this.stage.toTable(grab.from); if (!p) return false
    if (ui.plan?.locked && ['move', 'reposition'].includes(ui.mode)) { const m = ui.plan.models.find(q => Math.hypot(q.x - p.x, q.y - p.y) < q.r + 0.25); if (m) { this.held = m.id; return true } }
    if (ui.mode === 'place') { const hit = this.stage.probe(e.clientX, e.clientY); if (hit.unit === ui.selected) { this.held = 'unit'; return true } } return false
  }
  dragging(p) { const at = this.stage.probe(...p).at; if (!at) return; if (this.held === 'unit') { this.propose(at, { lock: true }); return } if (this.ui.plan) { this.overrides = { ...this.overrides, [this.held]: { x: at.x, y: at.y } }; this.propose(this.ui.plan.dest, { lock: true }) } }

  // ---------------------------------------------------------------- moving
  clearPlan() { this.ui.plan = null; this.overrides = {}; if (this.stage) { this.stage.armies?.setGhosts([]); this.stage.strips?.clear(); this.stage.strips?.commit(); this.stage.effects?.setLines([]); this.stage.nudge = true } }
  lock(at) { this.overrides = {}; this.propose(at, { lock: true }); play(this.ui.plan?.ok ? 'pick' : 'refuse', { ui: true }); if (this.ui.plan?.ok) { this.onStep({ type: 'lock' }); if (!settings.confirm && this.ui.mode === 'move') this.go() } }
  replan() { if (this.ui.plan) this.propose(this.ui.plan.dest, { lock: this.ui.plan.locked }) }
  setRush(on) { this.ui.rush = on; this.replan(); this.paint() }
  setFormation(id) { this.ui.formation = id; this.overrides = {}; this.replan() }
  turn(by) { this.ui.angle += by; this.overrides = {}; this.replan() }
  /** Preview the squad at a spot: ghosts, measured paths, cover, exposure and what it would hold. */
  propose(dest, { lock = false } = {}) {
    const { ui, state } = this, g = this.g(), unit = state.units[ui.selected]; if (!unit || !this.stage) return; const models = alive(g, unit), side = unit.side ? Math.PI / 2 : -Math.PI / 2; let plan
    if (ui.mode === 'place' || ui.mode === 'arrive') {
      const zone = ui.mode === 'place' ? zoneOf(g, unit) : entryZone(g, unit), spots = arrange(g, unit, dest, { formation: ui.formation, angle: side + ui.angle, allowed: (x, y, r) => inZone(zone, x, y, r), reachOut: 3 }); plan = { ok: Boolean(spots), reason: spots ? '' : ui.mode === 'place' ? 'No room for the squad there, or outside your deployment zone.' : 'No room for the squad there, or outside the entry area.', models: (spots || []).map(s => ({ ...s, path: null })), cost: 0, limit: 0 }
    } else {
      const c = centroid(models), away = Math.hypot(dest.x - c.x, dest.y - c.y), angle = ui.formation === 'keep' ? undefined : (away > 1.5 ? Math.atan2(dest.y - c.y, dest.x - c.x) : models[0].f) + ui.angle
      plan = this.planner(ui.rush).plan(dest, { formation: ui.formation, angle, overrides: this.overrides }); if (ui.mode === 'move' && !ui.rush && !ui.can.rush && plan.short && !Object.keys(this.overrides).length && away > plan.limit) plan.hint = 'Rush to go further'
    }
    plan.dest = { x: dest.x, y: dest.y }; plan.locked = lock; Object.assign(plan, this.weigh(g, unit, plan)); ui.plan = plan; this.drawPlan(plan, unit)
  }
  weigh(g, unit, plan) {
    if (!plan.models.length) return {}
    const cover = plan.models.map(m => areaAt(g.t, m.x, m.y)?.cls).filter(Boolean), spots = plan.models.map(m => ({ m: modelOf(g, m.id), x: m.x, y: m.y })), step = Math.ceil(spots.length / 4), sample = spots.filter((_, i) => !(i % step)), watchers = []
    for (const foe of fielded(g, 1 - unit.side)) { if (foe.combat) continue; const eyes = alive(g, foe), jump = Math.ceil(eyes.length / 4); let reach = 0; for (const m of eyes.slice(0, 2)) for (const id of m.arms) { const p = profileOf(id); if (p.kind === 'ranged') reach = Math.max(reach, rangeOf(p)) } if (sample.some(s => eyes.some((e, i) => !(i % jump) && Math.hypot(e.x - s.x, e.y - s.y) <= reach + 7 && canSee(g.t, body(e), { ...body(s.m), x: s.x, y: s.y })))) watchers.push({ id: foe.id, name: foe.name, ...centroid(eyes) }) }
    const old = spots.map(s => [s.m, s.m.x, s.m.y]); for (const s of spots) { s.m.x = s.x; s.m.y = s.y } const was = unit.placed; unit.placed = true; const holds = [...control(g)].filter(([, c]) => c.units[unit.side].includes(unit.id)).map(([id, c]) => ({ name: this.state.objectives.find(o => o.id === id).name, won: c.side === unit.side })); unit.placed = was; for (const [m, x, y] of old) { m.x = x; m.y = y }
    return { cover: cover.length, coverSave: cover.length ? Math.max(...cover.map(c => COVER[c])) : 0, watchers, holds }
  }
  drawPlan(plan, unit) {
    const s = this.stage, good = plan.ok ? (this.ui.rush ? rgb(INK.amber) : rgb(this.tones.mine)) : rgb(INK.red), g = this.g(); s.strips.clear(); const c = centroid(alive(g, unit)), end = plan.models.length ? centroid(plan.models) : plan.dest
    for (const m of plan.models) if (m.path?.length > 1) s.strips.line(m.path, good, { width: 0.035, alpha: 0.4, style: 2 })
    const lead = [...plan.models].filter(m => m.path?.length > 1).sort((a, b) => Math.hypot(a.x - end.x, a.y - end.y) - Math.hypot(b.x - end.x, b.y - end.y))[0]; if (lead) { s.strips.line(lead.path, good, { width: 0.1, style: 1 }); s.strips.arrow(lead.path, good, { width: 0.1 }) }
    s.strips.commit(); const f = Math.atan2(end.y - c.y, end.x - c.x), face = plan.models[0]?.path ? f : unit.side ? Math.PI / 2 : -Math.PI / 2; s.armies.setGhosts(plan.models.map(m => ({ id: m.id, x: m.x, y: m.y, f: face })), good)
    this.lines((plan.watchers || []).slice(0, 5).map(w => ({ from: [w.x, w.y, 1.6], to: [end.x, end.y, 1.2], color: rgb(this.tones.theirs), alpha: 0.45, width: 0.04, dash: 1 }))); s.nudge = true
  }
  lines(list) { const s = this.stage; if (!s?.effects) return; s.effects.setLines(list.map(l => ({ ...l, from: s.effects.ground({ x: l.from[0], y: l.from[1] }, l.from[2]), to: s.effects.ground({ x: l.to[0], y: l.to[1] }, l.to[2]) }))); s.nudge = true }
  /** Carry out whatever is lined up. */
  go() {
    const { ui } = this, p = ui.plan
    if (p?.locked && ['move', 'reposition', 'place', 'arrive'].includes(ui.mode)) {
      if (!p.ok) { this.refuse(p.reason || 'That move is not legal.'); return true }
      if (ui.mode === 'place') { const f = (this.state.units[ui.selected].side ? Math.PI / 2 : -Math.PI / 2) + ui.angle; const spot = { type: 'place', unit: ui.selected, spots: p.models.map(({ id, x, y }) => ({ id, x, y })), f }; play('tread', { x: p.dest.x, y: p.dest.y }); if (this.net) { this.give(spot); this.clearPlan(); return true } act(this.state, spot); this.clearPlan(); this.stage.settle(this.state); this.onSave(); this.refresh(); this.onStep({ type: 'placed' }); return true }
      play('confirm', { ui: true }); const id = ui.selected
      if (ui.mode === 'arrive') this.commit({ type: 'arrive', unit: id, spots: p.models.map(({ id: m, x, y }) => ({ id: m, x, y })) })
      else if (ui.mode === 'reposition') { ui.mode = ''; this.respond({ option: 'reposition', unit: id, moves: p.moves }) } else this.commit({ type: 'move', unit: id, moves: p.moves, rush: ui.rush }); return true
    }
    if (ui.target && ui.mode === 'shoot' && ui.shot?.firing) { play('confirm', { ui: true }); this.commit({ type: 'shoot', unit: ui.selected, target: ui.target, weapons: ui.shot.weapons }); return true }
    if (ui.target && ui.mode === 'charge' && ui.charge?.ok) { this.commit({ type: 'charge', unit: ui.selected, target: ui.target }); return true } return false
  }

  // ---------------------------------------------------------------- targets
  aim(id) { const { ui } = this; if (!this.targets?.has(id)) { const g = this.g(), u = this.state.units[ui.selected], f = this.state.units[id]; const why = ui.mode === 'charge' ? chargeInfo(g, u, f).reason : f.combat ? 'It is locked in combat.' : this.why(g, u, f); this.refuse(why); return } ui.target = id; play('pick', { ui: true }); this.preview(id); this.marks(); this.onStep({ type: 'aim', target: id }) }
  why(g, u, f) { const s = forecast(g, { from: u.id, to: f.id, kind: 'shoot', wish: this.ui.wish }); const worst = Object.entries(s.blocked).sort((a, b) => b[1] - a[1])[0]; return worst ? `No shot: ${worst[0]}.` : 'No weapon can reach that target.' }
  setWish(id, mode) { const w = { ...this.ui.wish }; if (w[id] === mode) delete w[id]; else w[id] = mode; this.ui.wish = w; this.survey(); if (this.ui.target) this.preview(this.ui.target); this.marks() }
  guns(u) { const g = this.g(), n = new Map(); for (const m of alive(g, u)) for (const id of new Set(m.arms)) if (WEAPONS[id].kind === 'ranged' && !WEAPONS[id].rules?.pistol) n.set(id, (n.get(id) || 0) + 1); return [...n].map(([id, count]) => ({ id, count, name: WEAPONS[id].name, modes: WEAPONS[id].modes?.map(m => m.name.split(', ')[1]) || null })) }
  preview(id) {
    const { ui, state } = this, g = this.g(), u = state.units[ui.selected], f = state.units[id]; if (!u || !f) return; const from = alive(g, u), to = alive(g, f), b = centroid(to)
    if (ui.mode === 'shoot') {
      const s = forecast(g, { from: u.id, to: id, kind: 'shoot', wish: { ...ui.wish } }), back = 1 - u.side === f.side && !f.status.stunned && f.reacted !== state.playerTurn && state.sides[f.side].reactions > 0; const answer = back && !f.combat && !isVehicle(g, f) ? forecast(g, { from: id, to: u.id, kind: 'return', reaction: true }) : null
      ui.shot = { ...s, id, of: to.length, answer: answer?.firing ? { damage: answer.damage, kills: answer.kills } : null, smoke: back && to.some(m => profile(m).rules?.smokescreen) }
      this.lines(from.filter((_, i) => !(i % Math.ceil(from.length / 6))).map(m => { const seen = to.some(t => sees(g, m, t)); return { from: [m.x, m.y, 1.4], to: [b.x, b.y, 1.2], color: rgb(seen ? this.tones.mine : INK.dim), alpha: seen ? 0.7 : 0.25, width: seen ? 0.035 : 0.025, dash: seen ? 0 : 1 } }))
    } else { const c = chargeInfo(g, u, f); ui.charge = { ...c, id, melee: meleeForecast(g, u, f), overwatch: state.sides[f.side].reactions > 0 && !f.status.stunned && f.reacted !== state.playerTurn && !f.combat ? forecast(g, { from: id, to: u.id, kind: 'overwatch', reaction: true, full: true, noCover: true }).kills : 0, of: to.length, mine: from.length, answers: state.sides[f.side].reactions > 0 && !f.status.stunned && f.reacted !== state.playerTurn }; const a = centroid(from); this.lines([{ from: [a.x, a.y, 0.8], to: [b.x, b.y, 0.8], color: rgb(INK.amber), alpha: 0.9, width: 0.09, dash: 1 }]) }
  }

  // ---------------------------------------------------------------- reactions that move
  startReposition(id) { const { ui } = this; ui.prompt = null; ui.selected = id; ui.mode = 'reposition'; ui.formation = 'keep'; ui.angle = 0; this.planners = {}; this.clearPlan(); this.survey(); this.marks(); this.paint(); this.stage.attend(this.stage.spots(this.stage.unitIds(id))) }

  // ---------------------------------------------------------------- shortcuts
  cycle(step = 1) { const list = this.ui.units.filter(u => u.side === this.me && u.ours && !u.gone && !u.joined && (this.state.phase === 'deploy' ? !u.reserve : u.able)), pool = list.length ? list : this.ui.units.filter(u => u.side === this.me && u.ours && !u.gone && !u.joined && !u.reserve); if (!pool.length) return; const i = pool.findIndex(u => u.id === this.ui.selected), u = pool[(i + step + pool.length) % pool.length]; this.pick(u.id); if (!u.reserve) { const c = this.stage.centre(u.id); if (c) { const [x, y, ok] = this.stage.screen(c.x, c.y); const [w, h] = this.stage.scenery.size; if (!ok || x < w * 0.12 || x > w * 0.88 || y < h * 0.12 || y > h * 0.72) this.stage.focusUnit(u.id) } } }
  focus(id, close) { this.stage.focusUnit(id || this.ui.selected, close) }
  toggle(what) { this.ui[what] = !this.ui[what]; this.views = null; this.paint() }
  withdraw() { this.commit({ type: 'withdraw', unit: this.ui.selected }) }
  nuncio() { this.commit({ type: 'nuncio', unit: this.ui.selected }) }
  attachTo(host) { this.commitQuiet({ type: 'attach', unit: this.ui.selected, to: host }) }
  detach(id) { this.commitQuiet({ type: 'detach', unit: id }) }
  commitQuiet(action) { if (this.net || this.state.phase !== 'deploy') { this.commit(action); return } const r = act(this.state, action); if (!r.ok) { this.refuse(r.reason); return } this.stage.settle(this.state); this.onSave(); this.refresh(); this.pick(action.type === 'attach' ? action.to : action.unit) }

  // ---------------------------------------------------------------- marking the table
  marks() {
    const s = this.stage; if (!s?.armies) return; const { ui, state } = this, mine = rgb(this.tones.mine), theirs = rgb(this.tones.theirs), me = this.me, by = this.tally
    s.watching = [...(state.units[ui.selected]?.models || []), ...(state.units[ui.target]?.models || [])]
    s.armies.setMarks(f => { const u = by[f.unit]; if (!u) return null; if (f.unit === ui.selected) return { style: 2, tint: mine, alpha: 1, high: 1 }; if (f.side !== me) { const can = this.targets?.has(f.unit); return { style: can ? 4 : 3, tint: theirs, alpha: can ? 1 : 0.5, high: f.unit === ui.target ? 1 : 0 } } const done = !u.ours || (state.active === me && state.phase !== 'deploy' && !u.able); return { style: done ? 5 : 1, tint: mine, alpha: done ? 0.35 : 0.7 } }); s.nudge = true
  }
  paint() {
    const s = this.stage; if (!s?.overlay) return; const { ui, state } = this, g = this.g(), o = s.overlay, m = state.mission, { mine, theirs } = this.tones, me = this.me; o.begin()
    if (state.phase === 'deploy') { o.zone(m.zones[me], mine, { alpha: 0.1 }); o.zone(m.zones[1 - me], theirs, { alpha: 0.04, hatch: true }) }
    if (ui.grid) o.grid()
    if (ui.sight && state.units[ui.selected]) { this.views ||= this.look(g); o.sight((i, j) => this.views[j * s.board.w + i], mine) }
    if (m.exit) { const isOpen = state.turn >= (m.exit.from || 1); o.zone(m.exit.poly, INK.green, { alpha: isOpen ? 0.14 : 0.05, dash: isOpen ? null : [0.8, 0.6] }) }
    if (ui.mode === 'arrive' && state.units[ui.selected]) o.zone(entryZone(g, state.units[ui.selected]), mine, { alpha: 0.18 })
    if (this.reaches?.rush && !ui.busy) o.loops(this.reaches.rush, INK.amber, { alpha: ui.rush ? 0.13 : 0, dash: ui.rush ? null : [0.35, 0.4], width: ui.rush ? 0.14 : 0.08 })
    if (this.reaches?.move && !ui.busy) o.loops(this.reaches.move, mine, { alpha: ui.rush ? 0 : 0.13, width: ui.rush ? 0.08 : 0.14, dash: ui.rush ? [0.35, 0.4] : null })
    for (const x of ui.objectives) if (!x.done) o.objective(x, x.who, { mine, theirs }, x.from && state.turn < x.from)
    for (const mark of state.strikes) o.shell(mark); o.end(); s.nudge = true
  }
  /** One-inch squares the selected unit can see. */
  look(g) { const { w, h } = g.board, out = new Uint8Array(w * h), models = alive(g, this.state.units[this.ui.selected]), eyes = [0, Math.floor(models.length / 2), models.length - 1].filter((v, i, a) => a.indexOf(v) === i).map(i => body(models[i])); for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) if (eyes.some(e => canSee(g.t, e, { x: i + 0.5, y: j + 0.5, r: 0.5, h: 1.75 }))) out[j * w + i] = 1; return out }

  // ---------------------------------------------------------------- acting it out
  float(unit, text, tone = '') { const c = this.stage?.centre(unit); if (!c || this.stage.skipping) return; const f = { id: (this.shown += 1), text, tone, x: c.x, y: c.y, up: c.tall + 0.9 + this.ui.floats.filter(q => q.unit === unit).length * 0.8, unit }; this.ui.floats.push(f); setTimeout(() => { const i = this.ui.floats.findIndex(q => q.id === f.id); if (i >= 0) this.ui.floats.splice(i, 1) }, 1900) }
  /** Keep counters in step with what has been shown so far. */
  track(e) {
    const { ui } = this, unitFor = id => { const m = this.state.models[id]; return this.tally[m?.unit] || this.tally[m?.home] }
    if (e.t === 'turn') { ui.turn = e.turn; ui.active = e.side; for (const s of ui.sides) s.reactions = s.index === e.side ? 0 : s.most }
    else if (e.t === 'phase') { ui.phase = e.phase === 'fight' ? 'assault' : e.phase; ui.sub = e.phase === 'fight' ? 'fight' : ''; ui.active = e.side; if (e.phase !== 'deploy') play('pick', { ui: true }) }
    else if (e.t === 'vp') { ui.sides[e.side].vp = e.total; play('vp', { ui: true }); this.say({ title: `+${e.points}`, sub: e.why, side: e.side, small: true }) }
    else if (e.t === 'reaction') { const u = this.tally[e.unit]; if (u) { ui.sides[u.side].reactions = Math.max(0, ui.sides[u.side].reactions - 1); this.float(e.unit, e.name, 'react') } }
    else if (e.t === 'status') { const u = this.tally[e.unit], name = STATUS_NAMES[e.status]; if (u) { u.status = e.on ? [...new Set([...u.status, e.status])] : u.status.filter(s => s !== e.status); this.float(e.unit, e.on ? name : `No longer ${name.toLowerCase()}`, e.on ? 'bad' : 'good') } }
    else if (e.t === 'wounded') { const u = unitFor(e.model); if (u) u.w = Math.max(0, u.w - e.d) } else if (e.t === 'healed') { const u = unitFor(e.model); if (u) u.w += 1 }
    else if (e.t === 'casualties') { const n = {}; for (const id of e.models) { const u = unitFor(id); if (u) { u.n = Math.max(0, u.n - 1); n[u.id] = (n[u.id] || 0) + 1 } } for (const [id, k] of Object.entries(n)) this.float(id, `−${k}`, 'loss') }
    else if (e.t === 'gone') { const u = this.tally[e.unit]; if (u) { if (e.how === 'fled') this.float(e.unit, 'Fled the field', 'bad'); u.gone = e.how } } else if (e.t === 'log') { ui.log.push(e.line); if (ui.log.length > 240) ui.log.splice(0, 60) }
    else if (e.t === 'charge') this.float(e.unit, 'Charge', 'react'); else if (e.t === 'objective') { const o = ui.objectives.find(x => x.id === e.id); if (o) { o.done = e.side + 1; const at = this.state.objectives.find(x => x.id === e.id); this.stage?.effects.explode(this.stage.effects.ground(at, 0.3), 3) } }
  }
  say(b) { this.ui.banner = { ...b, id: (this.shown += 1) }; clearTimeout(this.bannerTimer); this.bannerTimer = setTimeout(() => { this.ui.banner = null }, b.small ? 1900 : 1700) }
  async show(events) {
    for (const e of events) {
      if (!this.alive) return; while (this.ui.paused && this.alive) await wait(0.15); this.track(e); const quick = this.stage?.skipping
      if (e.t === 'story') { const id = (this.shown += 1); this.ui.story.push({ ...e, id }); setTimeout(() => { this.ui.story = this.ui.story.filter(s => s.id !== id) }, 16000); play('confirm', { ui: true }); if (!quick) await this.stage?.pause(0.5); continue }
      if (e.t === 'turn') { this.say({ title: `Turn ${e.turn}`, sub: this.state.sides[e.side].name, side: e.side }); play('turn', { ui: true }); if (!quick) await this.stage?.pause(0.9); continue }
      if (e.t === 'phase') { if (['fight'].includes(e.phase) && !quick) await this.stage?.pause(0.15); continue }
      if (e.t === 'roll') { await this.throw(e); continue }
      if (e.t === 'log' || e.t === 'ask') continue
      await this.stage?.perform(e); if (e.t === 'status' && !quick) await this.stage?.pause(0.28)
    }
  }
  /** Put a roll in the tray and hold it long enough to read. */
  async throw(e) {
    const quick = this.stage?.skipping, small = settings.pace === 'fast'; const r = { ...e, text: verdict(e), settled: quick || !e.dice.length }; this.ui.roll = r; if (quick) return
    if (!e.dice.length) { await this.stage.pause(0.55); return } const live = this.ui.roll, own = e.side
    await this.tray?.roll(e.dice, e.ok, own, { pace: small ? 9 : this.stage.pace, skip: () => this.stage.skipping }); live.settled = true; await nap(); await this.stage.pause(settings.pace === 'full' ? 0.85 : small ? 0.5 : 0.42)
  }
}

/** One plain line for the result of a roll. */
export function verdict(e) {
  const n = e.ok?.filter(Boolean).length, all = e.dice.length, s = k => (k === 1 ? '' : 's')
  switch (e.kind) {
    case 'hit': return `${n} of ${all} hit`
    case 'wound': return `${n} wound${s(n)}`
    case 'pierce': return n ? `${n} through the armour` : 'Nothing gets through'
    case 'save': return `${n} saved, ${all - n} through`
    case 'nosave': return `${e.count} go${e.count === 1 ? 'es' : ''} straight through`
    case 'check': return `${e.total} against ${e.target}: ${e.pass ? 'passed' : 'failed'}`
    case 'charge': return `${Math.max(...e.dice)}" ${e.pass ? 'is enough' : 'falls short'}`
    case 'overload': return all - n ? `${all - n} overload${s(all - n)}` : 'The weapons hold'
    case 'scatter': return e.hit ? 'On target' : 'Drifts off'
    case 'focus': return `Focus ${e.total}`
    case 'medic': return `${n} treated`
    case 'explode': return n ? 'It goes up' : 'The reactor holds'
    case 'reserve': return n ? 'They are here' : 'Delayed'
    case 'recovery': return n ? '2 off the next roll' : 'No help this time'
    case 'dangerous': case 'burden': return all - n ? `${all - n} hurt` : 'No one hurt'
    case 'repair': return n ? 'Repaired' : 'Still damaged'
    case 'rout': case 'pursue': return `${e.total ?? e.dice[0]} inches`
    default: return e.why || ''
  }
}
export const needText = e => (e.kind === 'check' ? `2D6, ${e.target} or less` : e.kind === 'charge' ? `Highest of 2D6, needs ${e.need}` : e.need ? (e.need > 6 ? 'Cannot succeed' : `${e.need}+`) : '')
export { inches }
