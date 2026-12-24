<script setup>
/** The Horus Heresy: Saturnine. The way in, the campaign between battles, and the saves. */
import '@fontsource/cinzel/latin-600.css'
import '@fontsource/alegreya-sans/latin-400.css'
import '@fontsource/alegreya-sans/latin-500.css'
import '@fontsource/alegreya-sans/latin-700.css'
import '@fontsource/alegreya-sans/latin-800.css'
import './ui/saturnine.css'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import * as C from './campaign.js'
import { DIFFICULTY } from './data/missions.js'
import { createBattle } from './engine/setup.js'
import { loadBattle, loadCampaign, loadSeen, saveBattle, saveCampaign, saveReplay, saveSeen, settings } from './store.js'
import { ambience, hushAll, play, score, setVolumes } from './audio.js'
import { musicOn } from '../music.js'
import { soundOn } from '../sounds.js'
import Theatre from './ui/Theatre.vue'
import Icon from './ui/Icon.vue'
import Brief from './ui/Brief.vue'
import Company from './ui/Company.vue'
import Ending from './ui/Ending.vue'
import HowTo from './ui/HowTo.vue'
import Settings from './ui/Settings.vue'
import After from './ui/After.vue'
import Manual from './ui/Manual.vue'
const Battle = defineAsyncComponent(() => import('./ui/Battle.vue')), Armoury = defineAsyncComponent(() => import('./ui/Armoury.vue')), Skirmish = defineAsyncComponent(() => import('./ui/Skirmish.vue')), Online = defineAsyncComponent(() => import('./ui/Online.vue'))

/** `code` and `seat` come from a join link or a saved seat at a shared table. */
const props = defineProps({ resume: Boolean, code: String, seat: String }), emit = defineEmits(['exit'])
const screen = ref(props.code ? 'online' : 'title'), how = ref(!loadSeen().has('howto')), c = ref(loadCampaign()), held = shallowRef(loadBattle()), fight = shallowRef(null), report = ref(null), focus = ref(null), ask = ref(''), panel = ref(''), stored = ref(true), copy = v => JSON.parse(JSON.stringify(v)); let runs = 0
const store = () => { stored.value = saveCampaign(copy(c.value)) }, brief = computed(() => (focus.value && c.value && !c.value.ended ? C.shaped(c.value, focus.value) : null))
function closeHow() { how.value = false; const seen = loadSeen(); seen.add('howto'); saveSeen(seen) }

