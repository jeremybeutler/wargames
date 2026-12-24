<script setup>
/** Decisions the rules hand to the player out of turn: reactions, challenges, gambits and what to do after a fight. */
import { computed, ref } from 'vue'
import { LEGIONS } from '../data/legions.js'
import { WEAPONS } from '../data/weapons.js'
import { forecast, gambitInfo, GAMBITS } from '../engine/game.js'
import { profile, stat } from '../engine/core.js'
import Icon from './Icon.vue'
const props = defineProps({ battle: Object })
const b = props.battle, ui = b.ui, p = computed(() => ui.prompt), g = b.g(), state = b.state
const unit = id => state.units[id], model = id => state.models[id], side = computed(() => ui.sides[p.value.side]), many = b.seats > 1
const incoming = computed(() => { const a = p.value.resume?.attack; if (p.value.kind !== 'reaction' || p.value.trigger !== 'shoot' || !a) return null; const f = forecast(g, a); return { kills: f.kills, of: state.units[a.to].models.filter(id => model(id).alive).length, damage: f.damage } })
const title = computed(() => {
  const q = p.value, by = unit(q.by)?.name, at = unit(q.target)?.name
  if (q.kind === 'reaction') return { move: `${by} is moving`, shoot: `${by} fires on ${at}`, arrive: `${by} enters the battle`, medic: `${at} has wounded`, charge: `${by} charges ${at}`, overwatch: `${by} charges ${at}`, challenge: 'No challenge has been made' }[q.trigger] || 'React'
  return { challenge: 'Call a challenge?', accept: `${model(q.by)?.name} calls you out`, gambit: `Round ${state.duel?.round || 1}. Choose a gambit`, duelOn: 'The duel goes on', aftermath: q.crp || q.options?.includes?.('hold') ? 'The fight is over' : 'The fight is over' }[q.kind]
})
const lead = computed(() => {
  const q = p.value; if (q.kind === 'reaction') { const n = state.sides[q.side].reactions; if (incoming.value) return `About ${incoming.value.kills.toFixed(1)} of ${incoming.value.of} are likely to fall.`; if (q.trigger === 'medic') return q.hurt === 1 ? 'One man carries a wound.' : `${q.hurt} men carry wounds.`; void n; return '' }
  if (q.kind === 'challenge') return 'A champion may fight one of theirs, one against one. Refusing shames the one who refuses.'
  if (q.kind === 'accept') return q.pride ? 'A lesser swordsman. Pride lets you ignore them.' : 'Refuse, and your best champion is disgraced: weapon skill and leadership halved this phase.'
  if (q.kind === 'gambit') return 'Then both sides roll Focus. The higher total strikes first.'
  if (q.kind === 'duelOn') return 'You chose to withdraw. End it here, or fight another round?'
  return `${unit(q.unit)?.name || ''}. What now?`
})
const ANSWERS = { hold: ['Hold', 'Stay in the fight.'], disengage: ['Disengage', 'Step back out of the fight.'], fallBack: ['Fall back', 'Give ground, shaken but alive.'] }
const options = computed(() => p.value.options.map(o => (typeof o === 'string' ? { id: o, name: ANSWERS[o]?.[0] || o, text: ANSWERS[o]?.[1] || '' } : o)))
const picked = ref({}), blade = ref(null), bar = ref('finish')
function react(o) { if (o.id === 'reposition') b.startReposition(o.unit); else b.respond({ option: o.id, unit: o.unit, model: o.model }) }
const answer = o => { if (o.id !== 'returnFire' && o.id !== 'bitterFury' && o.id !== 'intercept') return ''; const f = forecast(g, { from: o.unit, to: p.value.by, kind: 'return', reaction: true, ...(o.id === 'bitterFury' ? { bonusFp: 1, addOverload: 1 } : {}), ...(o.id === 'intercept' ? { snap: true } : {}) }); return f.firing ? `About ${f.kills.toFixed(1)} of theirs.` : '' }
const champ = id => { const m = model(id); return { id, name: m.name, unit: unit(m.unit)?.name, stats: `WS ${stat(g, m, 'WS')}, ${m.w} of ${profile(m).W} wounds, ${stat(g, m, 'A')} attacks` } }
const duel = computed(() => state.duel && { me: champ(state.duel.models[p.value.side]), foe: champ(state.duel.models[1 - p.value.side]), taken: state.duel.gambits[1 - p.value.side] })
const mutes = { move: 'Stop asking when enemies move', arrive: 'Stop asking when enemies arrive', shoot: 'Stop asking when enemies shoot' }
async function hush() { await b.mute(p.value.trigger, true); b.respond({}) }
void picked
</script>
<template>
  <section class="s-prompt s-plate lit" role="dialog" :aria-label="title">
    <header><Icon v-if="p.kind === 'reaction'" name="reaction" :size="24" /><Icon v-else name="command" :size="24" /><div><h3>{{ title }}</h3><p>{{ lead }}</p></div><span v-if="many" class="who">{{ side.name }} decide</span><span v-if="p.kind === 'reaction'" class="left num">{{ state.sides[p.side].reactions }} left this turn</span></header>
    <div v-if="p.kind === 'reaction'" class="list">
      <button v-for="o in options" :key="o.id + (o.unit || '') + (o.model || '')" class="s-opt" @click="react(o)"><Icon v-if="o.legion" :legion="LEGIONS[state.sides[p.side].legion].emblem" :size="22" /><Icon v-else :name="{ reposition: 'move', medic: 'medic', smokescreen: 'support', heroic: 'command' }[o.id] || 'shoot'" :size="22" /><span><strong>{{ o.name }}<small v-if="options.length > 1 || p.trigger === 'move'"> {{ o.model ? model(o.model).name : unit(o.unit)?.name }}</small></strong>{{ o.text }} {{ answer(o) }}<em v-if="o.legion">Once a battle.</em></span></button>
      <div class="row"><button class="s-btn" @click="b.respond({})">Let it pass</button><button v-if="mutes[p.trigger] && !ui.team.length" class="s-link" @click="hush">{{ mutes[p.trigger] }}</button></div>
    </div>
    <div v-else-if="p.kind === 'challenge' || p.kind === 'accept'" class="list">
      <p v-if="p.kind === 'accept'" class="versus">{{ champ(p.by).stats }}</p><p v-else class="versus">Facing {{ p.foes.map(id => `${model(id).name} (WS ${stat(g, model(id), 'WS')})`).join(', ') }}</p>
      <button v-for="id in p.options" :key="id" class="s-opt" @click="b.respond({ model: id })"><Icon name="command" :size="22" /><span><strong>{{ champ(id).name }}<small> {{ champ(id).unit }}</small></strong>{{ champ(id).stats }}</span></button>
      <div class="row"><button v-if="p.pride" class="s-btn" @click="b.respond({ pride: true })">Warrior Pride: ignore them</button><button class="s-btn" @click="b.respond({})">{{ p.kind === 'accept' ? 'Refuse' : 'No challenge' }}</button></div>
    </div>
    <div v-else-if="p.kind === 'gambit'" class="list">
      <p v-if="duel" class="versus"><b>{{ duel.me.name }}</b> {{ duel.me.stats }}<br><b>{{ duel.foe.name }}</b> {{ duel.foe.stats }}<template v-if="duel.taken">. They chose {{ gambitInfo(g, 1 - p.side, duel.taken).name }}</template></p>
      <div v-if="p.blades?.length > 1" class="s-modes"><span>Weapon</span><button v-for="(w, i) in p.blades" :key="w" class="s-btn small" :class="{ on: (blade || p.blades[0]) === w }" @click="blade = w; void i">{{ WEAPONS[w].name }}</button></div>
      <div class="grid"><button v-for="id in p.options" :key="id" class="s-opt" @click="b.respond({ gambit: id, blade: blade || p.blades?.[0], bar })"><span><strong>{{ gambitInfo(g, p.side, id).name }}</strong>{{ gambitInfo(g, p.side, id).text }}</span></button></div>
      <label v-if="p.options.includes('feint')" class="s-modes"><span>Feint bars</span><select v-model="bar"><option v-for="(x, id) in GAMBITS" v-show="id !== 'feint'" :key="id" :value="id">{{ x.name }}</option></select></label>
    </div>
    <div v-else-if="p.kind === 'duelOn'" class="row"><button class="s-btn gold" @click="b.respond({ end: true })">End the duel</button><button class="s-btn" @click="b.respond({ end: false })">Fight on</button></div>
    <div v-else class="list"><button v-for="o in options" :key="o.id" class="s-opt" @click="b.respond({ option: o.id })"><Icon :name="{ hold: 'combat', disengage: 'move', fallBack: 'routed', consolidate: 'hold', pursue: 'rush', gunDown: 'shoot' }[o.id]" :size="22" /><span><strong>{{ o.name }}</strong>{{ o.text }}</span></button></div>
  </section>
</template>
<style>
.s-prompt { position: absolute; left: 50%; bottom: 84px; transform: translateX(-50%); z-index: 20; width: min(590px, calc(100vw - 20px)); max-height: 66vh; overflow: auto; padding: 17px 20px 16px; animation: s-in .2s ease-out; } @keyframes s-in { from { opacity: 0; transform: translate(-50%, 12px); } }
.s-prompt header { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 11px; } .s-prompt header > svg { flex: none; color: var(--gold); margin-top: 2px; } .s-prompt h3 { font-size: 1.2em; } .s-prompt header p { color: var(--soft); } .s-prompt .left, .s-prompt .who { margin-left: auto; color: var(--gold); white-space: nowrap; font-size: .92em; } .s-prompt .list { display: grid; gap: 6px; } .s-prompt .row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 4px; } .s-prompt .versus { color: var(--soft); margin-bottom: 3px; } .s-prompt .versus b { color: var(--ink); }
.s-prompt .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(232px, 1fr)); gap: 6px; }
@media (max-width: 760px) { .s-prompt { bottom: 68px; max-height: 58vh; padding: 13px 14px; } }
</style>
