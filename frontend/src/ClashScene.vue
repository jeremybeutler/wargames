<script setup>
/**
 * A Risk-style battle, for both campaigns: every clash of an attack plays in turn, dice paired
 * highest against highest. The attacker then presses or stops; other screens close on their own.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PressCard from './PressCard.vue'
import { playSound } from './sounds.js'

const props = defineProps({
  /** The server's battle log; it grows by a clash each time the attack is pressed. */
  log: { type: Object, required: true },
  /** The first clash this screen hasn't shown. */
  from: { type: Number, default: 0 },
  title: { type: String, default: '' },
  /** Each side: { name, role, image, color, castle }. */
  attacker: { type: Object, required: true },
  defender: { type: Object, required: true },
  /** 'attacker' or 'defender' when this screen fights in the battle. */
  mine: { type: String, default: '' },
  /** This screen commands the attack, so it decides what comes next. */
  commands: { type: Boolean, default: false },
  /** The server's offer to press, or null. */
  press: { type: Object, default: null },
  /** 'attacker' or 'defender' when that side's leader carries the Ring. */
  bearer: { type: String, default: '' },
  /** What happens to a side with nothing left: "has fallen", or an army that is broken. */
  fallText: { type: String, default: ' has fallen.' },
  /** What came of it: an heir rose, a dragon died. */
  aftermath: { type: String, default: '' },
  busy: { type: Boolean, default: false },
})
const emit = defineEmits(['press', 'stop', 'close', 'portrait-missing'])

const HOLD = 3800
const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const shown = ref(props.from)
const phase = ref('meet')
const faces = ref({ attacker: [], defender: [] })
const card = ref(null)
let skipping = false
let playing = false
let gone = false
let wake = null
let closeTimer = 0

const clash = computed(() => props.log.clashes[shown.value - (phase.value === 'rolling' || phase.value === 'meet' ? 0 : 1)] || null)
const over = computed(() => phase.value === 'done' && !props.log.open)

function wait(ms) {
  if (skipping || gone) return Promise.resolve()
  return new Promise(done => {
    const timer = window.setTimeout(done, ms)
    wake = () => { window.clearTimeout(timer); done() }
  })
}
const roll = count => Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 6))

async function play() {
  if (playing) return
  playing = true
  card.value?.focus({ preventScroll: true })
  window.clearTimeout(closeTimer)
  if (shown.value === 0) {
    playSound('drums')
    await wait(calm ? 0 : 900)
  }
  while (!gone && shown.value < props.log.clashes.length) {
    const next = props.log.clashes[shown.value]
    phase.value = 'rolling'
    if (!skipping) playSound('dice')
    for (let spin = 0; spin < (calm ? 0 : 9) && !skipping && !gone; spin += 1) {
      faces.value = { attacker: roll(next.attackerDice.length), defender: roll(next.defenderDice.length) }
      await wait(80)
    }
    faces.value = { attacker: next.attackerDice, defender: next.defenderDice }
    shown.value += 1
    phase.value = 'landed'
    if (!skipping || shown.value === props.log.clashes.length) land(next)
    if (shown.value < props.log.clashes.length) await wait(1700)
    else await wait(calm ? 0 : 650)
  }
  playing = false
  skipping = false
  if (gone) return
  phase.value = 'done'
  if (!props.commands) closeTimer = window.setTimeout(() => emit('close'), HOLD)
}

function land(next) {
  const taken = props.log.captured === true && shown.value === props.log.clashes.length
  playSound(taken ? 'horn' : 'clash')
  if (next.attackerFell || (next.defenderFell && !taken)) window.setTimeout(() => { if (!gone) playSound('doom') }, 450)
  if (!props.mine || !navigator.vibrate) return
  const fell = next[`${props.mine}Fell`]
  if (!fell && !next[`${props.mine}Losses`]) return
  try { navigator.vibrate(fell ? [220, 90, 320] : [70, 40, 110]) } catch { /* not allowed */ }
}

function skip() {
  if (phase.value === 'done') return
  skipping = true
  wake?.()
}

