<script setup>
/** The battle screen. The table fills the window; panels appear only when they have something to say. */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { Battle, needText, PHASES } from './battle.js'
import { Stage } from '../gfx/stage.js'
import { DiceTray } from '../gfx/dice.js'
import { ambience, play, score, setEar, setVolumes } from '../audio.js'
import { settings } from '../store.js'
import { UNITS } from '../data/units.js'
import { TERMS } from '../data/glossary.js'
import { STATUS_NAMES } from '../engine/core.js'
import { soundOn, toggleSound } from '../../sounds.js'
import { musicOn } from '../../music.js'
import Icon from './Icon.vue'
import Prompt from './Prompt.vue'
import Sheet from './Sheet.vue'
import Settings from './Settings.vue'
import Minimap from './Minimap.vue'
import Coach from './Coach.vue'
import BattleLog from './BattleLog.vue'

const props = defineProps({ setup: Object, state: Object, meta: Object, script: Array, lead: String, tutorial: Boolean, net: Object, quiet: Boolean })
const emit = defineEmits(['save', 'over', 'leave', 'retry', 'drift', 'people', 'ready', 'howto'])
const canvas = ref(null), diceCanvas = ref(null), label = ref(null), coach = ref(null), minimap = ref(null)
const open = reactive({ log: false, settings: false, sheet: null, leave: false, goals: window.innerWidth > 760 })
let stage = null, tray = null
const battle = new Battle({ state: props.state, setup: props.setup, meta: props.meta, script: props.script, net: props.net, onSave: () => emit('save'), onOver: s => setTimeout(() => emit('over', s), 1500), onStep: e => { if (e.type === 'drift') emit('drift'); else coach.value?.step(e) } }), ui = battle.ui
if (import.meta.env.DEV) window.battle = battle

const mine = computed(() => ui.units.filter(u => u.side === ui.side && !u.joined).sort((a, b) => b.ours - a.ours)), foes = computed(() => ui.units.filter(u => u.side !== ui.side && !u.joined && !u.gone && !u.reserve))
const chosen = computed(() => ui.units.find(u => u.id === ui.selected)), looked = computed(() => ui.units.find(u => u.id === (ui.inspect || (ui.hovered !== ui.selected ? ui.hovered : null))))
const plates = computed(() => ui.units.filter(u => !u.gone && !u.reserve && !u.joined))
const phaseName = computed(() => (ui.phase === 'deploy' ? 'Deployment' : ui.phase === 'over' ? 'Over' : PHASES.find(p => p.id === ui.phase)?.name || 'Start')), yours = computed(() => battle.isHuman(ui.active))
const prey = computed(() => (ui.target || !['shoot', 'charge'].includes(ui.mode) ? [] : [...targets.value].map(([id, t]) => ({ id, name: ui.units.find(u => u.id === id)?.name, worth: ui.mode === 'shoot' ? t.damage : t.chance })).sort((a, b) => b.worth - a.worth).slice(0, 3)))
const targets = computed(() => { void ui.selected; void ui.mode; void ui.wish; void ui.busy; return battle.targets || new Map() })
const guns = computed(() => (ui.mode === 'shoot' && ui.selected && !ui.busy ? battle.guns(props.state.units[ui.selected]) : []))
const pct = v => `${Math.round(v * 100)}%`, one = v => (v < 0.05 ? '0' : v.toFixed(1))
const FORMS = [['block', 'Block'], ['line', 'Line'], ['loose', 'Spread out'], ['keep', 'Keep shape']]

// The line that tells you what a click will do.
const touch = matchMedia('(pointer: coarse)').matches, hint = computed(() => (touch ? advice.value?.replace(/^Click/, 'Tap') : advice.value)), advice = computed(() => {
  if (ui.over) return ''
  if (ui.busy) return ''
  if (ui.thinking) return props.net ? `The AI commands ${ui.sides[ui.active].name}.` : 'The enemy is deciding.'
  if (props.net && ui.waiting.length && !ui.prompt && (!battle.mine || ui.finished)) return `Waiting for ${names(ui.waiting)}.`
  if (!battle.mine && ui.mode !== 'reposition') return ''
  const u = chosen.value; if (u?.by && u.side === ui.side) return `${u.by} commands this squad.`
  if (ui.mode === 'reposition') return ui.plan?.locked ? 'Confirm to reposition.' : 'Click where this squad should step.'
  if (ui.phase === 'deploy') return u ? (ui.plan?.locked ? 'Click again to set them down.' : 'Click in your zone to place them, or drag the squad.') : 'Set out your force. Pick a squad to move it.'
  if (!u) return ui.able ? `${ui.able} ${ui.able === 1 ? 'unit' : 'units'} still to ${{ move: 'move', shoot: 'fire', assault: 'charge' }[ui.phase]}.` : { move: 'Everyone has moved.', shoot: 'No one else can fire.', assault: 'No charges left. End the phase to fight.' }[ui.phase] || ''
  if (u.side !== ui.side) return ''
  if (ui.mode === 'arrive') return ui.plan?.locked ? 'Click again to bring them on.' : 'Click inside the marked area to bring them on.'
  if (ui.mode === 'move') return ui.plan?.locked ? 'Click again to go. Drag any figure to adjust it.' : ui.rush ? 'Rushing: further, but no shooting or charging.' : 'Click where they should go.'
  if (ui.mode === 'shoot') return ui.target ? 'Click the target again to fire.' : targets.value.size ? 'Choose a target. The number is the wounds you can expect.' : 'Nothing in range and in sight.'
  if (ui.mode === 'charge') return ui.target ? 'Click the target again to charge.' : targets.value.size ? 'Choose who to charge.' : 'No enemy within 12 inches and in sight.'
  return ui.phase === 'move' ? ui.can.move : ui.phase === 'shoot' ? ui.can.shoot : ui.phase === 'assault' ? ui.can.charge : ''
})
const goText = computed(() => ({ move: ui.rush ? 'Rush' : 'Move', place: 'Place', arrive: 'Bring on', reposition: 'Reposition', shoot: 'Fire', charge: 'Charge' })[ui.mode])
const canGo = computed(() => !ui.busy && ((ui.plan?.locked && ui.plan.ok) || (ui.target && (ui.mode === 'shoot' ? ui.shot?.firing : ui.charge?.ok))))
const names = list => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0])
const endText = computed(() => (ui.finished ? 'Not finished after all' : ui.phase === 'deploy' ? 'Begin the battle' : ui.warn ? `${ui.able} not used. End anyway?` : { move: 'End movement', shoot: 'End shooting', assault: ui.sub === 'charge' ? 'Fight' : 'End assault' }[ui.phase] || 'End phase'))
const hosts = computed(() => (ui.phase === 'deploy' && chosen.value && UNITS[chosen.value.type].character ? mine.value.filter(u => u.id !== ui.selected && !u.reserve && !UNITS[u.type].character && !UNITS[u.type].vehicle && UNITS[u.type].role !== 'War-Engine' && !u.leaders.length) : []))
const riders = computed(() => (ui.phase === 'deploy' && ui.selected ? Object.values(props.state.units).filter(u => u.joinedTo === ui.selected) : []))

