<script setup>
/** The command table behind the title and campaign screens. Pins are real buttons laid over the 3D map. */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { drawWay, spotOf, theatreState } from '../gfx/theatre.js'
import { Stage } from '../gfx/stage.js'
import { CAMPAIGN, ORDER } from '../data/missions.js'
import { open } from '../campaign.js'
import { settings } from '../store.js'
import { play, setEar } from '../audio.js'
import Icon from './Icon.vue'
const props = defineProps({ c: Object, mode: String, focus: String }), emit = defineEmits(['pick', 'ready'])
const canvas = ref(null), ready = ref(false), failed = ref(false), els = {}; let stage = null, alive = true, slow = 0
const START = CAMPAIGN.planetfall.player.fixed.map(e => ({ ...e, alive: e.size || 1 }))
const done = computed(() => (props.c?.done || []).map(d => d.id)), next = computed(() => (props.c ? open(props.c) : ['planetfall'])), key = computed(() => `${done.value}|${next.value}|${props.c?.roster?.length || START.length}`)
const pins = computed(() => ORDER.flat().filter(id => done.value.includes(id) || next.value.includes(id) || !skipped(id)).map(id => ({ id, name: CAMPAIGN[id].name, won: props.c?.done.find(d => d.id === id)?.win, done: done.value.includes(id), open: next.value.includes(id), later: !done.value.includes(id) && !next.value.includes(id) })))
const skipped = id => { const fork = ORDER.findIndex(s => Array.isArray(s) && s.includes(id)); return fork >= 0 && (props.c?.step || 0) > fork }
async function build() {
  ready.value = false; const c = props.c, last = done.value[done.value.length - 1]
  try { if (!await stage.load(theatreState({ here: last ? spotOf(last) : null, targets: next.value, roster: c?.roster || START }), { mood: 'smoke' })) return } catch (e) { console.error(e); failed.value = true; return }
  if (!alive) return; stage.armies.setMarks(() => null); drawWay(stage, done.value, next.value, props.focus); aim(true); ready.value = true; emit('ready')
}
function aim(jump) {
  if (!ready.value && !jump) return; const r = stage.rig, // while loading there is nothing to look at yet; build() aims when it is done
    narrow = innerWidth < 760; if (props.mode === 'title') r.focus(narrow ? 0 : -6, narrow ? 6 : 3, 46, { yaw: 0.34, lean: -0.28 }); else { const at = spotOf(props.focus || next.value[0] || 'ships'); r.focus((at.x - 32) * (narrow ? 0.88 : 0.42) + (narrow ? 0 : 12), (at.y - 22) * 0.45 + (narrow ? 9 : 3), narrow ? 66 : 60, { yaw: 0, lean: -0.04 }) } if (jump) Object.assign(r.at, r.goal); r.touched = -9e9; stage.nudge = true
}
function follow(s) {
  if (props.mode === 'title' && !settings.calm && !s.rig.busy()) s.rig.goal.yaw = 0.34 + Math.sin((slow += 0.0016)) * 0.24
  for (const p of pins.value) { const el = els[p.id]; if (!el) continue; const at = spotOf(p.id), [x, y, ok] = s.screen(at.x, at.y, 1.9); el.style.visibility = ok && props.mode === 'command' ? 'visible' : 'hidden'; el.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)` } setEar(s.rig.at.x + 32, s.rig.at.z + 22, 60, s.rig.at.yaw)
}
onMounted(async () => { try { stage = new Stage(canvas.value, { quality: settings.quality, calm: settings.calm, particles: settings.particles, sound: () => {}, onFrame: follow, onTap: p => { if (props.mode !== 'command' || !p.at) return; const hit = pins.value.find(q => q.open && Math.hypot(spotOf(q.id).x - p.at.x, spotOf(q.id).y - p.at.y) < 3.4); if (hit) emit('pick', hit.id) } }) } catch (e) { console.error(e); failed.value = true; return } if (import.meta.env.DEV) window.theatre = stage; await build() })
onBeforeUnmount(() => { alive = false; stage?.dispose() })
watch(key, () => stage && build()); watch(() => props.mode, () => aim()); watch(() => props.focus, () => { if (ready.value) { drawWay(stage, done.value, next.value, props.focus); aim() } })
watch(() => [settings.quality, settings.calm], () => { stage?.setQuality(settings.quality); stage?.setCalm(settings.calm) })
</script>
<template>
  <div class="s-theatre" :class="{ dim: mode === 'title', on: ready }"><div class="s-field"><canvas ref="canvas" aria-label="Relief map of the Urgall Depression"></canvas></div>
    <div v-show="ready && mode === 'command'" class="s-pins"><button v-for="p in pins" :key="p.id" :ref="el => { els[p.id] = el }" class="s-pin" :class="{ open: p.open, later: p.later, focus: p.id === focus, lost: p.done && !p.won }" :disabled="!p.open" @click="play('pick', { ui: true }); emit('pick', p.id)"><Icon :name="p.done ? (p.won ? 'done' : 'close') : p.open ? 'focus' : 'reserve'" :size="14" />{{ p.name }}</button></div></div>
</template>
<style>
.s-theatre { position: absolute; inset: 0; opacity: 0; transition: opacity .9s; } .s-theatre.on { opacity: 1; } .s-theatre.dim::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(90deg, rgba(12, 10, 8, .9), rgba(12, 10, 8, .5) 44%, transparent 72%); }
.s-pins { position: absolute; inset: 0; pointer-events: none; overflow: hidden; } .s-pin { position: absolute; left: 0; top: 0; display: flex; align-items: center; gap: 6px; padding: 4px 11px; border: 0; border-bottom: 2px solid var(--dim); background: rgba(17, 15, 13, .84); color: var(--soft); white-space: nowrap; pointer-events: auto; font-weight: 600; } .s-pin.open { color: var(--ink); border-color: var(--gold); cursor: pointer; padding: 7px 14px; font-size: 1.06em; } .s-pin.open:hover, .s-pin.focus { background: #4b3d26; color: var(--goldhi); } .s-pin.later { opacity: .55; } .s-pin.lost { color: #ffab8d; }
@media (max-width: 760px) { .s-pin { font-size: .8em; padding: 3px 7px; } .s-pin.later { display: none; } }
</style>