watch(() => props.log.clashes.length, () => { void play() })
onMounted(() => { void play() })
onBeforeUnmount(() => { gone = true; window.clearTimeout(closeTimer); wake?.() })

// ------------------------------------------------------------------ what the screen says

const sides = computed(() => ['attacker', 'defender'].map(side => {
  const start = props.log[`${side}Start`] ?? 0
  const units = shown.value ? props.log.clashes[shown.value - 1][`${side}Units`] : start
  const fell = shown.value > 0 && props.log.clashes[shown.value - 1][`${side}Fell`]
  return { side, ...props[side], units, lost: Math.max(0, start - units), fell }
}))

const pairs = computed(() => {
  const now = clash.value
  if (!now || !faces.value.attacker.length) return []
  const landed = phase.value !== 'rolling'
  return Array.from({ length: Math.min(now.attackerKept, now.defenderKept) }, (_, index) => {
    const attack = faces.value.attacker[index]
    const defense = faces.value.defender[index]
    const mine = attack + (index ? 0 : now.attackerBonus)
    const theirs = defense + (index ? 0 : now.defenderBonus)
    return { attack, defense, landed, attackerWins: mine > theirs, tie: mine === theirs,
      attackerBonus: index ? 0 : now.attackerBonus, defenderBonus: index ? 0 : now.defenderBonus }
  })
})
const spare = computed(() => {
  const met = pairs.value.length
  return met ? { attacker: faces.value.attacker.slice(met), defender: faces.value.defender.slice(met) } : { attacker: [], defender: [] }
})

function pairText(pair) {
  if (!pair.landed) return ''
  if (props.mine) {
    const won = (props.mine === 'attacker') === pair.attackerWins
    return pair.tie ? (won ? 'Tie: you hold' : 'Tie: they hold') : won ? 'You win' : 'They win'
  }
  return pair.tie ? 'Tie: defence holds' : pair.attackerWins ? 'Attack wins' : 'Defence wins'
}

const units = count => `${count} ${count === 1 ? 'unit' : 'units'}`
function costText(now) {
  const a = now.attackerLosses
  const d = now.defenderLosses
  if (now.warded) return `You shall not pass: ${props[now.warded].name} loses nothing.`
  if (!a && !d) return 'Nobody lost a unit.'
  if (a === d) return `Each side lost ${units(a)}.`
  const name = side => props.mine === side ? 'You' : props.mine ? 'They' : props[side].name
  if (!a) return `${name('defender')} lost ${units(d)}.`
  if (!d) return `${name('attacker')} lost ${units(a)}.`
  return `${name('attacker')} lost ${a} and ${props.mine === 'defender' ? 'you' : props.mine ? 'they' : props.defender.name} lost ${d}.`
}

const say = computed(() => {
  if (phase.value === 'meet') return ''
  if (phase.value === 'rolling') return shown.value ? 'The attack is pressed…' : 'Rolling…'
  const now = clash.value
  if (!now) return ''
  if (now.defenderFell) return props.log.captured !== null ? `${props.attacker.name} captured ${props.defender.name}!` : props.defender.name + props.fallText
  if (now.attackerFell) return props.attacker.name + props.fallText
  const cost = costText(now)
  if (phase.value !== 'done') return cost
  if (props.log.open) return props.commands ? `${cost} Press the attack, or stop here?` : `${cost} ${props.attacker.name} may press the attack.`
  if (escaped.value) return `${cost}${tally.value} Only a fresh attack can take the Ring-bearer’s life.`
  if (now.broken) return `${cost} ${props.log.tactic === 'Probe' ? 'The probe pulls back.' : 'The attack is broken.'}${tally.value}`
  return cost + tally.value
})

/** The Ring-bearer has lost their army in this attack, but not their life. */
const escaped = computed(() => Boolean(props.bearer && props.log[`${props.bearer}Start`] > 0 && clash.value
  && clash.value[`${props.bearer}Units`] === 0 && !clash.value[`${props.bearer}Fell`]))
