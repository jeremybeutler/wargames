<script setup>
// A short, illustrated walkthrough of War of the Ring: what you're fighting for, then one turn
// step by step. Each page has a small animated scene drawn in SVG, so it needs no assets.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  team: { type: String, default: '' },
  fires: Boolean,
  /** The game has Risk-style battles. */
  risk: Boolean,
  /** Armies win units back and captors can leave some behind. */
  replenish: Boolean,
  growth: Boolean,
})
const emit = defineEmits(['close', 'rules'])

const classic = [
  {
    scene: 'war', eyebrow: 'The war',
    title: 'Two sides, one Ring',
    text: 'The Free Peoples win by carrying the Ring to Mount Doom and destroying it. Sauron\'s Forces win by catching the Ring-bearer, or by holding every stronghold.',
    tip: 'Everyone plays a leader with their own army. Your team wins or loses together.',
  },
  {
    scene: 'card', eyebrow: 'Your leader',
    title: 'Read your card',
    text: 'Movement points are how far you can go this turn. Each unit in your army rolls one die in battle. Lose a battle and you lose a unit; lose with no units left and your leader falls for good.',
    tip: 'A fallen leader is out of the turn order. Keep your army strong before you take risks.',
  },
  {
    scene: 'move', eyebrow: 'Step 1 · Move',
    title: 'Drag your icon to march',
    text: 'Drag your icon to where you want to go, or press Move and tap the spot, then confirm. The bubble shows the route and its cost. Roads and rivers are quicker, but everyone can see you on them. The wilds are slower, but mountains and forests can hide you.',
    tip: 'If your points run out on a road, you stop partway and can carry on next turn.',
  },
  {
    scene: 'battle', eyebrow: 'Step 2 · Fight',
    title: 'Pick a tactic, roll the dice',
    text: 'End your move on an enemy or an enemy stronghold to attack. Each side rolls a die per unit; the higher total wins and ties go to the defender. The loser loses a unit.',
    tip: 'Charge for +1 a die (risky), Flank when a teammate is close, or Probe to test them at no cost.',
  },
  {
    scene: 'hold', eyebrow: 'Strongholds',
    title: 'Take and hold the land',
    text: 'Beat a stronghold\'s garrison until its walls stand empty, then win once more to take it. Strongholds are where the Shadow\'s victory is counted.',
    tip: 'Partners standing together defend together.',
  },
  {
    scene: 'ring', eyebrow: 'The Ring',
    title: 'Hide, and hurry',
    text: 'The Ring-bearer is hidden from the enemy unless seen on a road, by the Eye, or in battle. The Ring\'s burden grows every round, so the Fellowship cannot wait forever.',
    tip: 'Free Peoples: draw the enemy away from Frodo. Shadow: spread out and hunt.',
  },
  {
    scene: 'turn', eyebrow: 'Step 3 · End your turn',
    title: 'Then pass it on',
    text: 'Move once and fight once, then press End turn. You\'ll hear a chime when it\'s your turn again. Turn on Follow by the map\'s zoom buttons if you want the camera to track each turn.',
    tip: 'Open Rules at any time for the full details.',
  },
]

