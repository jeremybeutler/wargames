<script setup>
/** The introductory mission's guide, and one-time explanations elsewhere. Each note appears only when it applies. */
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { settings, loadSeen, saveSeen } from '../store.js'
import Icon from './Icon.vue'
const props = defineProps({ battle: Object, tutorial: Boolean })
const b = props.battle, ui = b.ui, seen = reactive(loadSeen()), tick = ref(0), off = ref(false), start = ref(null), moved = ref(false)
const touch = matchMedia('(pointer: coarse)').matches, tap = touch ? 'Tap' : 'Click'
// when: may show now. done: has been learned. Steps marked t belong to the tutorial and come in this order.
const STEPS = [
  { id: 'look', t: 1, title: 'The table', text: touch ? 'Drag to slide the table. Use two fingers to turn it and come closer, right down to a single helmet.' : 'Drag to slide the table. Right-drag or press Q and E to turn it. Scroll to come closer, right down to a single helmet.', when: () => ui.phase === 'deploy', done: () => moved.value },
  { id: 'begin', t: 1, title: 'Setting out', text: `Your force is already placed inside the gold ground. ${tap} a squad, then a spot, if you want them elsewhere. When you are happy, begin the battle.`, when: () => ui.phase === 'deploy', done: () => ui.phase !== 'deploy' },
  { id: 'pick', t: 1, title: 'Movement', text: `Your turn has phases: move, shoot, assault. ${tap} Tactical Squad Heshar. A bright ring means a unit can still act.`, when: () => ui.phase === 'move' && b.mine, done: () => ui.mode === 'move' || ui.phase === 'shoot' },
  { id: 'reach', t: 1, title: 'How far they can go', text: `The solid outline is an ordinary move. The dashed one is a rush: further, but no shooting or charging. ${tap} a spot toward the relay post.`, when: () => ui.mode === 'move', done: () => ui.plan?.locked || ui.phase === 'shoot' },
  { id: 'go', t: 1, title: 'Before you commit', text: `The ghosts show where every man will stand. The label counts inches, cover, and who will see you. ${tap} again to go, or choose another formation below.`, when: () => ui.mode === 'move', done: e => (e?.type === 'act' && e.action.type === 'move') || ui.phase === 'shoot' },
  { id: 'cover', t: 1, title: 'Cover', text: 'Craters and ruins slow you by 2 inches but give a save against shooting. Move the others, then end the movement phase.', when: () => ui.phase === 'move', done: () => ui.phase !== 'move' },
  { id: 'shoot', t: 1, title: 'Shooting', text: `Pick a squad, then an enemy with a bright ring. The number over an enemy is the wounds you can expect to do. Bolters reach 24 inches and fire faster if the squad stood still.`, when: () => ui.phase === 'shoot' && b.mine, done: e => e?.type === 'aim' || ui.phase === 'assault' },
  { id: 'fire', t: 1, title: 'The odds', text: `The panel lists every roll to come: hit, wound, and their save. ${tap} the target again to fire.`, when: () => ui.mode === 'shoot' && ui.target, done: e => (e?.type === 'act' && e.action.type === 'shoot') || ui.phase === 'assault' },
  { id: 'dice', t: 1, title: 'Reading the dice', text: 'Attacks roll to hit, then to wound. Then the other side rolls to save. Lose a quarter of a squad to one volley and it must test its nerve.', when: () => ui.phase === 'shoot' && b.mine && seen.has('fire') },
  { id: 'assault', t: 1, title: 'Assault', text: 'A squad within 12 inches of an enemy it can see may charge. If no one can, end the phase and any fights are resolved.', when: () => ui.phase === 'assault' && b.mine, done: () => ui.phase !== 'assault' },
  { id: 'react', title: 'Reactions', text: 'You can answer the enemy in their own turn: step aside, shoot back, hold. You have a few each turn, one per squad, so spend them where they hurt.', when: () => ui.prompt?.kind === 'reaction', done: e => e?.type === 'act' && e.action.type === 'respond' },
  { id: 'hold', title: 'Holding ground', text: 'Stand within 3 inches of an objective at the end of your turn, with more strength there than the enemy. Line squads count each man three times. Shaken squads count for nothing.', when: () => b.mine && (ui.turn >= 2 || ui.objectives.some(o => o.who === 'mine')) && ui.phase === 'move' },
  { id: 'status', title: 'Shaken', text: 'A mark by a squad means it is pinned, suppressed, stunned or routed. It cannot hold ground, and it tests to recover at the end of its turn. Rest on the mark to see what else it stops.', when: () => ui.units.some(u => u.side === ui.side && u.status.length && !u.gone) && b.mine },
  { id: 'duel', title: 'Challenges', text: 'When officers meet they may fight alone. Pick a gambit each round, then roll Focus to see who strikes first. Winning lifts the whole side.', when: () => ['challenge', 'accept', 'gambit'].includes(ui.prompt?.kind) },
  { id: 'shells', title: 'Marked ground', text: 'Red circles are where shells will land before the enemy next moves. Anyone inside is hit, so be somewhere else.', when: () => b.state.strikes.length && b.state.mission.strikes?.side !== ui.side && b.mine },
  { id: 'exit', title: 'The way out', text: 'Move every man of a squad into the green ground, then choose Withdraw in a later movement phase. Withdrawn squads score and are safe.', when: () => b.state.mission.exit && b.mine && ui.phase === 'move' && ui.turn >= (b.state.mission.exit.from || 1) - 1 },
  { id: 'engine', title: 'War-engines', text: 'Bolters barely scratch a Dreadnought. Use melta, lascannon, plasma, disintegrators or a power fist, and stand back when it falls.', when: () => b.mine && ui.units.some(u => u.side !== ui.side && u.icon === 'dreadnought' && !u.gone && !u.reserve) },
]
const active = computed(() => { void tick.value; if (!ui.ready || ui.over || off.value) return null; return STEPS.find(s => !seen.has(s.id) && (s.t ? props.tutorial : settings.hints) && (s.id === 'react' || s.id === 'duel' || !ui.busy) && s.when()) })
function learn(id) { seen.add(id); saveSeen(seen) }
function check(e) { if (!props.tutorial && !settings.hints) return; const r = b.stage?.rig; if (r) { if (!start.value) start.value = { ...r.goal }; else if (Math.abs(r.goal.x - start.value.x) + Math.abs(r.goal.z - start.value.z) > 2 || Math.abs(r.goal.dist / start.value.dist - 1) > 0.12 || Math.abs(r.goal.yaw - start.value.yaw) > 0.2) moved.value = true } const s = active.value; if (s?.done?.(e)) learn(s.id); tick.value += 1 }
let timer = 0
function begin() { if (props.tutorial) for (const s of STEPS) if (s.t) seen.delete(s.id); start.value = null; timer = setInterval(check, 350) }
onBeforeUnmount(() => clearInterval(timer))
function skip() { if (props.tutorial) for (const s of STEPS) if (s.t) learn(s.id); off.value = false; tick.value += 1 }
defineExpose({ begin, step: check })
</script>
<template><Transition name="s-fade"><div v-if="active" :key="active.id" class="s-coach s-plate"><h4><Icon name="help" :size="17" /> {{ active.title }}</h4><p>{{ active.text }}</p><div class="row"><button v-if="!active.done || !active.t" class="s-btn small" @click="learn(active.id); tick += 1">Understood</button><button v-if="active.t" class="s-link" @click="skip">Skip the lesson</button></div></div></Transition></template>
<style>.s-coach { width: 100%; padding: 12px 15px 11px; background: linear-gradient(180deg, var(--gold), var(--bronze)); } .s-coach h4 { display: flex; align-items: center; gap: 6px; color: var(--goldhi); font-size: 1em; } .s-coach p { margin: 4px 0 7px; } .s-coach .row { display: flex; align-items: center; gap: 12px; }</style>
