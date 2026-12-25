<script setup>
/** One battle, any two forces. Against the enemy, against a friend on this screen, or just to watch. */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { BOARDS } from '../data/boards.js'
import { LEGIONS } from '../data/legions.js'
import { CORE, coreMission, DEPLOYMENTS, DIFFICULTY } from '../data/missions.js'
import { PRESETS, total, valid } from '../data/muster.js'
import { solidPoly } from '../engine/terrain.js'
import { loadArmies, loadReplay, loadSkirmish, saveSkirmish } from '../store.js'
import Icon from './Icon.vue'
/** `shared` is set at a table with other people: { plan, forces, may, host, leader, alone }. The server's copy then rules. */
const props = defineProps({ shared: Object })
const emit = defineEmits(['start', 'back', 'edit', 'replay', 'plan', 'force', 'howto']), copy = v => JSON.parse(JSON.stringify(v)), saved = loadArmies(), replay = loadReplay()
const pick = reactive({ mission: 'heart', map: 'dawn', board: 'guns', turns: 4, foe: 'ai', difficulty: 'veteran', first: 'roll', reactions: 'two', sides: [{ legion: 'salamanders', force: 'spearhead' }, { legion: 'ironWarriors', force: 'line' }], ...(props.shared ? {} : loadSkirmish()) }), canvas = ref(null)
const forces = computed(() => [...PRESETS.map(p => ({ id: p.id, name: p.name, text: p.text, entries: p.entries, limit: p.points, box: p.box })), ...saved.map(a => ({ id: `my:${a.name}`, name: a.name, text: 'Your own force.', entries: a.entries, limit: a.limit, legion: a.legion, ok: valid(a.entries, a.limit) }))])
const may = i => !props.shared || props.shared.may[i], rule = computed(() => !props.shared || props.shared.host), force = i => pick.sides[i].sent || forces.value.find(f => f.id === pick.sides[i].force) || forces.value[0], sum = i => total(force(i).entries), gap = computed(() => Math.abs(sum(0) - sum(1)))
const board = computed(() => BOARDS[pick.board]), plan = computed(() => coreMission(pick.mission, { board: pick.board, map: pick.map, turns: pick.turns }))
const MODES = [['ai', 'The enemy plays itself'], ['two', 'Two players, this screen'], ['watch', 'Watch two commanders']]
const { sides: _, ...PLAN } = pick; let first = true
watch(() => props.shared && [props.shared.plan, props.shared.forces], () => { if (!props.shared) return; if (first || !rule.value) for (const k of Object.keys(PLAN)) if (k !== 'foe' && props.shared.plan[k] !== undefined) pick[k] = props.shared.plan[k]; first = false; props.shared.forces.forEach((f, i) => { pick.sides[i] = { legion: f.legion, force: f.id, sent: f } }) }, { immediate: true, deep: true })
const terms = computed(() => JSON.stringify({ mission: pick.mission, map: pick.map, board: pick.board, turns: pick.turns, first: pick.first, reactions: pick.reactions, difficulty: pick.difficulty })); watch(terms, t => { if (props.shared?.host) emit('plan', JSON.parse(t)) })
function tell(i) { if (!props.shared) return; const f = force(i); emit('force', { side: i, force: { legion: pick.sides[i].legion, id: f.id, name: f.name, entries: copy(f.entries), limit: f.limit } }) }
function swear(i, id) { pick.sides[i].legion = id; tell(i) }
function choose(i, id) { delete pick.sides[i].sent; pick.sides[i].force = id; setTimeout(() => tell(i)); const f = forces.value.find(x => x.id === id); if (f?.legion) pick.sides[i].legion = f.legion }
function start() {
  if (!props.shared) saveSkirmish(copy(pick)); const seed = `s${Date.now().toString(36)}`, first = pick.first === 'roll' ? (Math.random() < 0.5 ? 0 : 1) : pick.first === 'me' ? 0 : 1, control = [pick.foe === 'watch' ? 'ai' : 'human', pick.foe === 'two' ? 'human' : 'ai']
  emit('start', { mission: { ...coreMission(pick.mission, { board: pick.board, map: pick.map, turns: pick.turns, first }), noLine: undefined }, seed, armies: [0, 1].map(i => ({ legion: pick.sides[i].legion, entries: copy(force(i).entries), control: control[i], difficulty: pick.difficulty, reactions: pick.reactions === 'book' && sum(i) <= 1500 ? 1 : 2, name: pick.sides[0].legion === pick.sides[1].legion ? `${LEGIONS[pick.sides[i].legion].name} ${i ? 'II' : 'I'}` : undefined })) })
}
function draw() {
  const c = canvas.value?.getContext('2d'); if (!c) return; const b = board.value, k = 520 / b.w; canvas.value.width = 520; canvas.value.height = Math.round(b.h * k); c.scale(k, k); c.fillStyle = '#332c25'; c.fillRect(0, 0, b.w, b.h)
  const poly = (p, fill, line) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); if (fill) { c.fillStyle = fill; c.fill() } if (line) { c.strokeStyle = line; c.lineWidth = 0.35; c.stroke() } }
  for (const h of b.hills || []) { c.save(); c.translate(h.x, h.y); c.rotate((h.rot || 0) * Math.PI / 180); c.fillStyle = 'rgba(255,226,170,.1)'; c.beginPath(); if (h.square) c.rect(-h.rx, -h.ry, h.rx * 2, h.ry * 2); else c.ellipse(0, 0, h.rx, h.ry, 0, 0, 7); c.fill(); c.restore() }
  poly(plan.value.zones[0], 'rgba(255,208,122,.14)', '#ffd07a'); poly(plan.value.zones[1], 'rgba(255,90,60,.12)', '#ff6a4e'); for (const a of b.areas) poly(a.poly, 'rgba(196,164,110,.28)'); for (const s of b.solids) poly(solidPoly(s), '#a08d6e')
  for (const o of plan.value.objectives) { c.strokeStyle = '#f5e6bd'; c.lineWidth = 0.4; c.beginPath(); c.arc(o.x, o.y, 3, 0, 7); c.stroke(); c.fillStyle = '#f5e6bd'; c.font = '700 3.2px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.vp[0], o.x, o.y + 0.2) }
}
onMounted(draw); watch(pick, draw)
</script>
<template>
  <section class="s-skir"><header class="s-bar2"><h2>Skirmish</h2><p>One battle, with the published core missions.</p><span class="grow"></span><button v-if="replay" class="s-btn small" @click="emit('replay', replay)"><Icon name="play" :size="15" /> Watch the last battle again</button><button v-if="!shared" class="s-btn small" @click="emit('edit')">Build a force</button><button v-if="shared" class="s-btn small" @click="emit('howto')">How to play</button><button v-if="rule" class="s-btn gold" @click="start">Take the field</button><span v-else class="soft">{{ shared.leader }} chooses the battle and begins it.</span><button class="s-btn" @click="emit('back')">{{ shared ? 'Leave' : 'Back' }}</button></header>
    <div class="body">
      <div v-for="i in [0, 1]" :key="i" class="side" :class="{ foe: i }"><h3><Icon :legion="LEGIONS[pick.sides[i].legion].emblem" :size="30" /> {{ shared ? `${i ? 'Second' : 'First'} side` : i ? (pick.foe === 'two' ? 'Second player' : 'Enemy') : pick.foe === 'watch' ? 'First commander' : 'You' }}</h3>
        <div class="legions"><button v-for="l in LEGIONS" :key="l.id" class="s-btn icon" :class="{ on: pick.sides[i].legion === l.id }" :title="`${l.name}, ${l.allegiance}`" :aria-label="l.name" :disabled="!may(i)" @click="swear(i, l.id)"><Icon :legion="l.emblem" :size="22" /></button></div>
        <p class="who"><b>{{ LEGIONS[pick.sides[i].legion].name }}.</b> {{ LEGIONS[pick.sides[i].legion].tactica.text }}</p>
        <button v-for="f in may(i) ? forces : [force(i)]" :key="f.id" class="s-opt" :class="{ on: force(i).id === f.id }" :disabled="f.ok === false || !may(i)" @click="choose(i, f.id)"><span><strong>{{ f.name }}<small class="num">{{ total(f.entries) }} points</small></strong>{{ f.ok === false ? 'Breaks a muster limit. Fix it in the armoury.' : f.text }}<em v-if="f.box">From the boxed set.</em></span></button></div>
      <div class="mid"><slot name="people" /><fieldset class="terms" :disabled="!rule"><canvas ref="canvas" width="520" height="390" :aria-label="`Plan of ${board.name}`"></canvas>
        <div class="line"><span>Battlefield</span><select v-model="pick.board"><option v-for="b in BOARDS" :key="b.id" :value="b.id">{{ b.name }}, {{ b.w }} by {{ b.h }}</option></select></div><p class="soft">{{ board.blurb }}</p>
        <div class="line"><span>Mission</span><select v-model="pick.mission"><option v-for="(m, id) in CORE" :key="id" :value="id">{{ m.name }}</option></select></div><p class="soft">{{ CORE[pick.mission].text }}</p>
        <div class="line"><span>Deployment</span><select v-model="pick.map"><option v-for="(m, id) in DEPLOYMENTS" :key="id" :value="id">{{ m.name }}</option></select></div>
        <div class="line"><span>Turns</span><span class="opts"><button v-for="n in [4, 5, 6]" :key="n" class="s-btn small" :class="{ on: pick.turns === n }" @click="pick.turns = n">{{ n }}</button></span></div>
        <div class="line"><span>First turn</span><span class="opts"><button v-for="[id, t] in [['roll', 'Roll for it'], ['me', 'You'], ['foe', 'Enemy']]" :key="id" class="s-btn small" :class="{ on: pick.first === id }" @click="pick.first = id">{{ t }}</button></span></div>
        <div class="line"><span title="The rulebook gives 1, and 2 to forces above 1,500 points">Reactions each turn</span><span class="opts"><button v-for="[id, t] in [['two', 'Two'], ['book', 'By the rulebook']]" :key="id" class="s-btn small" :class="{ on: pick.reactions === id }" @click="pick.reactions = id">{{ t }}</button></span></div>
        <div v-if="!shared" class="line"><span>Players</span><select v-model="pick.foe"><option v-for="[id, t] in MODES" :key="id" :value="id">{{ t }}</option></select></div>
        <template v-if="shared ? shared.alone : pick.foe !== 'two'"><div class="line"><span>Enemy skill</span><span class="opts"><button v-for="(d, id) in DIFFICULTY" :key="id" class="s-btn small" :class="{ on: pick.difficulty === id }" @click="pick.difficulty = id">{{ d.name }}</button></span></div></template>
        <p v-if="gap > 100" class="bad">The forces are {{ gap }} points apart.</p></fieldset></div>
    </div></section>