const STEPS = computed(() => {
  const steps = [...classic]
  if (props.risk) {
    steps[1] = { ...steps[1], text: 'Movement points are how far you can go this turn. Units are your strength in battle: up to three of them roll dice when you attack, and up to two when you defend. If your leader loses with no units left, they fall for good.' }
    steps[3] = { ...steps[3], title: 'Roll, then press the attack',
      text: 'End your move on an enemy or an enemy stronghold to attack. Roll up to three dice against their two. Highest meets highest, and each lower die loses a unit. Ties go to the defender. Then press on or stop: the attack ends when you lose more than they do.',
      tip: 'Charge for +1 on your highest die (risky), Flank for an extra die when a teammate is close, or Probe for one safe clash.' }
    steps[4] = { ...steps[4], text: 'Press until a stronghold\'s walls stand empty, then win once more to take it. Strongholds are where the Shadow\'s victory is counted.' }
    steps[5] = { ...steps[5], text: `${steps[5].text} An attack that takes the Ring-bearer's last unit can't also take their life.` }
  }
  if (props.replenish) {
    steps[1] = { ...steps[1], tip: 'Running low? End a turn on a stronghold your side holds, without attacking, to gain up to 2 units.' }
    steps[4] = { ...steps[4], tip: 'Choose how many units stay to hold what you take. Garrisons win back a unit every second round.' }
  }
  if (props.growth) {
    steps[1].tip = 'Regroup at a friendly stronghold instead of attacking to gain up to 2 units. Except for Frodo, army limits rise by 1 in rounds 3, 5, 7 and 9.'
    steps[4].tip = 'Reinforce a friendly stronghold instead of regrouping. You leave troops there permanently, reveal your army and end your turn.'
  }
  if (!props.fires) return steps
  if (!props.risk) steps[3] = { ...steps[3], text: 'After a normal march, attack an enemy or stronghold at your destination. Roll a die per unit. The defender wins ties. The loser loses one unit.' }
  steps[6] = { ...steps[6], text: 'Choose End turn when you are done. Lighting a beacon ends your turn immediately. If you stopped partway, tap Continue beside the remaining miles next turn.' }
  steps.splice(2, 1, {
    scene: 'move', eyebrow: 'Step 1 · Move',
    title: 'Stay hidden or break cover?',
    text: 'Tap Move and choose a destination. If it is too far, march partway and continue next turn. Roads are fast and exposed. The wilds offer cover.',
    tip: 'Before moving, a forced march gives 5 extra points. Everyone sees you this round. You cannot attack or wear the Ring, and lose 3 points next turn.',
  }, {
    scene: 'hold', eyebrow: 'Fires of Middle-earth',
    title: 'Race to the beacons',
    text: 'Tap Weathertop, Amon Hen or Black Gate to plan a march. The first party to light a beacon reveals its position and ends its turn. Each beacon burns once.',
    tip: shadow.value
      ? 'Rally up to 2 units or add up to 3 burden to draw the Eye toward the Ring-bearer.'
      : 'Rally up to 2 units or remove up to 3 burden. An ally can light the fire while the Ring-bearer stays hidden.',
  })
  return steps
})
const step = ref(0)
const card = computed(() => STEPS.value[step.value])
const last = computed(() => step.value === STEPS.value.length - 1)
const shadow = computed(() => props.team === "Sauron's Forces")

