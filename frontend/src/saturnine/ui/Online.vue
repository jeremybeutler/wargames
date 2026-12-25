<script setup>
/**
 * Playing together. Finds or opens a table, then follows it: lobby, command table, battle, report.
 * The server's copy of the table is the real one; the host's device does the bookkeeping between battles.
 */
import { computed, defineAsyncComponent, markRaw, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import * as C from '../campaign.js'
import { coreMission, CAMPAIGN, DIFFICULTY } from '../data/missions.js'
import { LEGIONS } from '../data/legions.js'
import { musterRules, PRESETS } from '../data/muster.js'
import { createBattle } from '../engine/setup.js'
import { apply, openTable, setOut, stamp } from '../net/table.js'
import { call, Wire } from '../net/wire.js'
import { dropSeat, loadName, loadSeats, saveName, saveSeat, settings } from '../store.js'
import { forgetGame, rememberGame } from '../../lastGame.js'
import { hushAll, play, score } from '../audio.js'
import TableTalk from '../../TableTalk.vue'
import PushSettings from '../../PushSettings.vue'
import After from './After.vue'
import Brief from './Brief.vue'
import Company from './Company.vue'
import Ending from './Ending.vue'
import Icon from './Icon.vue'
import People from './People.vue'
import Theatre from './Theatre.vue'
const Battle = defineAsyncComponent(() => import('./Battle.vue')), Armoury = defineAsyncComponent(() => import('./Armoury.vue')), Skirmish = defineAsyncComponent(() => import('./Skirmish.vue'))
const props = defineProps({ code: String, seat: String, quiet: Boolean }), emit = defineEmits(['back', 'howto', 'panel'])
const copy = v => JSON.parse(JSON.stringify(v)), SIDES = ['Salamanders', 'Traitors']
const CHAT = [['text', 'Messages'], ['voice', 'Voice'], ['both', 'Both'], ['off', 'None']], KINDS = [['campaign', 'The campaign', 'Seven battles on Isstvan V. Share one company against the AI, or let friends command the traitors.'], ['battle', 'A single battle', 'Any battlefield, any forces. Each side picks its own.']]

// ---------------------------------------------------------------- finding a table
const form = reactive({ name: loadName(), kind: 'campaign', chat: 'text', wanted: props.code || '', side: 0, difficulty: 'veteran' }), door = shallowRef(null), error = ref(''), busy = ref(false), mine = ref(loadSeats()), key = ref(''), lostKey = ref(false)
const wire = shallowRef(null), view = computed(() => wire.value?.net.view), me = computed(() => view.value?.people.find(p => p.id === view.value.you)), host = computed(() => Boolean(view.value) && view.value.host === view.value.you), leader = computed(() => (host.value ? '' : view.value?.people.find(p => p.id === view.value.host)?.name || 'The host'))
async function guard(work) { if (busy.value) return; busy.value = true; error.value = ''; try { return await work() } catch (e) { error.value = e.message } finally { busy.value = false } }
function sit(v) {
  saveName(form.name.trim()); wire.value?.close(); const w = markRaw(new Wire({ code: v.code, seat: v.you })); w.onNews = news; wire.value = w; door.value = null
  saveSeat({ code: v.code, seat: v.you, kind: v.kind }); mine.value = loadSeats(); rememberGame('saturnine', v.code, v.you); address(v.code, v.you); w.hear(v); w.poll()
}
function address(code, seat) { const url = new URL(location.href); for (const k of ['saturnine', 'seat']) url.searchParams.delete(k); if (code) { url.searchParams.set('saturnine', code); if (seat) url.searchParams.set('seat', seat) } history.replaceState(history.state, '', `${url.pathname}${url.search}`) }
const open = () => guard(async () => sit(await call('', '', '', { name: form.name, kind: form.kind, chatMode: form.chat, plan: { difficulty: form.difficulty } })))
const find = () => guard(async () => { const code = form.wanted.trim().toUpperCase(); if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error('A game code has six letters or numbers.'); const held = mine.value.find(s => s.code === code); if (held && await again(held)) return; door.value = await call(code, ''); const free = [0, 1, -1].find(s => s < 0 || door.value.people.filter(p => p.side === s).length < 3 && (s || door.value.kind === 'campaign' || !door.value.people.some(p => p.side === 0))); form.side = free })
const join = () => guard(async () => sit(await call(door.value.code, '', '/join', { name: form.name, side: form.side })))
/** Back into a seat this device holds. False if the seat is gone. */
async function again(s) { try { sit(await call(s.code, s.seat)); return true } catch (e) { if (e.status !== 403 && e.status !== 404) throw e; dropSeat(s.code, s.seat); forgetGame(s.code, s.seat); mine.value = loadSeats(); return false } }
const back = s => guard(async () => { if (!await again(s)) throw new Error('That seat is no longer yours. Ask for the code to join again.') })
const recover = () => guard(async () => { const r = await call(door.value.code, '', '/recover', { recovery: key.value.trim() }); sit(await call(door.value.code, r.seat)) })
onMounted(() => { if (!props.code) return; if (props.seat) guard(async () => { if (!await again({ code: props.code, seat: props.seat })) { door.value = await call(props.code, '') } }); else find() })
function stand() { wire.value?.close(); wire.value = null; fight.value = null; doc.value = null; hushAll(); address(''); emit('back') }

// ---------------------------------------------------------------- following it
/** The battle on this device: { key, battle, setup, table, over }. It can outlast the server's stage while people read the report. */
const told = ref(null), fight = shallowRef(null), film = shallowRef(null), doc = ref(null), forces = ref([null, null]), dirty = ref(0), sheet = ref(''), loading = ref(''), recovery = ref(''); let entering = 0, runs = 0, closing = 0, timer = 0
function news(v) {
  if (!dirty.value) doc.value = v.campaign ? copy(v.campaign) : null; if (v.campaign?.report) told.value = { battle: v.battle, report: copy(v.campaign.report) }; forces.value = v.forces || [null, null]
  if (['battle', 'after'].includes(v.stage)) enter(v); else { entering = 0; if (fight.value && !fight.value.over) fight.value = null }
}
async function enter(v, again) {
  const w = wire.value, n = v.battle; if (!v.setup || (!again && (entering === n || fight.value?.battle === n))) return; entering = n; fight.value = film.value = null; sheet.value = ''; loading.value = CAMPAIGN[v.campaign?.id]?.name || v.setup.mission.name
  const table = openTable(copy(v.setup)); let done = 0; while (w.inbox.length) { apply(table, w.inbox.shift()); if ((done += 1) % 8 === 0) { await new Promise(r => setTimeout(r)); if (entering !== n || wire.value !== w) return } }
  entering = 0; table.drift = ''; fight.value = { key: (runs += 1), battle: n, setup: v.setup, table, over: Boolean(table.state.result) }; play('confirm', { ui: true })
}
/** Somebody's battle differs from ours. Build it again from the first order, and start over from that if ours was the wrong one. */
async function drift() {
  const f = fight.value, w = wire.value; f.table.drift = ''; let all; try { all = await w.whole() } catch { return } const n = f.table.n, now = stamp(f.table.state), check = openTable(copy(f.setup)); for (const e of all) if (e.n <= n) apply(check, e)
  if (fight.value !== f || f.table.n !== n || stamp(check.state) === now) return; console.warn('Saturnine: this device had drifted and has been set right.'); w.onEntries = null; w.inbox = all; w.got = all.at(-1).n; enter(w.net.view, true)
}
const over = () => { fight.value = { ...fight.value, over: true }; score('calm') }
/** The host's device writes up the battle. If the host leaves first, whoever takes over does it. */
async function conclude() {
  const v = view.value, f = fight.value; if (!host.value || !f?.over || v?.stage !== 'battle' || v.battle !== f.battle || closing === f.battle) return; closing = f.battle
  try { const d = v.campaign && copy(v.campaign); if (d) d.report = C.conclude(d.c, d.id, copy(f.table.state)); await wire.value.ask('/table', { stage: 'after', ...(d ? { campaign: d } : {}) }) } catch { closing = 0; setTimeout(conclude, 3000) }
}
watch([host, fight, view], conclude)
const camp = computed(() => (doc.value ? doc.value.c : null)), report = computed(() => (told.value?.battle === fight.value?.battle ? told.value?.report : null)) /* kept here, so the host moving on does not take it from people still reading */, screen = computed(() => (!view.value ? 'door' : film.value ? 'film' : fight.value ? (fight.value.over ? 'after' : 'battle') : view.value.stage === 'lobby' ? 'lobby' : view.value.stage === 'command' && camp.value ? (camp.value.ended ? 'end' : sheet.value === 'muster' && host.value ? 'muster' : 'command') : 'loading'))
const net = computed(() => fight.value && { wire: wire.value, table: fight.value.table, me: view.value.you }), moved = computed(() => ['lobby', 'command'].includes(view.value?.stage))
/** The host's device does the bookkeeping, so once it has been silent for two minutes anybody may take over. */
const absent = computed(() => !host.value && (view.value?.people.find(p => p.id === view.value.host)?.gone ?? 0) >= 120), lead = () => send('/host', { seat: view.value.you })
const send = (path, body) => guard(() => wire.value.ask(path, body))
/** Host edits to the campaign show at once and are sent on a moment later. */
function changed() { const n = (dirty.value += 1); clearTimeout(timer); timer = setTimeout(async () => { try { await wire.value.ask('/table', { campaign: copy(doc.value) }) } catch (e) { error.value = e.message } if (dirty.value === n) dirty.value = 0 }, 450) }
const people = side => view.value.people.filter(p => p.side === side), staffed = () => [0, 1].map(s => people(s).length > 0)
function command(d) { C.arrive(d.c); d.id = C.open(d.c)[0] || null; d.report = null; return send('/table', { stage: 'command', campaign: d }) }
const begin = () => command({ c: C.newCampaign({ difficulty: view.value.plan.difficulty || 'veteran' }), id: null, report: null })
function march() { clearTimeout(timer); dirty.value = 0; const d = copy(doc.value); d.report = null; const setup = C.battleFor(d.c, d.id, staffed()); return send('/battle', { setup, campaign: d }) }
async function next() { if (moved.value || !host.value) { fight.value = null; return } if (doc.value) await command(copy(doc.value)); else await send('/table', { stage: 'lobby' }); if (moved.value) fight.value = null }

// ---------------------------------------------------------------- a single battle
const plan = computed(() => ({ mission: 'heart', map: 'dawn', board: 'guns', turns: 4, first: 'roll', reactions: 'two', difficulty: 'veteran', ...view.value?.plan })), given = i => forces.value[i] || { legion: ['salamanders', 'ironWarriors'][i], ...PRESETS.map(p => ({ id: p.id, name: p.name, entries: p.entries, limit: p.points })).find(p => p.id === ['spearhead', 'line'][i]) }
const shared = computed(() => ({ plan: plan.value, forces: [given(0), given(1)], may: [0, 1].map(s => host.value || me.value?.side === s), host: host.value, leader: leader.value, alone: !staffed().every(Boolean) }))
const setPlan = p => { wire.value.ask('/table', { plan: p }).catch(e => { error.value = e.message }) }, setForce = ({ side, force }) => { wire.value.ask('/force', { side, force }).catch(e => { error.value = e.message }) }
function fightOne({ mission, armies, seed }) {
  for (const i of [0, 1]) { const bad = musterRules(given(i).entries, given(i).limit).find(r => !r.ok); if (bad) { error.value = `${LEGIONS[given(i).legion].name}: ${bad.text}. That force cannot fight yet.`; return } } const who = staffed(), setup = { mission, seed, armies: armies.map((a, i) => ({ ...a, control: who[i] ? 'human' : 'ai' })) }
  try { createBattle(copy(setup)) } catch (e) { console.error(e); error.value = 'Those forces cannot be set out on this battlefield. Try others.'; return } send('/battle', { setup })
}
const watchBack = () => { film.value = { setup: fight.value.setup, state: setOut(fight.value.setup), script: copy(fight.value.table.state.actions) } }

const tint = side => (side === '0' ? 'var(--mine)' : side === '1' ? 'var(--theirs)' : 'var(--soft)')
const getKey = () => guard(async () => { recovery.value = (await call(view.value.code, view.value.you, '/recovery', {})).recovery })
const away = on => send('/away', { on })
const difficulty = id => send('/table', { plan: { ...copy(view.value.plan), difficulty: id } })
function esc(e) { if (e.code !== 'Escape' || props.quiet || screen.value === 'battle') return; if (sheet.value) sheet.value = ''; else if (!view.value && door.value) door.value = null; else if (!view.value) stand() }
onMounted(() => addEventListener('keydown', esc)); onBeforeUnmount(() => { removeEventListener('keydown', esc); clearTimeout(timer); wire.value?.close() })
watch(error, t => { if (t) setTimeout(() => { if (error.value === t) error.value = '' }, 7000) })
</script>
<template>
  <div class="s-online">
    <!-- finding a table -->
    <section v-if="screen === 'door'" class="s-after"><div class="page door"><header><h1>{{ door ? 'Take a place' : 'Play with friends' }}</h1></header>
      <p v-if="error" class="bad" role="alert">{{ error }}</p>
      <label class="field"><span>Your name</span><input v-model="form.name" maxlength="24" autocomplete="nickname" aria-label="Your name" placeholder="What the others will call you"></label>
      <template v-if="door"><p class="tale">{{ door.kind === 'campaign' ? 'The seven-battle campaign.' : 'A single battle.' }} {{ door.stage === 'lobby' ? 'They have not started yet.' : door.stage === 'battle' ? 'A battle is under way. You can step in, and a teammate can hand you squads.' : 'They are between battles.' }}</p>
        <div class="pickside"><button v-for="[id, name] in [[0, door.kind === 'campaign' ? SIDES[0] : 'First side'], [1, door.kind === 'campaign' ? SIDES[1] : 'Second side'], [-1, 'Watch']]" :key="id" class="s-opt" :class="{ on: form.side === id }" :disabled="id >= 0 && door.people.filter(p => p.side === id).length >= 3" :aria-pressed="form.side === id" @click="form.side = id"><span><strong>{{ name }}</strong>{{ door.people.filter(p => p.side === id).map(p => p.name).join(', ') || (id < 0 ? 'See everything, command nothing.' : 'Nobody yet') }}</span></button></div>
        <footer><button class="s-btn gold" :disabled="busy || !form.name.trim() || !door.open" @click="join">Join</button><button class="s-btn" @click="door = null">Back</button><button class="s-link" @click="lostKey = !lostKey">I had a seat here on another device</button></footer><p v-if="!door.open" class="bad">The host has closed this table to new players.</p>
        <form v-if="lostKey" class="field" @submit.prevent="recover"><span>Recovery code</span><input v-model="key" aria-label="Recovery code" autocomplete="off"><button class="s-btn small" :disabled="busy || !key.trim()">Take my seat back</button></form></template>
      <div v-else class="two"><div><h2>Join a table</h2><form class="field" @submit.prevent="find"><span>Game code</span><input v-model="form.wanted" class="code" maxlength="6" aria-label="Game code" autocomplete="one-time-code" autocapitalize="characters" placeholder="ABC123"><button class="s-btn gold" :disabled="busy || !form.wanted.trim()">Find it</button></form>
          <template v-if="mine.length"><h2>Your tables</h2><button v-for="s in [...mine].reverse()" :key="s.code + s.seat" class="s-opt" :disabled="busy" @click="back(s)"><span><strong class="num">{{ s.code }}</strong>{{ s.kind === 'campaign' ? 'Campaign' : 'Single battle' }}</span></button></template></div>
        <div><h2>Set up a table</h2><button v-for="[id, name, text] in KINDS" :key="id" class="s-opt" :class="{ on: form.kind === id }" :aria-pressed="form.kind === id" @click="form.kind = id"><span><strong>{{ name }}</strong>{{ text }}</span></button>
          <div class="line"><span>Table talk</span><span class="opts"><button v-for="[id, t] in CHAT" :key="id" class="s-btn small" :class="{ on: form.chat === id }" @click="form.chat = id">{{ t }}</button></span></div>
          <button class="s-btn gold" :disabled="busy || !form.name.trim()" @click="open">Set up the table</button><p v-if="!form.name.trim()" class="soft">Enter your name first.</p><p class="soft">Up to three commanders a side, and others can watch. The AI takes any side nobody wants.</p></div></div>
      <footer v-if="!door"><button class="s-btn" @click="stand">Back</button><button class="s-btn" @click="emit('howto')"><Icon name="help" :size="17" /> How to play</button></footer></div></section>

    <!-- waiting for everyone -->
    <section v-else-if="screen === 'lobby' && view.kind === 'campaign'" class="s-after"><div class="page door"><header><h1>Isstvan V</h1></header><p class="tale">Seven battles, from the first pod to the last ship. Choose a side while the others arrive.</p>
      <People :view="view" :wire="wire" :sides="SIDES" invite @error="error = $event" />
      <div v-if="host" class="line"><span>Difficulty</span><span class="opts"><button v-for="(d, id) in DIFFICULTY" :key="id" class="s-btn small" :class="{ on: (view.plan.difficulty || 'veteran') === id }" :disabled="busy" @click="difficulty(id)">{{ d.name }}</button></span></div><p class="soft">{{ DIFFICULTY[view.plan.difficulty || 'veteran'].text }}</p>
      <p v-if="error" class="bad" role="alert">{{ error }}</p><footer><button v-if="host" class="s-btn gold" :disabled="busy" @click="begin">Begin the campaign</button><p v-else class="soft">{{ leader }} will begin when everyone is here.</p><button class="s-btn" @click="emit('howto')"><Icon name="help" :size="17" /> How to play</button><button class="s-btn" @click="stand">Leave</button></footer></div></section>
    <Skirmish v-else-if="screen === 'lobby'" :shared="shared" @plan="setPlan" @force="setForce" @start="fightOne" @back="stand" @howto="emit('howto')"><template #people><p v-if="error" class="bad" role="alert">{{ error }}</p><People :view="view" :wire="wire" :sides="['First side', 'Second side']" invite @error="error = $event"><template #head="{ side }"><h3>{{ LEGIONS[given(side).legion].name }}</h3></template></People></template></Skirmish>

    <!-- the campaign between battles -->
    <template v-else-if="screen === 'command' || screen === 'muster'"><Theatre v-if="screen === 'command'" :c="camp" mode="command" :focus="doc.id" @pick="host && (doc.id = $event, changed())" />
      <section v-if="screen === 'command'" class="s-command"><Company :c="camp"><template #left><button class="s-btn small" @click="stand">Menu</button></template><span v-if="error" class="bad" role="alert">{{ error }}</span><button class="s-btn small" @click="sheet = 'people'"><Icon name="people" :size="17" /> {{ view.people.length }}</button><button class="s-btn icon small" aria-label="How to play" title="How to play" @click="emit('howto')"><Icon name="help" /></button><button class="s-btn icon small" aria-label="Settings" title="Settings" @click="emit('panel', 'settings')"><Icon name="gear" /></button></Company>
        <Brief :c="camp" :focus="doc.id" :leader="leader" :busy="busy" @focus="doc.id = $event; changed()" @march="march" @muster="sheet = 'muster'" /></section>
      <Armoury v-else :c="camp" :mission="C.shaped(camp, doc.id).mission" @change="changed" @done="sheet = ''"><template #actions="{ ok }"><button class="s-btn small" @click="C.muster(camp, C.shaped(camp, doc.id).mission); changed()">Do it for me</button><button class="s-btn gold" :disabled="!ok || busy" @click="march">March</button></template></Armoury></template>
    <Ending v-else-if="screen === 'end'" :c="camp"><button class="s-btn gold" @click="stand">Menu</button></Ending>

    <!-- the battle -->
    <Battle v-else-if="screen === 'battle'" :key="fight.key" :setup="fight.setup" :state="fight.table.state" :meta="{ kind: 'online' }" :net="net" :lead="CAMPAIGN[doc?.id]?.brief.lead || 'Both forces are in position.'" :tutorial="Boolean(CAMPAIGN[doc?.id]?.tutorial) && me?.side === 0" :quiet="quiet || Boolean(sheet)" @over="over" @leave="stand" @drift="drift" @people="sheet = 'people'" @howto="emit('howto')" />
    <Battle v-else-if="screen === 'film'" key="film" :setup="film.setup" :state="film.state" :meta="{ kind: 'replay' }" :script="film.script" lead="" :quiet="quiet" @over="film = null" @leave="film = null" @howto="emit('howto')" />
    <After v-else-if="screen === 'after' && (report || !doc)" :report="report" :c="camp" :result="fight.table.state.result" :state="fight.table.state" :shared="{ leader, moved, busy, absent }" @change="changed" @next="next" @replay="watchBack" @people="sheet = 'people'" @host="lead" @back="stand" />
    <div v-else class="s-load"><div><h2>{{ loading || 'The table' }}</h2><p>{{ screen === 'after' ? 'Counting the cost.' : 'Setting out the battle as the others see it.' }}</p><template v-if="absent && screen === 'after'"><p>{{ leader }} has gone quiet.</p><button class="s-btn gold" :disabled="busy" @click="lead">Take over as host</button></template><button class="s-btn small" @click="stand">Leave</button></div></div>

    <!-- over everything -->
    <div v-if="sheet === 'people' && view" class="s-shade" @click.self="sheet = ''"><div class="s-plate s-sheet" role="dialog" aria-label="At the table"><button class="s-x" aria-label="Close" @click="sheet = ''"><Icon name="close" /></button><div class="s-scroll"><h2>At the table</h2>
      <p v-if="error" class="bad" role="alert">{{ error }}</p><p v-if="me?.away" class="stepped">You have stepped away. Others command your squads. <button class="s-btn gold small" :disabled="busy" @click="away(false)">Take back command</button></p>
      <People :view="view" :wire="wire" :sides="view.kind === 'campaign' ? SIDES : [0, 1].map(i => LEGIONS[given(i).legion].name)" invite @error="error = $event" /><hr class="s-rule">
      <div class="keep"><button v-if="me?.side >= 0 && !me.away && view.stage === 'battle'" class="s-btn small" :disabled="busy" title="Your teammates, or else the AI, command your squads until you come back" @click="away(true)">Step away</button><button v-if="host" class="s-btn small" :disabled="busy" @click="send('/open', { open: !view.open })">{{ view.open ? 'Close the table to new players' : 'Let new players join' }}</button><button class="s-btn small" :disabled="busy" @click="getKey">Move to another device</button></div>
      <p v-if="recovery" class="stepped">On the other device, enter code {{ view.code }}, choose “I had a seat here”, and give this recovery code: <b class="secret">{{ recovery }}</b> This device then loses the seat.</p>
      <PushSettings :base="`/api/saturnine/${view.code}`" :code="view.code" :seat="view.you" /></div></div></div>
    <TableTalk v-if="view && view.chatMode !== 'off' && screen !== 'loading' && !wire.net.lost" :key="view.code + view.you" :api-base="`/api/saturnine/${view.code}`" :seat="view.you" :mode="view.chatMode" :side-color="tint" :class="{ inbattle: screen === 'battle' }" />
    <p v-if="wire?.net.offline && !wire.net.lost" class="s-off" role="status">No connection. Trying again.</p>
    <div v-if="wire?.net.lost" class="s-shade"><div class="s-plate s-ask"><h2>This seat has closed</h2><p>The host removed it, or it moved to another device.</p><button class="s-btn gold" @click="dropSeat(wire.code, wire.seat); forgetGame(wire.code, wire.seat); stand()">Menu</button></div></div>
  </div>
</template>
<style>
.s-online { position: absolute; inset: 0; } .s-after .page.door { width: min(100%, 860px); } .s-online .field { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; } .s-online .field span { color: var(--soft); min-width: 92px; } .s-online .field input { flex: 0 1 250px; min-width: 0; min-height: 42px; font-size: 1.08em; } .s-online .field .code { flex-basis: 130px; text-transform: uppercase; letter-spacing: .14em; } .s-online .field .code::placeholder { letter-spacing: .14em; } .s-online input::placeholder { color: var(--dim); }
.s-online .two > div { display: grid; gap: 9px; align-content: start; } .s-online .two h2 { margin-top: 4px; } .s-online .s-opt.on { background: #4a3d28; border-color: var(--goldhi); } .s-online .s-opt:disabled { opacity: .5; cursor: default; } .s-online .pickside { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; } .s-online .line { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; } .s-online .line > span:first-child { color: var(--soft); } .s-online .opts { display: flex; flex-wrap: wrap; gap: 4px; }
.s-online .stepped { padding: 10px 13px; margin-bottom: 12px; background: rgba(140, 108, 60, .26); } .s-online .secret { display: block; margin: 5px 0; color: var(--goldhi); word-break: break-all; user-select: all; -webkit-user-select: all; } .s-online .keep { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; } .s-online .s-sheet h2 { margin-bottom: 12px; } .s-off { position: absolute; top: 74px; left: 50%; transform: translateX(-50%); z-index: 45; padding: 6px 14px; background: var(--crimson); }
.s-online .push-settings { border: 1px solid var(--line); color: var(--soft); } .s-online .push-settings button { padding: 6px 12px; margin: 6px 8px 0 0; border: 1px solid var(--bronze); background: var(--iron2); cursor: pointer; }
.s-online .s-after footer { align-items: center; } .s-online .s-skir .body, .s-online .s-after .page { padding-bottom: 84px; }
/* In battle the chat button takes the last place among the tools, so it covers nothing. */
.sat .table-talk.inbattle { left: auto; right: 12px; top: 55px; bottom: auto; z-index: 30; } .sat .table-talk.inbattle .talk-toggle { width: 38px; height: 38px; font-size: 16px; } .sat .table-talk.inbattle .talk-panel { left: auto; right: 0; top: 46px; bottom: auto; }
@media (min-width: 1401px) { .sat .table-talk.inbattle { top: 12px; } .s-online .s-tools { margin-right: 43px; } } @media (max-width: 1400px) and (min-width: 761px) { .s-online .s-tools { grid-template-columns: repeat(5, auto); } }
@media (max-width: 980px) { .s-online .s-skir .mid { order: -1; } }
@media (max-width: 860px) { .sat .table-talk:not(.inbattle) { top: auto; bottom: 14px; } .sat .table-talk:not(.inbattle) .talk-panel { top: auto; bottom: 48px; } } @media (max-width: 760px) { .sat .table-talk.inbattle { top: 62px; right: 6px; } .s-online .s-tools { top: 105px; } .s-online .s-command .s-brief footer { padding-left: 62px; } }
.sat .table-talk { --cine-glass: rgba(27, 24, 21, .97); --cine-ink: var(--ink); --cine-muted: var(--soft); --cine-dim: var(--dim); --cine-gold: var(--gold); --cine-line: var(--line); --cine-body: var(--text); --cine-title: var(--head); --cine-gold-hi: var(--goldhi); --cine-line-strong: var(--bronze); }
</style>