/** The losses of an attack that took several clashes. */
const tally = computed(() => {
  if (props.log.clashes.length < 2) return ''
  const name = side => props.mine === side ? 'you' : props.mine ? 'they' : props[side].name
  return ` In all, ${name('attacker')} lost ${props.log.attackerLosses} and ${name('defender')} lost ${props.log.defenderLosses}.`
})

const headline = computed(() => {
  if (!over.value || !clash.value) return ''
  if (props.log.captured === true) return props.mine === 'defender' ? 'Stronghold lost' : 'Stronghold taken'
  const winner = clash.value.defenderFell ? 'attacker' : clash.value.attackerFell ? 'defender' : ''
  if (!winner) return escaped.value ? `${props[props.bearer].name} escapes` : props.log.captured === false ? 'The walls hold' : 'Both armies still stand'
  if (props.mine) return winner === props.mine ? 'Victory' : 'Defeat'
  return `${props[winner].name} prevails`
})

const SPOTS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }
const spot = place => ({ gridArea: `${Math.ceil(place / 3)} / ${(place - 1) % 3 + 1}` })
const signed = bonus => `${bonus > 0 ? '+' : '−'}${Math.abs(bonus)}`
</script>

<template>
  <div class="clash-scene" :class="[`phase-${phase}`, { over }]" @click="skip">
    <section ref="card" class="clash-card" role="dialog" aria-label="Battle" tabindex="-1">
      <p class="clash-title">{{ title }}
        <small>Round {{ log.round }}{{ log.tactic ? ` · ${log.tactic}` : '' }}{{ shown > 1 || log.clashes.length > 1 ? ` · Clash ${Math.max(1, Math.min(log.clashes.length, shown + (phase === 'rolling' ? 1 : 0)))}` : '' }}</small>
      </p>
      <div class="clash-field">
        <div v-for="item in sides" :key="item.side" class="clash-side" :class="[item.side, { fell: item.fell }]" :style="{ '--side': item.color }">
          <div class="clash-face">
            <svg v-if="item.castle" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h3v2h3V3h4v2h3V3h3v6l-2 2v10h-4v-4a2 2 0 0 0-4 0v4H6V11L4 9z" /></svg>
            <img v-else-if="item.image" :src="item.image" alt="" @error="$emit('portrait-missing', item.side)" />
            <span v-else>{{ item.name[0] }}</span>
          </div>
          <strong>{{ item.name }}</strong>
          <small>{{ item.role }}</small>
          <div class="clash-pips" role="img" :aria-label="`${units(item.units)} left`">
            <template v-if="item.units + item.lost <= 10"><i v-for="n in item.units" :key="n"></i><i v-for="n in item.lost" :key="`lost${n}`" class="lost"></i></template>
            <b v-else>{{ units(item.units) }}</b>
            <em v-if="!item.units && !item.fell">{{ item.castle ? 'bare walls' : 'last stand' }}</em>
          </div>
        </div>
        <div class="clash-dice">
          <div v-for="(pair, index) in pairs" :key="index" class="clash-pair">
            <div class="clash-die" :class="{ won: pair.landed && pair.attackerWins, lost: pair.landed && !pair.attackerWins, rolling: !pair.landed }"
              role="img" :aria-label="`${pair.attack}${pair.attackerBonus ? ` ${signed(pair.attackerBonus)}` : ''}`">
              <i v-for="place in SPOTS[pair.attack]" :key="place" :style="spot(place)"></i><b v-if="pair.landed && pair.attackerBonus">{{ signed(pair.attackerBonus) }}</b>
            </div>
            <span>{{ pairText(pair) }}</span>
            <div class="clash-die foe" :class="{ won: pair.landed && !pair.attackerWins, lost: pair.landed && pair.attackerWins, rolling: !pair.landed }"
              role="img" :aria-label="`${pair.defense}${pair.defenderBonus ? ` ${signed(pair.defenderBonus)}` : ''}`">
              <i v-for="place in SPOTS[pair.defense]" :key="place" :style="spot(place)"></i><b v-if="pair.landed && pair.defenderBonus">{{ signed(pair.defenderBonus) }}</b>
            </div>
          </div>
          <div v-if="spare.attacker.length || spare.defender.length" class="clash-spare">
            <template v-for="side in ['attacker', 'defender']" :key="side">
              <div v-for="(face, index) in spare[side]" :key="`${side}${index}`" class="clash-die small" :class="{ foe: side === 'defender' }" role="img" :aria-label="String(face)">
                <i v-for="place in SPOTS[face]" :key="place" :style="spot(place)"></i>
              </div>
            </template>
            <span>not used</span>
          </div>
        </div>
      </div>
      <h2 v-if="headline">{{ headline }}</h2>
      <p class="clash-say" aria-live="polite">{{ say }}</p>
      <p v-if="over && aftermath" class="clash-after">{{ aftermath }}</p>
      <p v-if="log.notes?.length" class="clash-notes" :class="{ waiting: !shown }"><span v-for="note in log.notes" :key="note">{{ note }}</span></p>
      <div class="clash-act" :class="{ commands }" @click.stop>
        <button v-if="phase !== 'done'" class="clash-button" type="button" @click="skip">Skip</button>
        <PressCard v-else-if="commands && log.open && press" :press="press" :busy="busy" @press="$emit('press')" @stop="$emit('stop')" />
        <button v-else class="clash-button" type="button" @click="$emit('close')">{{ commands ? 'Carry on' : 'Close' }}</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.clash-scene { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 12px; overflow-y: auto;
  background: radial-gradient(ellipse at center, rgba(4, 3, 5, .5), rgba(4, 3, 5, .86)); animation: clash-in .35s ease-out both; }