function next() { if (last.value) emit('close'); else step.value += 1 }
function back() { if (step.value > 0) step.value -= 1 }
function onKey(event) {
  if (event.key === 'Escape') emit('close')
  else if (event.key === 'ArrowRight') next()
  else if (event.key === 'ArrowLeft') back()
}
// Swipe between pages on phones.
let touchX = null
function touchStart(event) { touchX = event.touches[0]?.clientX ?? null }
function touchEnd(event) {
  if (touchX === null) return
  const dx = (event.changedTouches[0]?.clientX ?? touchX) - touchX
  touchX = null
  if (dx < -45) next()
  else if (dx > 45) back()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="tut-backdrop" @click.self="emit('close')">
    <section class="tut" role="dialog" aria-modal="true" aria-labelledby="tut-title"
      @touchstart.passive="touchStart" @touchend="touchEnd">
      <button class="tut-close" type="button" aria-label="Close the tutorial" @click="emit('close')">×</button>

      <div class="tut-scene" :class="card.scene" aria-hidden="true">
        <!-- The war: Fellowship in the west, the Eye in the east, the Ring between -->
        <svg v-if="card.scene === 'war'" :key="'war'" viewBox="0 0 320 150">
          <path class="land" d="M10 120C40 80 70 95 100 70s70-30 110-10 60 10 100-20v105H10z" />
          <path class="peak" d="M240 105l18-34 16 34z M262 105l14-26 12 26z" />
          <circle class="doom-glow" cx="258" cy="70" r="14" />
          <g class="banner free"><rect x="44" y="70" width="4" height="40" /><path d="M48 70h22l-6 8 6 8H48z" /></g>
          <g class="banner shadow"><rect x="290" y="56" width="4" height="40" /><path d="M290 56h-22l6 8-6 8h22z" /></g>
          <circle class="ring" cx="150" cy="62" r="10" />
          <text x="58" y="132">Free Peoples</text><text x="262" y="132" text-anchor="middle">Sauron's Forces</text>
        </svg>

        <!-- Your leader's card -->
        <svg v-else-if="card.scene === 'card'" :key="'card'" viewBox="0 0 320 150">
          <rect class="panel" x="70" y="14" width="180" height="122" rx="8" />
          <circle class="portrait" cx="104" cy="48" r="20" />
          <text class="name" x="134" y="44">{{ shadow ? 'Saruman' : 'Aragorn' }}</text>
          <text class="sub" x="134" y="60">{{ shadow ? 'Uruk-hai' : 'Fellowship' }}</text>
          <text class="label" x="86" y="90">MOVE</text>
          <rect class="bar" x="130" y="82" width="100" height="9" rx="4" /><rect class="bar-fill" x="130" y="82" width="100" height="9" rx="4" />
          <text class="label" x="86" y="118">ARMY</text>
          <g class="units"><rect x="130" y="106" width="16" height="16" rx="3" /><rect x="152" y="106" width="16" height="16" rx="3" /><rect x="174" y="106" width="16" height="16" rx="3" /><rect class="lost" x="196" y="106" width="16" height="16" rx="3" /></g>
        </svg>

        <!-- Moving: the dashed route from the bubble, then the march along the road -->
        <svg v-else-if="card.scene === 'move'" :key="'move'" viewBox="0 0 320 150">
          <path class="land" d="M0 150V30c60 10 100-10 160 0s110 20 160 0v120z" />
          <path class="forest" d="M60 108l8-16 8 16z M72 112l8-16 8 16z M84 106l8-16 8 16z" />
          <path class="road" d="M40 120C90 110 120 70 170 72s90 30 120 0" />
          <path class="route" d="M40 120C90 110 120 70 170 72s90 30 120 0" />
          <circle class="dest" cx="290" cy="72" r="9" />
          <g class="tap"><circle cx="290" cy="72" r="5" /><circle class="tap-ring" cx="290" cy="72" r="5" /></g>
          <g class="marcher"><circle r="9" /><text y="4" text-anchor="middle">{{ shadow ? 'S' : 'A' }}</text></g>
          <rect class="bubble" x="170" y="18" width="118" height="30" rx="6" />
          <text class="bubble-text" x="229" y="37" text-anchor="middle">Road · 9 of 12 points</text>
        </svg>

        <!-- Battle: two rows of dice settling on their faces -->
        <svg v-else-if="card.scene === 'battle'" :key="'battle'" viewBox="0 0 320 150">
          <text class="side" x="80" y="26" text-anchor="middle">Attacker</text>
          <text class="side" x="240" y="26" text-anchor="middle">Defender</text>
          <g class="dice att"><rect x="34" y="44" width="26" height="26" rx="5" /><rect x="67" y="44" width="26" height="26" rx="5" /><rect x="100" y="44" width="26" height="26" rx="5" /></g>
          <g class="pips att"><text x="47" y="63">6</text><text x="80" y="63">4</text><text x="113" y="63">3</text></g>
          <g class="dice def"><rect x="211" y="44" width="26" height="26" rx="5" /><rect x="244" y="44" width="26" height="26" rx="5" /></g>
          <g class="pips def"><text x="224" y="63">5</text><text x="257" y="63">2</text></g>
          <text class="vs" x="160" y="63" text-anchor="middle">vs</text>
          <template v-if="risk">
            <text class="total win" x="80" y="100" text-anchor="middle">6 beats 5</text>
            <text class="total win" x="240" y="100" text-anchor="middle">4 beats 2</text>
            <text class="verdict" x="160" y="132" text-anchor="middle">The defender loses 2 units</text>
          </template>
          <template v-else>
            <text class="total win" x="80" y="100" text-anchor="middle">13</text>
            <text class="total" x="240" y="100" text-anchor="middle">7</text>
            <text class="verdict" x="160" y="132" text-anchor="middle">The defender loses a unit</text>
          </template>
        </svg>

        <!-- Strongholds: walls empty, then the banner changes -->
        <svg v-else-if="card.scene === 'hold'" :key="'hold'" viewBox="0 0 320 150">
          <path class="land" d="M0 150V110c80-10 240-10 320 0v40z" />
          <path class="keep" d="M120 112V64h14V54h10v10h12V44h8v20h12V54h10v10h14v48h-26V94a10 10 0 0 0-20 0v18z" />
          <g class="flag"><rect x="158" y="22" width="3" height="24" /><path class="flag-old" d="M161 22h22l-6 6 6 6h-22z" /><path class="flag-new" d="M161 22h22l-6 6 6 6h-22z" /></g>
          <g class="garrison"><circle cx="138" cy="128" r="5" /><circle cx="160" cy="128" r="5" /><circle cx="182" cy="128" r="5" /></g>
          <text class="hold-text" x="160" y="146" text-anchor="middle">Garrison 3 → 0, then taken</text>
        </svg>

        <!-- The Ring: a glowing ring, the Eye sweeping past a hidden marker -->
        <svg v-else-if="card.scene === 'ring'" :key="'ring'" viewBox="0 0 320 150">
          <path class="land" d="M0 150V96c60-12 120 6 180-4s100-8 140 0v58z" />
          <path class="peak" d="M50 100l20-36 18 36z M78 100l16-28 14 28z" />
          <g class="hidden-party"><circle cx="78" cy="106" r="8" /></g>
          <ellipse class="eye" cx="250" cy="44" rx="30" ry="12" />
          <ellipse class="pupil" cx="250" cy="44" rx="4" ry="11" />
          <path class="sweep" d="M250 44L120 140h70z" />
          <circle class="ring big" cx="160" cy="50" r="16" />
        </svg>

        <!-- Turn order: three seats, the light passing along -->
        <svg v-else :key="'turn'" viewBox="0 0 320 150">
          <g class="seats">
            <g class="seat s1"><circle cx="70" cy="70" r="24" /><text x="70" y="76" text-anchor="middle">You</text></g>
            <g class="seat s2"><circle cx="160" cy="70" r="24" /><text x="160" y="76" text-anchor="middle">Ally</text></g>
            <g class="seat s3"><circle cx="250" cy="70" r="24" /><text x="250" y="76" text-anchor="middle">Foe</text></g>
          </g>
          <path class="arrow" d="M98 70h30m60 0h30" />
          <rect class="end-btn" x="110" y="112" width="100" height="26" rx="6" />
          <text class="end-text" x="160" y="129" text-anchor="middle">End turn</text>
        </svg>
      </div>

      <p class="tut-eyebrow">{{ card.eyebrow }} · {{ step + 1 }} of {{ STEPS.length }}</p>
      <h2 id="tut-title">{{ card.title }}</h2>
      <p class="tut-text">{{ card.text }}</p>
      <p class="tut-tip"><b>Tip</b> {{ card.tip }}</p>

      <div class="tut-dots">
        <button v-for="(item, index) in STEPS" :key="item.title" type="button" :class="{ on: index === step }"
          :aria-label="`Page ${index + 1}: ${item.title}`" @click="step = index"></button>
      </div>
      <div class="tut-buttons">
        <button class="tut-back" type="button" :disabled="step === 0" @click="back">Back</button>
        <button class="tut-next" type="button" @click="next">{{ last ? 'Start playing' : 'Next' }}</button>
      </div>
      <button class="tut-link" type="button" @click="emit('rules')">Read the full rules</button>
    </section>
  </div>
</template>

<style scoped>
.tut-backdrop { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; padding: 16px; background: #06080acc; backdrop-filter: blur(3px); }
.tut { position: relative; width: min(460px, 100%); max-height: calc(100dvh - 32px); overflow-y: auto; padding: 22px 22px 16px; border: 1px solid #6b5631; border-radius: 12px;
  background: linear-gradient(#1b1712, #120f0c); color: #eadfc6; box-shadow: 0 20px 60px #000c; font-family: 'DM Sans', sans-serif; }
.tut-close { position: absolute; top: 8px; right: 10px; width: 36px; height: 36px; border: 0; background: none; color: #bfae8a; font-size: 24px; cursor: pointer; }
.tut-scene { margin: 4px 0 14px; border: 1px solid #3a3124; border-radius: 8px; background: radial-gradient(ellipse at 50% 30%, #233038, #121a1f); overflow: hidden; }
.tut-scene svg { display: block; width: 100%; height: auto; }
.tut-eyebrow { margin: 0 0 4px; color: #c9a45a; font-size: 11px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; }
.tut h2 { margin: 0 0 8px; font: 600 24px/1.15 'Cinzel', Georgia, serif; color: #f2e4bf; }
.tut-text { margin: 0 0 10px; font-size: 15px; line-height: 1.5; color: #e2d7bf; }
.tut-tip { margin: 0 0 14px; padding: 8px 10px; border-left: 3px solid #c9a45a; background: #c9a45a14; font-size: 13px; line-height: 1.45; color: #d6c8a6; }
.tut-tip b { margin-right: 4px; color: #f2d58b; }
.tut-dots { display: flex; justify-content: center; gap: 4px; margin-bottom: 12px; }
.tut-dots button { width: 22px; height: 22px; padding: 0; border: 0; background: none; cursor: pointer; }
.tut-dots button::before { content: ''; display: block; width: 8px; height: 8px; margin: auto; border-radius: 50%; background: #4a4030; }
.tut-dots button.on::before { background: #e0b862; box-shadow: 0 0 6px #e0b862; }
.tut-buttons { display: grid; grid-template-columns: 1fr 2fr; gap: 8px; }
.tut-buttons button { min-height: 46px; border-radius: 6px; font: 700 15px 'DM Sans', sans-serif; cursor: pointer; }
.tut-back { border: 1px solid #4a4030; background: #1f1a14; color: #d8ccb0; }
.tut-back:disabled { opacity: .4; cursor: default; }
.tut-next { border: 1px solid #e0b862; background: linear-gradient(#d9b260, #a9853f); color: #1a140b; }
.tut-link { display: block; margin: 10px auto 0; padding: 8px; border: 0; background: none; color: #c9a45a; font-size: 13px; text-decoration: underline; cursor: pointer; }

/* scene pieces */
svg text { fill: #e8dcc0; font: 600 11px 'DM Sans', sans-serif; }
.land { fill: #3c4a33; }
.peak { fill: #5d544b; stroke: #8a7f70; stroke-width: 1; }
.forest { fill: #2b5233; }
.doom-glow { fill: #ff6a2a; opacity: .5; animation: pulse 1.6s ease-in-out infinite; transform-origin: 258px 70px; }
.banner rect { fill: #9b8a6a; }
.banner.free path { fill: #3f79b8; }
.banner.shadow path { fill: #a53a2c; }
.ring { fill: none; stroke: #f0c75a; stroke-width: 4; filter: drop-shadow(0 0 4px #f0c75a); animation: float 2.4s ease-in-out infinite; }
.ring.big { stroke-width: 5; }
.panel { fill: #1d1914; stroke: #6b5631; }
.portrait { fill: #4b3d2a; stroke: #c9a45a; stroke-width: 2; }
.name { font: 600 15px 'Cinzel', Georgia, serif; fill: #f2e4bf; }
.sub, .label { fill: #b9a67f; font-size: 10px; letter-spacing: 1px; }
.bar { fill: #2a241c; }
.bar-fill { fill: #c9a45a; transform-origin: 130px 86px; animation: drain 3s ease-in-out infinite; }
.units rect { fill: #3f79b8; stroke: #9cc0e6; }
.units .lost { animation: lose 3s ease-in-out infinite; }
.road { fill: none; stroke: #b9a173; stroke-width: 5; stroke-linecap: round; opacity: .55; }
.route { fill: none; stroke: #f2d58b; stroke-width: 2.5; stroke-dasharray: 6 6; animation: dash 1s linear infinite; }
.dest { fill: none; stroke: #f2d58b; stroke-width: 2; }
.tap circle { fill: #fff8; }
.tap-ring { fill: none !important; stroke: #fff; stroke-width: 2; animation: ripple 1.6s ease-out infinite; transform-origin: 290px 72px; }
.marcher circle { fill: #3f79b8; stroke: #f2e4bf; stroke-width: 2; }
.marcher text { font-size: 10px; }
.marcher { offset-path: path('M40 120C90 110 120 70 170 72s90 30 120 0'); animation: march 3.2s ease-in-out infinite; }
.bubble { fill: #120f0ce6; stroke: #c9a45a; }
.bubble-text { fill: #f2d58b; font-size: 11px; }
.dice rect { fill: #f1e6cc; stroke: #8a7550; }
.dice.def rect { fill: #3b2b2a; stroke: #a5594d; }
.dice rect { animation: shake .7s ease-in-out 3; transform-box: fill-box; transform-origin: center; }
.pips text { fill: #1a140b; font: 800 15px 'DM Sans', sans-serif; text-anchor: middle; opacity: 0; animation: show .2s 2.1s forwards; }
.pips.def text { fill: #f1e6cc; }
.vs { fill: #bfae8a; font-size: 13px; }
.side { fill: #bfae8a; letter-spacing: 1px; text-transform: uppercase; font-size: 10px; }
.total { font: 700 24px 'Cinzel', Georgia, serif; fill: #bfae8a; opacity: 0; animation: show .3s 2.3s forwards; }
.total.win { fill: #f2d58b; }
.verdict { fill: #f2d58b; opacity: 0; animation: show .4s 2.7s forwards; }
.keep { fill: #6e6556; stroke: #a99d86; }
.flag rect { fill: #9b8a6a; }
.flag-old { fill: #a53a2c; animation: fade-out 4s infinite; }
.flag-new { fill: #3f79b8; opacity: 0; animation: fade-in 4s infinite; }
.garrison circle { fill: #a53a2c; animation: fall 4s infinite; }
.garrison circle:nth-child(2) { animation-delay: .3s; }
.garrison circle:nth-child(3) { animation-delay: .6s; }
.hold-text { fill: #bfae8a; font-size: 10px; }
.hidden-party circle { fill: #3f79b8; stroke: #f2e4bf; stroke-width: 2; animation: hide 4s infinite; }
.eye { fill: #ff7b2a; filter: drop-shadow(0 0 8px #ff5a1a); }
.pupil { fill: #1a0a05; }
.sweep { fill: #ff7b2a22; transform-origin: 250px 44px; animation: sweep 4s ease-in-out infinite; }
.seat circle { fill: #1f1a14; stroke: #4a4030; stroke-width: 2; }
.seat { animation: turn 4.5s infinite; }
.s2 { animation-delay: 1.5s; }
.s3 { animation-delay: 3s; }
.arrow { stroke: #6b5631; stroke-width: 2; stroke-dasharray: 4 4; fill: none; }
.end-btn { fill: #a9853f; stroke: #e0b862; animation: press 4.5s infinite; transform-origin: 160px 125px; }
.end-text { fill: #1a140b; font-weight: 800; }

@keyframes pulse { 50% { transform: scale(1.35); opacity: .25; } }
@keyframes float { 50% { transform: translateY(-5px); } }
@keyframes drain { 0%, 15% { transform: scaleX(1); } 70%, 100% { transform: scaleX(.25); } }
@keyframes lose { 0%, 55% { opacity: 1; } 70%, 100% { opacity: .15; } }
@keyframes dash { to { stroke-dashoffset: -12; } }
@keyframes ripple { from { transform: scale(1); opacity: 1; } to { transform: scale(3.4); opacity: 0; } }
@keyframes march { 0%, 10% { offset-distance: 0%; } 85%, 100% { offset-distance: 100%; } }
@keyframes shake { 25% { transform: rotate(-14deg); } 75% { transform: rotate(14deg); } }
@keyframes show { to { opacity: 1; } }
@keyframes fade-out { 0%, 55% { opacity: 1; } 70%, 100% { opacity: 0; } }
@keyframes fade-in { 0%, 55% { opacity: 0; } 70%, 100% { opacity: 1; } }
@keyframes fall { 0%, 15% { opacity: 1; } 35%, 100% { opacity: .12; } }
@keyframes hide { 0%, 35%, 65%, 100% { opacity: .25; } 45%, 55% { opacity: 1; } }
@keyframes sweep { 0%, 100% { transform: rotate(-12deg); } 50% { transform: rotate(18deg); } }
@keyframes turn { 0%, 30% { filter: drop-shadow(0 0 8px #e0b862); } 34%, 100% { filter: none; } }
@keyframes press { 25%, 30% { transform: scale(.92); } 34% { transform: scale(1); } }
.seat { animation-name: turn-light; }
@keyframes turn-light { 0%, 30% { opacity: 1; } 34%, 100% { opacity: .45; } }

@media (prefers-reduced-motion: reduce) {
  .tut * { animation: none !important; }
  .pips text, .total, .verdict { opacity: 1; }
}
@media (max-width: 520px) {
  .tut-backdrop { padding: 0; place-items: end stretch; }
  .tut { width: 100%; max-height: 100dvh; border-radius: 14px 14px 0 0; padding: 18px 16px calc(14px + env(safe-area-inset-bottom)); }
  .tut h2 { font-size: 21px; }
  .tut-text { font-size: 14.5px; }
}
</style>