function table() { hushAll(); if (c.value?.ended) { screen.value = 'end'; return } C.arrive(c.value); store(); focus.value = C.open(c.value)[0]; screen.value = 'command'; score('calm') }
function begin(difficulty) { c.value = C.newCampaign({ difficulty }); saveBattle(null); held.value = null; ask.value = ''; play('confirm', { ui: true }); table() }
function march() {
  const id = focus.value, setup = C.battleFor(c.value, id), { mission } = setup; store()
  launch(setup, { kind: 'campaign', id, lead: mission.brief.lead, tutorial: mission.tutorial })
}
function launch(setup, meta) { const s = copy(setup); play('confirm', { ui: true }); fight.value = { key: (runs += 1), setup: s, state: createBattle(copy(s)), meta }; keep(); screen.value = 'battle' }
const keep = () => { const f = fight.value; if (f && !f.script) stored.value = saveBattle({ setup: f.setup, state: f.state, meta: f.meta }) }
function resume() { const b = held.value || loadBattle(); if (!b) return; fight.value = { key: (runs += 1), ...b }; if (b.state.result) finish(b.state); else screen.value = 'battle' }
function finish(state) {
  const f = fight.value; if (f.script) { leave(); return } f.state = state; saveReplay({ setup: f.setup, actions: state.actions, meta: f.meta }); saveBattle(null); held.value = null
  if (f.meta.kind === 'campaign' && c.value) { report.value = C.conclude(c.value, f.meta.id, copy(state)); store() } else report.value = null; screen.value = 'after'; score('calm')
}
function leave() { const f = fight.value; hushAll(); held.value = loadBattle(); if (f?.script) { screen.value = f.back || 'skirmish'; fight.value = f.from || null; score('calm'); return } screen.value = f?.meta.kind === 'skirmish' ? 'skirmish' : 'title'; fight.value = null; score('calm') }
function again() { const f = fight.value; launch({ ...f.setup, seed: `${f.setup.seed}+` }, f.meta) }
function rewatch(r, back) { const from = back === 'after' ? fight.value : null; fight.value = { key: (runs += 1), setup: r.setup, state: createBattle(copy(r.setup)), meta: { ...r.meta, kind: 'replay' }, script: copy(r.actions), back, from }; screen.value = 'battle' }
const calm = () => { if (screen.value !== 'battle') { setVolumes(settings); ambience(false) } }
watch(screen, v => { if (v !== 'battle') setTimeout(() => { if (screen.value !== 'battle') score('calm') }, 60) }) // after the battle screen has let go of the music
onMounted(() => { setVolumes(settings); score('calm'); if (props.resume) { if (held.value) resume(); else if (c.value && !c.value.ended) table() } }); onBeforeUnmount(() => { score(null); hushAll(); ambience(false) })
watch(() => [settings.effects, settings.ambience, settings.music], calm); watch([soundOn, musicOn], () => { if (screen.value !== 'battle') score(musicOn.value ? 'calm' : null) })
function key(e) { if (e.code === 'Escape' && screen.value !== 'battle' && !how.value) { if (panel.value) panel.value = ''; else if (ask.value) ask.value = ''; else if (screen.value === 'command' || screen.value === 'skirmish') screen.value = 'title' } }
onMounted(() => window.addEventListener('keydown', key)); onBeforeUnmount(() => window.removeEventListener('keydown', key))
</script>
<template>
  <main class="sat" :class="{ calm: settings.calm, clear: settings.colours === 'clear' }" :style="{ '--k': settings.text }">
    <Theatre v-if="screen === 'title' || screen === 'command'" :c="c && !c.ended ? c : null" :mode="screen" :focus="focus" @pick="focus = $event" />

    <section v-if="screen === 'title'" class="s-title"><p class="over">The Horus Heresy</p><h1>Saturnine</h1><p class="lead">Isstvan V. The first waves are down, the guns are still firing, and the reinforcements are on their way.</p>
      <nav><button v-if="held" class="s-btn gold" @click="resume">Return to {{ held.state.mission.name }}, turn {{ held.state.turn }}</button><button v-if="c && !c.ended && !(held?.meta.kind === 'campaign')" class="s-btn" :class="{ gold: !held }" @click="table">Continue the campaign</button><button class="s-btn" :class="{ gold: !held && !c }" @click="ask = 'new'">New campaign</button><button class="s-btn" @click="screen = 'online'">Play with friends</button><button class="s-btn" @click="screen = 'skirmish'">Skirmish</button><button class="s-btn" @click="screen = 'armoury'">Armoury</button><button class="s-btn" @click="how = true"><Icon name="help" :size="17" /> How to play</button><span class="row"><button class="s-link" @click="panel = 'manual'">Field manual</button><button class="s-link" @click="panel = 'settings'">Settings</button><button class="s-link" @click="emit('exit')">Back to Wargames</button></span></nav>
      <p class="small">Unofficial fan project, not affiliated with Games Workshop.</p></section>

    <section v-else-if="screen === 'command' && brief" class="s-command"><Company :c="c"><template #left><button class="s-btn small" @click="screen = 'title'">Menu</button></template><span v-if="!stored" class="bad">This device is not saving.</span><button class="s-btn icon small" aria-label="How to play" title="How to play" @click="how = true"><Icon name="help" /></button><button class="s-btn icon small" aria-label="Field manual" title="Field manual" @click="panel = 'manual'"><Icon name="log" /></button><button class="s-btn icon small" aria-label="Settings" title="Settings" @click="panel = 'settings'"><Icon name="gear" /></button></Company>
      <Brief :c="c" :focus="focus" :held="held?.meta.id === focus" @focus="focus = $event" @march="march" @muster="screen = 'muster'" @resume="resume" /></section>

    <Armoury v-else-if="screen === 'muster'" :c="c" :mission="brief.mission" @change="store" @done="store(); screen = 'command'"><template #actions="{ ok }"><button class="s-btn small" @click="C.muster(c, brief.mission); store()">Do it for me</button><button class="s-btn gold" :disabled="!ok" @click="march">March</button></template></Armoury>
    <Armoury v-else-if="screen === 'armoury'" @done="screen = 'title'" />
    <Skirmish v-else-if="screen === 'skirmish'" @back="screen = 'title'" @edit="screen = 'armoury'" @start="launch($event, { kind: 'skirmish', lead: 'Both forces are in position.' })" @replay="rewatch($event, 'skirmish')" />
    <Online v-else-if="screen === 'online'" :code="props.code" :seat="props.seat" :quiet="how" @back="screen = 'title'" @howto="how = true" @panel="panel = $event" />
    <Battle v-else-if="screen === 'battle'" :key="fight.key" :setup="fight.setup" :state="fight.state" :meta="fight.meta" :script="fight.script" :lead="fight.meta.lead || ''" :tutorial="Boolean(fight.meta.tutorial) && !fight.script" :quiet="how" @howto="how = true" @save="keep" @over="finish" @leave="leave" @retry="again" />
    <After v-else-if="screen === 'after'" :report="report" :c="c" :result="fight.state.result" :state="fight.state" @change="store" @next="fight = null; table()" @again="again" @back="fight = null; screen = 'skirmish'" @replay="rewatch({ setup: fight.setup, actions: fight.state.actions, meta: fight.meta }, 'after')" />

    <Ending v-else-if="screen === 'end'" :c="c"><button class="s-btn gold" @click="screen = 'title'; ask = 'new'">Another campaign</button><button class="s-btn" @click="screen = 'title'">Menu</button></Ending>

    <div v-if="ask === 'new'" class="s-shade" @click.self="ask = ''"><div class="s-plate s-ask s-new"><h2>New campaign</h2><p>You command a company of Salamanders, from the first pod to the last ship. Seven battles. Losses stay lost.</p><p v-if="c && !c.ended" class="bad">This replaces the campaign you have.</p><button v-for="(d, id) in DIFFICULTY" :key="id" class="s-opt" @click="begin(id)"><span><strong>{{ d.name }}</strong>{{ d.text }}</span></button><button class="s-btn" @click="ask = ''">Not now</button></div></div>
    <HowTo v-if="how" @close="closeHow" />
    <Settings v-if="panel === 'settings'" @close="panel = ''" /><Manual v-if="panel === 'manual'" @close="panel = ''" />
  </main>