</template>
<style>
.s-skir .terms { display: grid; gap: 8px; min-width: 0; margin: 0; padding: 0; border: 0; } .s-skir { position: absolute; inset: 0; display: grid; grid-template-rows: auto 1fr; background: radial-gradient(ellipse at 50% 30%, #33291f, #14110e 70%); } .s-skir .body { overflow: auto; display: grid; grid-template-columns: minmax(240px, 1fr) minmax(320px, 440px) minmax(240px, 1fr); gap: 26px; width: min(100%, 1360px); margin: 0 auto; padding: 22px 24px 30px; align-items: start; } .s-skir .mid { order: 1; display: grid; gap: 8px; } .s-skir .side { display: grid; gap: 6px; } .s-skir .side.foe { order: 2; } .s-skir .side h3 { display: flex; align-items: center; gap: 10px; font-size: 1.3em; color: var(--mine); } .s-skir .side.foe h3 { color: var(--theirs); } .s-skir .legions { display: flex; gap: 4px; } .s-skir .who { color: var(--soft); min-height: 3.9em; margin: 3px 0 5px; } .s-skir .who b { color: var(--ink); } .s-skir .s-opt.on { background: #4a3d28; border-color: var(--goldhi); } .s-skir canvas { width: 100%; border: 1px solid var(--line); } .s-skir .line { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 36px; } .s-skir .line > span:first-child { color: var(--soft); } .s-skir .opts { display: flex; gap: 4px; } .s-skir select { max-width: 270px; } .s-skir .soft { color: var(--soft); font-size: .95em; margin-bottom: 4px; } .s-skir .go { min-height: 50px; font-size: 1.1em; margin-top: 6px; }
@media (max-width: 980px) { .s-skir .body { grid-template-columns: 1fr; } .s-skir .mid { order: 3; } }
</style>