@keyframes clash-in { from { opacity: 0; } }
.clash-card { width: min(880px, 100%); border: 1px solid var(--cine-line-strong); border-radius: 12px; color: var(--cine-ink); font-family: var(--cine-body);
  background: linear-gradient(180deg, rgba(23, 19, 26, .98), rgba(10, 9, 12, .99)); box-shadow: 0 30px 90px rgba(0, 0, 0, .8); outline: none; text-align: center; }
.clash-title { margin: 0; padding: 16px 16px 0; color: var(--cine-gold-hi); font: 700 clamp(18px, 2.4vw, 25px)/1.2 var(--cine-title); text-wrap: balance; }
.clash-title small { display: block; margin-top: 3px; color: var(--cine-muted); font: 500 14px var(--cine-body); }
.clash-field { display: grid; grid-template-columns: minmax(0, 1fr) minmax(210px, auto) minmax(0, 1fr); gap: 10px; align-items: center; padding: 14px clamp(10px, 2vw, 26px); }
.clash-side { grid-row: 1; min-width: 0; transition: opacity .4s, filter .4s; }
.clash-side.attacker { grid-column: 1; }
.clash-side.defender { grid-column: 3; }
.clash-side.fell { opacity: .45; filter: grayscale(1); }
.clash-face { display: grid; place-items: center; width: clamp(76px, 12vw, 124px); aspect-ratio: 1; margin: auto; overflow: hidden; border: 4px solid var(--side); border-radius: 50%;
  background: #241f28; box-shadow: 0 6px 24px #000a; }
.clash-face img { width: 100%; height: 100%; object-fit: cover; }
.clash-face svg { width: 60%; fill: var(--cine-gold-hi); }
.clash-face span { font: 700 34px var(--cine-title); }
.clash-side strong { display: block; margin-top: 8px; font: 700 clamp(15px, 1.9vw, 19px)/1.2 var(--cine-title); }
.clash-side small { color: var(--cine-muted); font-size: 14px; }
.clash-pips { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; max-width: 150px; min-height: 16px; margin: 8px auto 0; }
.clash-pips i { width: 12px; height: 16px; border: 1px solid #0008; border-radius: 3px 3px 7px 7px; background: var(--side); }
.clash-pips i.lost { border: 1px dashed #b7ad99; background: none; animation: clash-lose .5s ease-out; }
@keyframes clash-lose { from { background: var(--cine-ember); transform: translateY(-6px) scale(1.4); } }
.clash-pips em, .clash-pips b { color: var(--cine-muted); font-size: 13px; font-style: normal; }
.clash-dice { grid-column: 2; grid-row: 1; display: grid; gap: 10px; justify-items: center; align-content: center; min-height: 190px; }
.clash-pair { display: grid; grid-template-columns: auto 60px auto; gap: 8px; align-items: center; justify-items: center; }
.clash-pair span { font-size: 13px; line-height: 1.15; }
.clash-die { position: relative; display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); width: 54px; height: 54px; padding: 8px; border-radius: 10px;
  background: linear-gradient(145deg, #fffaf0, #d9caa7); box-shadow: 0 3px 10px #000a; transition: opacity .25s, transform .25s; }
.clash-die i { place-self: center; width: 9px; height: 9px; border-radius: 50%; background: #20160a; }
.clash-die.foe { background: linear-gradient(145deg, #e67a53, #8f2f1b); }
.clash-die.foe i { background: #fff3e6; }
.clash-die.rolling { animation: clash-tumble .32s linear infinite; }
.clash-die.foe.rolling { animation-direction: reverse; }
@keyframes clash-tumble { 50% { transform: rotate(8deg) translateY(-4px); } }
.clash-die.lost { opacity: .4; transform: scale(.92); }
.clash-die.won { outline: 3px solid var(--cine-gold-hi); outline-offset: 2px; }
.clash-die.small { width: 30px; height: 30px; padding: 4px; border-radius: 6px; opacity: .55; }
.clash-die.small i { width: 5px; height: 5px; }
.clash-die b { position: absolute; top: -9px; right: -9px; padding: 0 5px; border: 1px solid var(--cine-gold); border-radius: 9px; background: #15100a; color: var(--cine-gold-hi); font: 700 13px/18px var(--cine-body); }
.clash-spare { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 5px 6px; color: var(--cine-muted); font-size: 13px; }
h2 { margin: 0; padding: 0 16px; color: var(--cine-gold-hi); font: 800 clamp(24px, 3.6vw, 36px)/1.1 var(--cine-title); animation: clash-in .5s ease-out both; }
.clash-say { max-width: 60ch; min-height: 52px; margin: 4px auto 0; padding: 0 16px; font-size: 17px; line-height: 1.5; text-wrap: balance; }
.clash-after { max-width: 60ch; margin: 0 auto 10px; padding: 0 16px; color: var(--cine-ink); font-size: 15px; line-height: 1.5; }
.clash-notes { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 16px; margin: 0; padding: 0 16px 12px; color: var(--cine-gold); font-size: 14px; line-height: 1.4; }
.clash-notes.waiting { visibility: hidden; }
.clash-act { display: flex; align-items: center; justify-content: center; min-height: 77px; padding: 14px 16px; border-top: 1px solid var(--cine-line); background: #0b0a0dcc; border-radius: 0 0 12px 12px; }
.clash-button { min-width: 140px; min-height: 48px; padding: 6px 20px; border: 1px solid var(--cine-line-strong); border-radius: 8px; background: #1d1920; color: var(--cine-ink);
  font: 700 15px var(--cine-body); cursor: pointer; }
.clash-button:hover { border-color: var(--cine-gold-hi); }
.clash-button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
@media (max-width: 640px) {
  .clash-field { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px 8px; align-items: start; padding: 12px 10px; }
  .clash-side.defender { grid-column: 2; }
  .clash-dice { grid-column: 1 / -1; grid-row: 2; min-height: 170px; }
  /* Room for both choices from the start, so the dice don't jump when they appear. */
  .clash-act.commands { min-height: 146px; }
  .clash-act :deep(.press-card) { width: 100%; }
  .clash-act :deep(.press-card button), .clash-button { flex: 1 1 100%; }
}
@media (min-width: 1700px) {
  .clash-card { width: min(1180px, 100%); }
  .clash-die:not(.small) { width: 74px; height: 74px; }
  .clash-die:not(.small) i { width: 12px; height: 12px; }
  .clash-say { font-size: 22px; }
}
@media (prefers-reduced-motion: reduce) { .clash-scene, .clash-die, .clash-pips i, h2 { animation: none !important; transition: none; } }
</style>