</template>
<style>
.s-title { position: absolute; left: clamp(22px, 7vw, 110px); top: 50%; transform: translateY(-50%); width: min(600px, calc(100vw - 44px)); max-height: 100%; overflow: auto; padding: 14px 4px; } .s-title .over { color: var(--gold); font: 600 1.1em var(--head); } .s-title h1 { font-size: clamp(3em, 8vw, 5.4em); line-height: .98; margin: 4px 0 14px -3px; color: var(--ink); text-shadow: 0 2px 24px #000; } .s-title .lead { font-size: 1.2em; color: var(--soft); max-width: 34ch; } .s-title nav { display: grid; gap: 8px; justify-items: stretch; width: min(100%, 320px); margin: 24px 0 26px; } .s-title .row { display: flex; gap: 18px; margin-top: 7px; } .s-title .small { color: var(--dim); font-size: .92em; }
.s-command .s-bar2 { position: absolute; left: 0; right: 0; top: 0; padding: 9px 16px; } .sat .soft { color: var(--soft); } .sat .gold:not(.s-btn) { color: var(--goldhi); } .s-command .s-bar2 b { color: var(--ink); } .s-brief { position: absolute; top: 72px; right: 18px; bottom: 18px; width: min(410px, calc(100vw - 36px)); display: grid; grid-template-rows: 1fr auto; --cut: 15px; } .s-brief > div { overflow: auto; padding: 20px 24px 10px; } .s-brief h2 { font-size: 1.8em; margin: 2px 0 7px; } .s-brief .where { color: var(--gold); } .s-brief .lead { font-size: 1.18em; color: var(--goldhi); margin-bottom: 9px; } .s-brief div > p { margin-bottom: 9px; } .s-brief .orders { display: grid; gap: 6px; margin: 13px 0; padding: 0; list-style: none; } .s-brief .orders li { display: flex; gap: 9px; } .s-brief .orders svg { flex: none; margin-top: 3px; color: var(--gold); } .s-brief .orders .good svg, .s-brief .orders .bad svg { color: inherit; } .s-brief .intel { margin: 5px 0 6px; padding-left: 19px; color: var(--soft); } .s-brief footer { padding: 12px 24px 18px; border-top: 1px solid var(--line); display: grid; gap: 7px; } .s-brief .row { display: flex; flex-wrap: wrap; gap: 8px; } .s-brief .row .gold { flex: 1; min-height: 46px; } .s-brief .fork { padding-bottom: 12px; margin-bottom: 13px; border-bottom: 1px solid var(--line); display: flex; flex-wrap: wrap; gap: 6px; } .s-brief .fork p { width: 100%; color: var(--soft); margin: 0; }
.s-new { width: min(100%, 520px); } .s-after .roll { margin: 0; padding: 0; list-style: none; } .s-after .roll li { display: grid; grid-template-columns: 1.6fr 1fr .8fr 1fr; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line); }
@media (max-width: 760px) { .s-brief { top: auto; right: 0; left: 0; bottom: 0; width: 100%; height: 56%; } .s-command .s-bar2 { gap: 6px 11px; } }
</style>