// Labels follow the figures every frame without going through Vue.
const els = new Map(), hold = (id, el) => { if (el) els.set(id, el); else els.delete(id) }
let ticks = 0
function follow(s) {
  const level = s.rig.level(), near = level < 0.24, far = level > 0.66
  for (const u of plates.value) { const el = els.get(u.id); if (!el) continue; const c = s.centre(u.id); if (!c) { el.style.visibility = 'hidden'; continue } const [x, y, ok] = s.screen(c.x, c.y, c.tall + 0.55), wanted = u.id === ui.selected || u.id === ui.hovered || u.id === ui.target || u.id === ui.inspect || targets.value.has(u.id), show = ok && (settings.labels || wanted) && (!near || wanted) && y > 78; el.style.visibility = show ? 'visible' : 'hidden'; if (show) el.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${far ? 0.86 : 1})` }
  for (const f of ui.floats) { const el = els.get(`f${f.id}`); if (el) { const [x, y, ok] = s.screen(f.x, f.y, f.up); el.style.visibility = ok ? 'visible' : 'hidden'; el.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)` } }
  if (label.value && ui.plan) { const at = ui.plan.models.length ? ui.plan.models.reduce((a, m) => ({ x: a.x + m.x / ui.plan.models.length, y: a.y + m.y / ui.plan.models.length }), { x: 0, y: 0 }) : ui.plan.dest, [x, y] = s.screen(at.x, at.y, 2.6); label.value.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)` }
  if (!(ticks++ % 9)) { minimap.value?.draw(s); setEar(s.rig.at.x + s.board.w / 2, s.rig.at.z + s.board.h / 2, s.rig.at.dist, s.rig.at.yaw); const v = far ? 2 : near ? 0 : 1; if (ui.view !== v) ui.view = v }
}

onMounted(async () => {
  setVolumes(settings)
  try { stage = new Stage(canvas.value, { quality: settings.quality, calm: settings.calm, particles: settings.particles, sound: play, onFrame: follow, onTap: (p, e) => battle.tap(p, e), onMenu: () => battle.menu(), onHover: p => battle.hover(p) }) } catch (error) { console.error(error); failed.value = true; return }
  if (import.meta.env.DEV) window.stage = stage
  tray = new DiceTray(diceCanvas.value, { sound: play }); await battle.mount(stage, tray); ambience(true); score('war'); coach.value?.begin(); emit('ready')
  window.addEventListener('keydown', key); window.addEventListener('keyup', lift)
})
onBeforeUnmount(() => { battle.destroy(); stage?.dispose(); tray?.dispose(); ambience(false); score(null); window.removeEventListener('keydown', key); window.removeEventListener('keyup', lift) })
const failed = ref(false)
watch(settings, () => { battle.tune(); setVolumes(settings) }); watch([soundOn, musicOn], () => { ambience(soundOn.value); score(musicOn.value ? 'war' : null) })

const PAN = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyQ: 'turnL', KeyE: 'turnR', PageUp: 'tiltU', PageDown: 'tiltD', Equal: 'in', NumpadAdd: 'in', Minus: 'out', NumpadSubtract: 'out' }
const busyUi = () => open.settings || open.sheet || open.leave
function key(e) {
  if (e.target.closest?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'Escape') { if (open.leave || open.settings || open.sheet || open.log) Object.assign(open, { leave: false, settings: false, sheet: null, log: false }); else battle.cancel(); return }
  if (busyUi()) return
  if (PAN[e.code]) { stage.rig.keys.add(PAN[e.code]); e.preventDefault(); return }
  if (e.repeat) return
  const done = () => e.preventDefault()
  if (e.code === 'Space' || e.code === 'Enter') { if (e.target.closest?.('button') && e.code === 'Enter') return; done(); if (ui.busy) stage.hurry(); else if (!battle.go() && !ui.selected && !ui.able && !ui.prompt) battle.endPhase() } else if (e.code === 'Tab') { done(); battle.cycle(e.shiftKey ? -1 : 1) } else if (e.code === 'KeyR' && ui.mode === 'move' && !ui.can.rush) battle.setRush(!ui.rush)
  else if (/^Digit[1-4]$/.test(e.code)) battle.setFormation(FORMS[+e.code[5] - 1][0]); else if (e.code === 'BracketLeft') battle.turn(-Math.PI / 8); else if (e.code === 'BracketRight') battle.turn(Math.PI / 8)
  else if (e.code === 'KeyF') ui.selected ? battle.focus(ui.selected, true) : stage.rig.home(ui.side ? Math.PI : 0); else if (e.code === 'KeyV') stage.rig.overview(); else if (e.code === 'Home') stage.rig.home(ui.side ? Math.PI : 0); else if (e.code === 'KeyG') battle.toggle('grid'); else if (e.code === 'KeyT') battle.toggle('sight'); else if (e.code === 'KeyL') open.log = !open.log; else if (e.code === 'KeyI' && (ui.inspect || ui.selected)) open.sheet = ui.inspect || ui.selected; else if (e.code === 'Backspace') battle.endPhase()
}
function lift(e) { if (PAN[e.code]) stage?.rig.keys.delete(PAN[e.code]) }
const roll = computed(() => ui.roll), chip = u => { if (u.reserve?.ready || !u.reserve) { battle.pick(u.id); if (!u.reserve && stage) { const c = stage.centre(u.id); if (c) stage.attend([c]) } } }
const statusTip = s => `${TERMS[s]?.[0]}. ${TERMS[s]?.[1]}`
const target = computed(() => ui.units.find(u => u.id === (ui.shot?.id || ui.charge?.id)))
</script>

<template>
  <div class="s-battle" :class="{ busy: ui.busy }">
    <div class="s-field"><canvas ref="canvas" aria-label="The battlefield"></canvas></div>
    <div v-if="failed" class="s-load"><div><h2>This device cannot draw the battlefield</h2><p>Saturnine needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration on.</p><button class="s-btn" @click="emit('leave')">Back</button></div></div>
    <Transition name="s-fade"><div v-if="!ui.ready && !failed" class="s-load"><div><h2>{{ props.state.mission.name }}</h2><p>{{ props.lead }}</p><div class="s-bar"><i :style="{ transform: `scaleX(${ui.loading.part})` }"></i></div><small>{{ ui.loading.text }}</small></div></div></Transition>

    <!-- dice -->
    <div class="s-dice s-plate" :class="{ show: roll }" :style="{ '--tone': roll ? ui.sides[roll.side]?.color : '' }"><div v-if="roll" class="t"><strong>{{ roll.title }}</strong><b v-if="needText(roll)" class="num">{{ needText(roll) }}</b><span>{{ roll.why }}</span></div><canvas ref="diceCanvas"></canvas><div v-if="roll" class="r"><strong :class="{ hid: !roll.settled }">{{ roll.text }}</strong><span v-for="m in roll.mods || []" :key="m">{{ m }}</span><span v-if="roll.special">{{ roll.special.at }}+: {{ roll.special.name }}</span></div></div>

    <template v-if="ui.ready">
      <!-- unit plates and floating results, in the world -->
      <div class="s-world" aria-hidden="true">
        <div v-for="u in plates" :key="u.id" :ref="el => hold(u.id, el)" class="s-flag" :class="{ foe: u.side !== ui.side, on: u.id === ui.selected || u.id === ui.target, done: u.done, far: ui.view === 2, can: targets.has(u.id) }">
          <span class="mark"><Icon :name="u.icon" :size="ui.view === 2 ? 17 : 15" /></span><i v-if="u.by && u.side === ui.side" class="by">{{ u.by }}</i><b class="num">{{ u.n > 1 || u.of > 1 ? u.n : u.w }}</b><Icon v-if="u.leaders.length" name="command" :size="12" /><Icon v-for="s in u.status" :key="s" :name="s" :size="14" class="bad" /><Icon v-if="u.combat" name="combat" :size="13" class="bad" />
          <em v-if="ui.mode === 'shoot' && targets.get(u.id)" class="num">{{ one(targets.get(u.id).damage) }}</em><em v-else-if="ui.mode === 'charge' && targets.get(u.id)" class="num">{{ pct(targets.get(u.id).chance) }}</em>
        </div>
        <div v-for="f in ui.floats" :key="f.id" :ref="el => hold(`f${f.id}`, el)" class="s-float" :class="f.tone"><span>{{ f.text }}</span></div>
        <div v-if="ui.plan" ref="label" class="s-measure" :class="{ no: !ui.plan.ok }">
          <template v-if="ui.plan.ok"><b v-if="ui.plan.limit" class="num">{{ ui.plan.cost.toFixed(1) }}" <small>of {{ ui.plan.limit }}"</small></b><b v-else>Here</b>
            <span v-if="ui.plan.cover" class="good"><Icon name="reaction" :size="13" /> {{ ui.plan.cover === ui.plan.models.length ? 'All' : `${ui.plan.cover} of ${ui.plan.models.length}` }} in {{ ui.plan.coverSave }}+ cover</span>
            <span v-for="h in ui.plan.holds" :key="h.name" class="good"><Icon name="hold" :size="13" /> {{ h.won ? 'Holds' : 'Contests' }} {{ h.name }}</span>
            <span v-if="ui.plan.watchers?.length" class="bad"><Icon name="eye" :size="13" /> {{ ui.plan.watchers.length }} {{ ui.plan.watchers.length === 1 ? 'enemy unit sees' : 'enemy units see' }} you here</span>
            <span v-if="ui.plan.rough">Rough ground: {{ ui.plan.rough === 2 ? 'dangerous, a 1 wounds' : '2" slower' }}</span><span v-if="ui.plan.hint">{{ ui.plan.hint }}</span></template>
          <template v-else><Icon name="close" :size="13" /> {{ ui.plan.reason }}</template>
        </div>
      </div>

      <!-- turn, phase and score -->
      <header class="s-top">
        <div v-for="s in ui.sides" :key="s.index" class="s-side" :class="{ foe: s.index !== ui.side, active: s.index === ui.active }" :style="{ order: s.index === ui.side ? 0 : 2 }">
          <Icon :legion="s.emblem" :size="26" /><div><strong class="num">{{ s.vp }}</strong><span>{{ s.name }}</span></div>
          <span class="s-pips" :title="`${s.reactions} of ${s.most} reactions left this turn`"><Icon v-for="n in s.most" :key="n" name="reaction" :size="14" :class="{ off: n > s.reactions }" /></span>
        </div>
        <div class="s-turn s-plate"><strong>{{ ui.phase === 'deploy' ? 'Deployment' : `Turn ${ui.turn} of ${ui.turns}` }}</strong>
          <ol v-if="ui.phase !== 'deploy'"><li v-for="p in PHASES" :key="p.id" :class="{ now: p.id === ui.phase, foe: !yours }"><Icon :name="p.icon" :size="13" /><span>{{ p.id === 'assault' && ui.sub === 'fight' ? 'Fight' : p.name }}</span></li></ol></div>
      </header>

      <!-- objectives and messages -->
      <section class="s-left">
        <div v-if="ui.objectives.length" class="s-goals"><button class="s-link" :aria-expanded="open.goals" @click="open.goals = !open.goals">Objectives</button>
          <ul v-if="open.goals"><li v-for="o in ui.objectives" :key="o.id" :class="[o.who, { gone: o.done }]"><button :title="o.contested ? `Contested, strength ${o.strength[ui.side]} to ${o.strength[1 - ui.side]}` : 'Show on the table'" @click="stage.attend([o], { force: true, dist: 24 })"><Icon :name="o.done ? 'done' : o.who === 'theirs' ? 'skull' : o.who === 'mine' ? 'hold' : o.who === 'contested' ? 'contested' : 'focus'" :size="15" /><span>{{ o.name }}</span><b v-if="!o.done" class="num">{{ o.from && ui.turn < o.from ? `turn ${o.from}` : o.worth[ui.side] || `−${o.worth[1 - ui.side]}` }}</b></button></li>
            <li v-if="props.state.mission.exit" class="exit"><button @click="stage.attend([{ x: props.state.mission.exit.poly.reduce((s, p) => s + p[0], 0) / 4, y: props.state.mission.exit.poly.reduce((s, p) => s + p[1], 0) / 4 }], { force: true, dist: 30 })"><Icon name="withdraw" :size="15" /><span>{{ props.state.mission.exit.name }}</span><b class="num">{{ ui.turn < props.state.mission.exit.from ? `turn ${props.state.mission.exit.from}` : `${props.state.mission.exit.vp} each` }}</b></button></li></ul></div>
        <TransitionGroup name="s-fade"><button v-for="s in ui.story.slice(-2)" :key="s.id" class="s-story s-plate" title="Dismiss" @click="ui.story = ui.story.filter(x => x.id !== s.id)"><strong>{{ s.who }}</strong><span>{{ s.text }}</span></button></TransitionGroup>
        <Coach ref="coach" :battle="battle" :tutorial="props.tutorial" />
      </section>

      <!-- tools -->
      <nav class="s-tools" aria-label="Battle tools">
        <button class="s-btn icon" title="Battle log (L)" aria-label="Battle log" :class="{ on: open.log }" @click="open.log = !open.log"><Icon name="log" /></button>
        <button class="s-btn icon wide" title="What the selected unit can see (T)" aria-label="Show what the selected unit can see" :class="{ on: ui.sight }" @click="battle.toggle('sight')"><Icon name="eye" /></button>
        <button class="s-btn icon wide" title="Six inch grid (G)" aria-label="Six inch grid" :class="{ on: ui.grid }" @click="battle.toggle('grid')"><Icon name="grid" /></button>
        <button class="s-btn icon wide" title="Whole table (V)" aria-label="See the whole table" @click="stage.rig.overview()"><Icon name="map" /></button>
        <button v-if="!battle.seats" class="s-btn icon" title="Pause" aria-label="Pause" :class="{ on: ui.paused }" @click="ui.paused = !ui.paused"><Icon :name="ui.paused ? 'play' : 'pause'" /></button>
        <button class="s-btn icon wide" :title="soundOn ? 'Turn sound off' : 'Turn sound on'" :aria-pressed="soundOn" @click="toggleSound"><Icon :name="soundOn ? 'sound' : 'silent'" /></button>
        <button v-if="props.net" class="s-btn icon" title="Who is at the table" aria-label="Who is at the table" @click="emit('people')"><Icon name="people" /></button>
        <button class="s-btn icon" title="How to play" aria-label="How to play" @click="emit('howto')"><Icon name="help" /></button>
        <button class="s-btn icon" title="Settings" aria-label="Settings" @click="open.settings = true"><Icon name="gear" /></button>
        <button class="s-btn icon" title="Leave the battle" aria-label="Leave the battle" @click="open.leave = true"><Icon name="exit" /></button>
      </nav>

      <!-- targeting -->
      <Transition name="s-fade"><aside v-if="(ui.shot || ui.charge?.ok) && target && !ui.busy && !ui.prompt" class="s-aim s-plate">
        <h3>{{ target.name }}</h3>
        <template v-if="ui.shot && ui.mode === 'shoot'">
          <p class="big"><b class="num">{{ one(ui.shot.kills) }}</b> of {{ ui.shot.of }} likely to fall <small class="num">({{ one(ui.shot.damage) }} wounds)</small></p>
          <ul class="facts"><li><Icon name="shoot" :size="14" /> {{ ui.shot.firing }} of {{ ui.shot.total }} can fire, {{ ui.shot.gap.toFixed(0) }}" away</li>
            <li v-if="ui.shot.cover" class="bad"><Icon name="reaction" :size="14" /> {{ ui.shot.cover > 0.99 ? 'All' : pct(ui.shot.cover) }} in {{ ui.shot.coverSave }}+ cover</li><li v-else class="good"><Icon name="eye" :size="14" /> In the open</li>
            <li v-if="ui.shot.snap" class="bad"><Icon name="suppressed" :size="14" /> Snap shots: {{ ui.shot.snap }}</li><li v-for="(n, why) in ui.shot.blocked" :key="why" class="dim">{{ n }} held back: {{ why }}</li>
            <li v-if="ui.shot.kills >= ui.shot.panicAt * 0.8 && ui.shot.panicTarget" class="good"><Icon name="routed" :size="14" /> {{ ui.shot.panicAt }} losses force a panic check on {{ ui.shot.panicTarget }}</li>
            <li v-if="ui.shot.self > 0.15" class="bad"><Icon name="stunned" :size="14" /> Overload may cost you {{ one(ui.shot.self) }} wounds</li>
            <li v-if="ui.shot.answer" class="bad"><Icon name="reaction" :size="14" /> Could return fire: about {{ one(ui.shot.answer.kills) }} of yours</li><li v-if="ui.shot.smoke" class="bad"><Icon name="reaction" :size="14" /> Could raise a smokescreen</li></ul>
          <table class="s-table"><thead><tr><th>Weapon</th><th title="Dice rolled">Shots</th><th title="Roll needed to hit">Hit</th><th title="Roll needed to wound">Wound</th><th title="Their best save against it">Save</th></tr></thead><tbody><tr v-for="l in ui.shot.lines" :key="l.name"><td>{{ l.count }} × {{ l.name }}</td><td>{{ l.shots }}</td><td>{{ l.need ? `${l.need}+` : 'Auto' }}</td><td>{{ l.wound ? (l.wound > 6 ? '–' : `${l.wound}+`) : 'Armour' }}</td><td>{{ l.save ? `${l.save.need}+` : 'None' }}</td></tr></tbody></table>
          <p v-for="n in ui.shot.notes" :key="n" class="note">{{ n }}</p>
          <div v-for="w in guns.filter(x => x.modes || guns.length > 1)" :key="w.id" class="s-modes"><span>{{ w.name }}</span><button v-for="(m, i) in w.modes || []" :key="m" class="s-btn small" :class="{ on: ui.wish[w.id] === i }" @click="battle.setWish(w.id, i)">{{ m }}</button><button class="s-btn small" :class="{ on: ui.wish[w.id] === 'hold' }" @click="battle.setWish(w.id, 'hold')">Hold fire</button></div>
        </template>
        <template v-else-if="ui.charge?.ok">
          <p class="big"><b class="num">{{ pct(ui.charge.chance) }}</b> to reach them</p>
          <ul class="facts"><li><Icon name="charge" :size="14" /> {{ ui.charge.gap.toFixed(1) }}" away, {{ ui.charge.setup }}" set-up move, then {{ ui.charge.need ? `${ui.charge.need} or more on the higher of two dice` : 'no roll needed' }}</li><li class="good">First round: about {{ one(ui.charge.melee.deal.kills) }} of theirs fall</li><li class="bad">About {{ one(ui.charge.melee.take.kills) }} of yours fall</li>
            <li v-if="ui.charge.melee.first < ui.charge.melee.second" class="bad">They strike first</li><li v-if="ui.charge.disordered" class="bad">Disordered: no set-up move and no charge bonus</li><li v-if="ui.charge.answers" class="bad"><Icon name="reaction" :size="14" /> {{ ui.charge.overwatch ? `If they fire overwatch, about ${one(ui.charge.overwatch)} of yours fall first` : 'They can still react' }}</li><li class="dim">A failed charge risks being stunned.</li></ul>
        </template>
      </aside></Transition>

      <!-- the selected unit, or whoever the pointer is over -->
      <section class="s-roster" aria-label="Your units"><button v-for="u in mine" :key="u.id" class="s-chip" :class="{ mate: !u.ours, on: u.id === ui.selected, done: u.done, gone: u.gone, wait: u.reserve }" :disabled="Boolean(u.gone)" :title="`${u.name}${u.by ? `, commanded by ${u.by}` : ''}${u.gone ? `, ${u.gone}` : u.reserve ? (u.reserve.ready ? ', ready to arrive' : `, in reserve until turn ${u.reserve.turn}`) : `, ${u.n} of ${u.of}`}${u.status.map(s => `, ${STATUS_NAMES[s].toLowerCase()}`).join('')}`" @click="chip(u)" @dblclick="battle.focus(u.id, true)">
        <Icon :name="u.gone ? (u.gone === 'withdrawn' ? 'withdraw' : 'skull') : u.icon" :size="20" /><b class="num">{{ u.gone ? '' : u.of > 1 ? u.n : u.w }}</b><i><u :style="{ transform: `scaleX(${u.gone ? 0 : u.w / u.most})` }"></u></i><Icon v-if="u.status.length || u.combat" :name="u.status[0] || 'combat'" :size="12" class="st" /><Icon v-else-if="u.reserve" name="reserve" :size="12" class="st" /><Icon v-else-if="u.able && ui.phase !== 'deploy'" name="next" :size="12" class="st go" /></button></section>

      <section v-if="chosen && !ui.busy" class="s-unit s-plate" :class="{ foe: chosen.side !== ui.side }">
        <button class="name" title="Open the datasheet (I)" @click="open.sheet = chosen.id"><Icon :name="chosen.icon" :size="22" /><h3>{{ chosen.name }}</h3></button>
        <p class="num">{{ chosen.of > 1 ? `${chosen.n} of ${chosen.of} standing` : `${chosen.w} of ${chosen.most} wounds` }}<template v-if="chosen.leaders.length">, led by {{ chosen.leaders.map(l => l.name).join(' and ') }}</template></p>
        <p v-if="chosen.status.length || chosen.combat" class="st"><span v-for="s in [...chosen.status, ...(chosen.combat ? ['combat'] : [])]" :key="s" class="s-tag" :title="statusTip(s)"><Icon :name="s" :size="14" /> {{ TERMS[s][0] }}</span></p>
        <div class="row"><button class="s-link" @click="open.sheet = chosen.id">Datasheet</button><button class="s-link" @click="battle.focus(chosen.id, true)">Look closer</button></div>
        <div v-if="ui.team.length && chosen.ours && chosen.side === ui.side && !chosen.gone" class="s-modes"><span>Hand to</span><button v-for="p in ui.team" :key="p.id" class="s-btn small" @click="battle.hand(chosen.id, p.id)">{{ p.name }}</button></div>
      </section>
      <section v-if="looked && !ui.shot && !ui.charge && !ui.busy" class="s-look s-plate" :class="{ foe: looked.side !== ui.side }"><h4><Icon :name="looked.icon" :size="16" /> {{ looked.name }}</h4><p class="num">{{ looked.short }}, {{ looked.of > 1 ? `${looked.n} of ${looked.of}` : `${looked.w} of ${looked.most} wounds` }}</p><p v-for="s in looked.status" :key="s" class="bad">{{ TERMS[s][0] }}. {{ TERMS[s][1] }}</p><button v-if="ui.inspect" class="s-link" @click="open.sheet = looked.id">Datasheet</button></section>

      <!-- actions -->
      <footer class="s-act">
        <Transition name="s-fade"><p v-if="ui.notice" class="s-notice" role="alert">{{ ui.notice }}</p></Transition>
        <p v-if="hint" class="s-hint" :class="{ think: ui.thinking }">{{ hint }}</p>
        <div v-if="ui.busy && !ui.over" class="s-hurry"><button class="s-btn small" @click="stage.hurry()"><Icon name="skip" :size="15" /> Skip <span class="s-key">Space</span></button></div>
        <div v-else-if="(battle.mine || ui.mode === 'reposition') && chosen && chosen.side === ui.side" class="s-row">
          <template v-if="['move', 'place', 'arrive', 'reposition'].includes(ui.mode)">
            <button v-if="ui.mode === 'move'" class="s-btn" :class="{ on: ui.rush }" :disabled="Boolean(ui.can.rush)" :title="ui.can.rush || 'Move further, but no shooting or charging this turn (R)'" @click="battle.setRush(!ui.rush)"><Icon name="rush" :size="17" /> Rush</button>
            <span class="s-forms" role="group" aria-label="Formation"><button v-for="([id, name], i) in FORMS" :key="id" class="s-btn icon" :class="{ on: ui.formation === id }" :title="`${name} (${i + 1})`" :aria-label="name" @click="battle.setFormation(id)"><Icon :name="id" :size="17" /></button><button class="s-btn icon" title="Turn left ([)" aria-label="Turn formation left" @click="battle.turn(-Math.PI / 8)"><Icon name="turnL" :size="17" /></button><button class="s-btn icon" title="Turn right (])" aria-label="Turn formation right" @click="battle.turn(Math.PI / 8)"><Icon name="turnR" :size="17" /></button></span>
          </template>
          <button v-for="t in prey" :key="t.id" class="s-btn small" :title="ui.mode === 'shoot' ? 'Expected wounds' : 'Chance to reach them'" @click="battle.aim(t.id); stage.attend(stage.spots(stage.unitIds(t.id)))">{{ t.name }} <b class="num gold">{{ ui.mode === 'shoot' ? one(t.worth) : pct(t.worth) }}</b></button>
          <button v-if="ui.can.withdraw === ''" class="s-btn gold" @click="battle.withdraw()"><Icon name="withdraw" :size="17" /> Withdraw</button><button v-if="ui.can.nuncio === ''" class="s-btn" title="An officer steadies this squad over the vox. Once a turn, before anyone moves." @click="battle.nuncio()"><Icon name="nuncio" :size="17" /> Steady them</button>
          <span v-if="ui.team.length && chosen.ours && !chosen.gone" class="s-modes hand"><span>Hand to</span><button v-for="p in ui.team" :key="p.id" class="s-btn small" @click="battle.hand(chosen.id, p.id)">{{ p.name }}</button></span><span v-if="hosts.length" class="s-modes"><span>Join</span><button v-for="h in hosts" :key="h.id" class="s-btn small" @click="battle.attachTo(h.id)">{{ h.name }}</button></span><button v-for="r in riders" :key="r.id" class="s-btn small" @click="battle.detach(r.id)">Detach {{ r.name }}</button>
          <button v-if="goText && (ui.plan?.locked || ui.target)" class="s-btn gold go" :disabled="!canGo" @click="battle.go()">{{ goText }} <span class="s-key">Space</span></button><button v-if="ui.plan?.locked || ui.target || ui.mode === 'reposition'" class="s-btn" @click="battle.cancel()">Cancel</button>
        </div>
      </footer>

      <!-- corner: map and end of phase -->
      <section class="s-corner"><Minimap ref="minimap" :battle="battle" />
        <button v-if="ui.away" class="s-btn gold end" @click="emit('people')">You stepped away</button><button v-if="battle.mine" class="s-btn end" :class="{ gold: !ui.finished && (!ui.able || ui.phase === 'deploy'), red: ui.warn }" @click="battle.endPhase()">{{ endText }}</button><button v-if="battle.mine && ui.phase !== 'deploy' && ui.able" class="s-btn small cyc" @click="battle.cycle(1)">Next unit <span class="s-key">Tab</span></button><span v-if="ui.thinking" class="s-think">{{ ui.sides[ui.active]?.name }}</span></section>

      <Transition name="s-fade"><div v-if="ui.banner" :key="ui.banner.id" class="s-banner" :class="{ small: ui.banner.small, foe: ui.banner.side !== ui.side }"><strong>{{ ui.banner.title }}</strong><span>{{ ui.banner.sub }}</span></div></Transition>
      <Prompt v-if="ui.prompt && !ui.busy" :battle="battle" />
      <BattleLog v-if="open.log" :battle="battle" @close="open.log = false" />
      <Sheet v-if="open.sheet" :battle="battle" :unit="open.sheet" @close="open.sheet = null" />
      <Settings v-if="open.settings" :battle="battle" @close="open.settings = false" />
      <div v-if="open.leave" class="s-shade" @click.self="open.leave = false"><div class="s-plate s-ask"><h2>Leave the battle?</h2><p v-if="props.net">Your seat is kept, and the start page brings you back here. The others wait for you unless you hand your squads over: use the people button first.</p><p v-else-if="!props.script">It is saved after every order. You can carry on from here later.</p><div class="row"><button class="s-btn gold" @click="emit('leave')">Leave</button><button v-if="!props.script && !props.net && battle.seats" class="s-btn" @click="emit('retry')">Start again</button><button v-if="battle.mine && ui.phase !== 'deploy'" class="s-btn red" @click="open.leave = false; battle.commit({ type: 'concede', side: ui.side })">Concede</button><button class="s-btn" @click="open.leave = false">Stay</button></div></div></div>
    </template>
  </div>
</template>

<style> .s-world { pointer-events: none; overflow: hidden; }
.s-load { position: absolute; inset: 0; z-index: 60; display: grid; place-items: center; padding: 24px; background: radial-gradient(ellipse at 50% 40%, #2a2019, #0c0a09 70%); text-align: center; } .s-load > div { width: min(100%, 460px); display: grid; gap: 14px; justify-items: center; } .s-load h2 { font-size: clamp(1.8em, 5vw, 2.8em); } .s-load p { color: var(--soft); font-size: 1.15em; } .s-load small { color: var(--dim); } .s-bar { width: 100%; height: 3px; background: var(--steel); overflow: hidden; } .s-bar i { display: block; height: 100%; background: var(--gold); transform-origin: 0 0; transition: transform .3s; }

.s-flag, .s-float, .s-measure { position: absolute; left: 0; top: 0; will-change: transform; }
.s-flag { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px 2px 3px; color: var(--mine); background: rgba(17, 15, 13, .82); border-bottom: 2px solid currentColor; font-weight: 700; font-size: .86em; line-height: 1.1; white-space: nowrap; } .s-flag .mark { display: grid; place-items: center; width: 21px; height: 21px; border-radius: 50%; color: #17130e; background: var(--mine); }
.s-flag.foe { color: var(--theirs); } .s-flag.foe .mark { border-radius: 0; background: var(--theirs); transform: rotate(45deg) scale(.82); } .s-flag.foe .mark svg { transform: rotate(-45deg); } .s-flag.done { opacity: .62; } .s-flag.on { background: rgba(60, 48, 30, .94); box-shadow: 0 0 0 1px currentColor; } .s-flag.far { padding-right: 6px; } .s-flag em { padding-left: 5px; border-left: 1px solid var(--line); color: var(--ink); font-style: normal; } .s-flag .bad { color: #ff9c7f; }
.s-float span { display: block; padding: 1px 8px; font-weight: 800; font-size: 1.1em; color: var(--ink); background: rgba(14, 12, 10, .72); animation: s-rise 1.9s ease-out both; white-space: nowrap; } .s-float.loss span { color: #ff8f73; font-size: 1.5em; background: none; text-shadow: 0 1px 3px #000, 0 0 8px #000; } .s-float.bad span { color: #ffb08f; } .s-float.good span { color: #b9e29e; } .s-float.react span { color: var(--goldhi); }
@keyframes s-rise { 0% { opacity: 0; transform: translateY(8px); } 14% { opacity: 1; transform: none; } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-22px); } }
.s-measure { display: grid; gap: 1px; padding: 5px 10px; background: rgba(17, 15, 13, .86); border-left: 2px solid var(--mine); font-size: .9em; white-space: nowrap; } .s-measure b { font-size: 1.15em; } .s-measure b small { color: var(--soft); font-weight: 500; } .s-measure.no { display: flex; align-items: center; gap: 5px; border-color: var(--blood); color: #ffb7a1; } .s-measure span { display: flex; align-items: center; gap: 5px; color: var(--soft); }
.sat .good { color: #b5dc98; } .sat .bad { color: #ffab8d; } .sat .dim { color: var(--dim); }

.s-top { position: absolute; top: 0; left: 50%; transform: translateX(-50%); display: flex; align-items: flex-start; gap: 10px; pointer-events: none; } .s-top > * { pointer-events: auto; }
.s-turn { order: 1; --cut: 12px; padding: 9px 22px 8px; text-align: center; clip-path: polygon(0 0, 100% 0, 100% calc(100% - var(--cut)), calc(100% - var(--cut)) 100%, var(--cut) 100%, 0 calc(100% - var(--cut))); } .s-turn::before { clip-path: polygon(0 0, 100% 0, 100% calc(100% - var(--cut)), calc(100% - var(--cut)) 100%, var(--cut) 100%, 0 calc(100% - var(--cut))); inset: 0 1px 1px; } .s-turn strong { font: 600 1.06em var(--head); }
.s-turn ol { display: flex; gap: 4px; margin: 5px 0 0; padding: 0; list-style: none; } .s-turn li { display: flex; align-items: center; gap: 4px; padding: 2px 9px; color: var(--dim); font-size: .86em; font-weight: 600; } .s-turn li.now { color: #1a130a; background: var(--mine); } .s-turn li.now.foe { background: var(--theirs); }
.s-side { display: flex; align-items: center; gap: 9px; min-width: 178px; padding: 8px 12px; color: var(--mine); background: linear-gradient(180deg, rgba(20, 17, 15, .92), rgba(20, 17, 15, .6)); border-bottom: 2px solid transparent; } .s-side.foe { color: var(--theirs); flex-direction: row-reverse; text-align: right; } .s-side.active { border-color: currentColor; } .s-side div { display: grid; line-height: 1.05; } .s-side strong { font: 700 1.5em var(--text); } .s-side span { color: var(--soft); font-size: .84em; } .s-pips { display: flex; gap: 2px; margin-left: auto; } .s-side.foe .s-pips { margin: 0 auto 0 0; } .s-pips svg { color: var(--goldhi); } .s-pips svg.off { color: var(--steel); }

.s-left { position: absolute; top: 14px; left: 14px; display: grid; gap: 10px; justify-items: start; width: min(290px, 42vw); pointer-events: none; } .s-left > * { pointer-events: auto; } .s-goals .s-link { text-decoration: none; color: var(--soft); font-weight: 700; text-shadow: 0 1px 4px #000; } .s-goals ul { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; }
.s-goals li button { display: flex; align-items: center; gap: 7px; min-width: 190px; padding: 4px 9px; border: 0; border-left: 2px solid var(--dim); background: rgba(17, 15, 13, .74); color: var(--ink); text-align: left; cursor: pointer; } .s-goals li button:hover { background: rgba(48, 41, 32, .9); } .s-goals li span { flex: 1; } .s-goals li b { color: var(--goldhi); } .s-goals li.mine button { border-color: var(--mine); } .s-goals li.mine svg { color: var(--mine); } .s-goals li.theirs button { border-color: var(--theirs); } .s-goals li.theirs svg { color: var(--theirs); } .s-goals li.contested button { border-color: #ffa94f; border-left-style: dashed; } .s-goals li.gone { opacity: .5; } .s-goals li.exit svg { color: var(--green); }
.s-story { display: grid; gap: 3px; width: 100%; padding: 11px 15px; border: 0; color: var(--ink); text-align: left; cursor: pointer; } .s-story strong { color: var(--gold); font-size: .88em; }

.s-act .hand { display: none; } @media (max-width: 760px) { .s-act .hand { display: flex; margin: 0; padding: 3px 8px; background: rgba(17, 15, 13, .8); } .s-unit > .s-modes { display: none; } }
.s-chip.mate { border-top-style: dotted; background: rgba(24, 21, 18, .6); color: var(--soft); } .s-flag .by { font-style: normal; font-weight: 500; color: var(--ink); }
.s-tools { position: absolute; top: 12px; right: 12px; display: flex; gap: 5px; }
.s-aim { position: absolute; top: 66px; right: 14px; width: 318px; max-height: calc(100% - 330px); overflow: auto; padding: 14px 16px 15px; } .s-aim h3 { font-size: 1.08em; } .s-aim .big { margin: 5px 0 6px; font-size: 1.08em; } .s-aim .big b { color: var(--goldhi); font-size: 1.6em; } .s-aim .big small { color: var(--dim); } .s-aim .facts { display: grid; gap: 3px; margin: 0 0 8px; padding: 0; list-style: none; font-size: .95em; } .s-aim .facts li { display: flex; align-items: flex-start; gap: 6px; } .s-aim .facts svg { flex: none; margin-top: 2px; } .s-aim .s-table { font-size: .9em; } .s-aim .note { margin-top: 4px; color: var(--soft); font-size: .88em; }

.s-roster { position: absolute; left: 12px; bottom: 12px; display: flex; gap: 4px; max-width: 46vw; flex-wrap: wrap; } .s-chip { position: relative; display: grid; justify-items: center; align-content: center; gap: 1px; width: 50px; height: 56px; padding: 0; border: 0; border-top: 2px solid var(--mine); background: rgba(24, 21, 18, .88); color: var(--ink); cursor: pointer; } .s-chip:hover { background: #3a332b; } .s-chip.on { background: #57492f; color: var(--goldhi); } .s-chip b { font-size: .92em; line-height: 1; } .s-chip i { width: 34px; height: 3px; margin-top: 2px; background: #000; overflow: hidden; } .s-chip u { display: block; height: 100%; background: var(--mine); transform-origin: 0 0; transition: transform .4s; } .s-chip.done { opacity: .62; border-color: var(--dim); } .s-chip.gone { opacity: .35; cursor: default; } .s-chip.wait { border-top-style: dashed; } .s-chip .st { position: absolute; top: 3px; right: 3px; color: #ffa684; } .s-chip .st.go { color: var(--goldhi); }
.s-unit { position: absolute; left: 12px; bottom: 80px; width: 266px; padding: 12px 15px 10px; } .s-unit .name { display: flex; align-items: center; gap: 8px; padding: 0; border: 0; background: none; color: var(--mine); text-align: left; cursor: pointer; } .s-unit.foe .name { color: var(--theirs); } .s-unit h3 { font-size: 1.06em; } .s-unit p { margin-top: 4px; color: var(--soft); font-size: .95em; } .s-unit .st { display: flex; flex-wrap: wrap; gap: 10px; color: #ffab8d; } .s-unit .st .s-tag { color: inherit; } .s-unit .row { display: flex; gap: 14px; margin-top: 3px; font-size: .95em; }
.s-look { position: absolute; right: 14px; top: 66px; width: 250px; padding: 11px 14px; pointer-events: none; } .s-look .s-link { pointer-events: auto; } .s-look h4 { display: flex; align-items: center; gap: 6px; color: var(--mine); font-size: 1em; } .s-look.foe h4 { color: var(--theirs); } .s-look p { font-size: .94em; color: var(--soft); } .s-look p.bad { color: #ffab8d; }

.s-act { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); display: grid; justify-items: center; gap: 8px; width: max-content; max-width: calc(100vw - 480px); pointer-events: none; } .s-act > * { pointer-events: auto; } .s-hint, .s-notice { padding: 4px 14px; background: linear-gradient(90deg, transparent, rgba(15, 13, 11, .86) 12%, rgba(15, 13, 11, .86) 88%, transparent); text-align: center; pointer-events: none; } .s-notice { color: #ffb59c; font-weight: 600; } .s-hint.think { color: var(--soft); } .s-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; } .s-forms { display: flex; gap: 2px; } .s-key { margin-left: 2px; } .s-btn.gold .s-key { color: #4b371a; border-color: #8f6c39; }
.s-corner { position: absolute; right: 12px; bottom: 12px; display: grid; justify-items: stretch; gap: 6px; width: 208px; } .s-corner .end { min-height: 46px; white-space: normal; line-height: 1.15; } .s-think { padding: 8px; text-align: center; color: var(--theirs); background: rgba(17, 15, 13, .7); animation: s-breathe 1.6s ease-in-out infinite; } @keyframes s-breathe { 50% { opacity: .5; } }

.s-dice { position: absolute; z-index: 12; right: 12px; bottom: 190px; transform: translateY(12px); width: 344px; padding: 9px 16px 10px; opacity: 0; pointer-events: none; transition: opacity .18s, transform .18s; } .s-dice.show { opacity: 1; transform: none; } .s-dice canvas { display: block; width: 100%; height: 104px; } .s-dice .t { display: flex; align-items: baseline; gap: 9px; min-width: 0; } .s-dice .t strong { font: 600 1.05em var(--head); color: var(--tone, var(--ink)); white-space: nowrap; } .s-dice .t b { color: var(--goldhi); white-space: nowrap; } .s-dice .t span { margin-left: auto; color: var(--soft); font-size: .9em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .s-dice .r { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; min-height: 1.5em; } .s-dice .r strong { font-size: 1.12em; transition: opacity .12s; } .s-dice .r strong.hid { opacity: 0; } .s-dice .r span { color: var(--soft); font-size: .88em; }
.s-banner { position: absolute; left: 0; right: 0; top: 21%; display: grid; justify-items: center; gap: 2px; padding: 16px; pointer-events: none; background: linear-gradient(90deg, transparent, rgba(12, 10, 8, .8) 28%, rgba(12, 10, 8, .8) 72%, transparent); } .s-banner strong { font: 600 clamp(1.9em, 4.4vw, 3em)/1 var(--head); color: var(--mine); } .s-banner.foe strong { color: var(--theirs); } .s-banner span { color: var(--ink); font-size: 1.1em; } .s-banner.small { top: 92px; padding: 7px; background: linear-gradient(90deg, transparent, rgba(12, 10, 8, .72) 38%, rgba(12, 10, 8, .72) 62%, transparent); } .s-banner.small strong { font-size: 1.9em; }

@media (max-width: 1400px) { .s-tools { display: grid; grid-template-columns: repeat(4, auto); } .s-aim, .s-look { top: 108px; } .s-aim { max-height: calc(100% - 372px); } .s-side { min-width: 0; } .s-side span { white-space: nowrap; } }
@media (max-width: 1080px) { .s-side span:not(.s-pips) { display: none; } .s-side { min-width: 0; } .s-act { max-width: calc(100vw - 24px); bottom: 78px; } .s-dice { bottom: 166px; width: 300px; } .s-unit { bottom: 128px; width: 236px; } .s-aim { width: 286px; } .s-corner { width: 164px; } }
@media (max-width: 760px) {
  .s-top { left: 0; right: 0; transform: none; gap: 0; justify-content: space-between; } .s-side { padding: 6px 9px; gap: 6px; } .s-side strong { font-size: 1.2em; } .s-turn { padding: 6px 10px; } .s-turn li span { display: none; } .s-turn li { padding: 2px 7px; } .s-tools { display: flex; top: 62px; right: 6px; flex-direction: column; } .s-tools .wide { display: none; } .s-left { top: 62px; left: 8px; width: calc(100vw - 66px); gap: 7px; } .s-left .s-coach, .s-left .s-story { padding: 8px 11px; font-size: .93em; } .s-left:has(.s-coach) .s-story { display: none; } .s-goals li button { min-width: 0; padding: 3px 8px; }
  .s-roster { left: 6px; right: 6px; bottom: 6px; max-width: none; flex-wrap: nowrap; overflow-x: auto; } .s-chip { flex: none; width: 46px; } .s-corner { right: 6px; bottom: 70px; width: auto; justify-items: end; } .s-corner .s-map { display: none; } .s-corner .end { min-height: 46px; width: 152px; font-size: .95em; padding: 0 8px; } .s-corner .cyc { display: none; } .s-act { bottom: 124px; max-width: calc(100vw - 12px); } .s-row { gap: 5px; } .s-act .s-btn { padding-left: 11px; padding-right: 11px; } .s-act .s-btn.icon { padding: 0; } .s-unit { left: 6px; bottom: 70px; width: calc(100vw - 172px); height: 46px; padding: 0 11px; display: grid; align-items: center; } .s-unit h3 { font-size: .92em; line-height: 1.1; } .s-unit .row, .s-unit > p { display: none; } .s-aim { top: auto; bottom: 212px; right: 6px; left: 6px; width: auto; max-height: 34vh; } .s-look { display: none; } .s-key { display: none; } .s-dice { left: 6px; right: 6px; width: auto; bottom: 74px; } .s-dice canvas { height: 84px; } .s-forms .s-btn.icon { min-width: 36px; }
}
@media (max-height: 640px) { .s-unit { bottom: 76px; } .s-aim { max-height: calc(100% - 150px); } .s-corner .s-map { display: none; } }
</style>
