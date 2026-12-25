<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { FLEETS, SIDE_COLOR, odds } from './data.js'
import { Glyph, Mark } from './icons.js'
/**
 * The walkthrough: one idea per page, each with a small moving picture. kind 'all' is the whole guide.
 * kind 'new' is the single page for what this round adds. side is -1 before a war has been chosen.
 */
const props = defineProps(['kind', 'round', 'side', 'solo', 'shared'])
const emit = defineEmits(['close'])
const step = ref(0), root = ref(null)
const foe = computed(() => props.side === 0 ? 1 : 0), me = computed(() => 1 - foe.value)
const mine = computed(() => FLEETS.filter(f => f.side === me.value))
/** Wording for the Unlit, the Vigil, and someone still on the title screen. */
const by = (unlit, vigil, either = vigil) => props.side === 0 ? unlit : props.side === 1 ? vigil : either

const ALL = computed(() => [
  { scene: 'lamps', topic: 'The goal', title: by('Put out the lamps', 'Keep a lamp lit', 'A war over six lamps'),
    text: by('You are the Unlit. Six lamps burn at Vesper, the world in the centre. Put out all six by the end of round 14 and you win.', 'You are the Vigil. Six lamps burn at Vesper, the world in the centre. If one is still lit after round 14, you win.', 'Six lamps burn at Vesper, the world in the centre. The Unlit have 14 rounds to put them all out. The Vigil win if one is still lit.'),
    tip: by('Protect House Morrow. If that fleet is destroyed, you lose.', 'You also win if you destroy House Morrow, the lead enemy fleet.', 'The Vigil are the easier side to start with.') },
  { scene: 'gates', topic: 'The way in', title: 'Two gates open the way',
    text: by('Four gate worlds surround Vesper. Hold two of them and your fleets can attack the lamps.', 'Four gate worlds surround Vesper. If the Unlit hold two of them, they can attack the lamps. Keep them to one.', 'Four gate worlds surround Vesper. The Unlit need to hold two of them before they can attack the lamps.'),
    tip: by('A shield protects Vesper until round 5. Use the time to take gates.', 'A shield protects Vesper until round 5, so you have time to get ready.') },
  { scene: 'fleets', topic: 'Your turn', title: 'Give each fleet one order',
    text: props.solo ? 'You lead four fleets. Each can do one thing per turn. When all four are done, tap End turn.' : 'You lead your own fleet, and share any fleet on your side that has no player. Each can do one thing per turn. ' + (props.shared ? 'Tap Mark ready when you are done. The turn passes once everyone on your side is ready.' : 'When they are done, tap End turn.'),
    tip: 'Each round, the Unlit go first and the Vigil go second.' },
  { scene: 'choose', topic: 'Giving an order', title: 'Pick a fleet, then a world',
    text: 'The worlds it can reach light up. The number is your chance of winning a battle there.', tip: 'Green means good odds, gold is a gamble and red is a long shot.' },
  { scene: 'orders', topic: 'The orders', title: 'Four things a fleet can do', text: '', tip: 'Not sure? The panel suggests a good order every turn.' },
  { scene: 'battle', topic: 'Battles', title: 'Try a battle', text: 'Each side adds two dice to its strength. After the first die, you decide what to do.', tip: 'The defender wins ties. In the war itself, the outlined choice is a good one.' },
  props.solo
    ? { scene: 'threat', topic: 'The enemy', title: 'Red arrows warn you', text: 'Against the AI, you can see what it plans to attack next. Fortify that world, move a fleet there, or strike first.', tip: 'Beat a fleet and it cannot attack on its next turn.' }
    : { scene: 'fog', topic: 'The enemy', title: 'You only see what is near', text: 'Enemy fleets show up when they are close to yours. Their orders stay hidden until they act.', tip: 'Beat a fleet and it cannot attack on its next turn.' },
  { scene: 'later', topic: 'What comes later', title: 'Learn the rest as you go', text: 'Each of the first rounds adds one new thing and explains it when it arrives. For now, just move and fight.', tip: 'Tap ? at the top of the war to see this guide again.' },
])
const NEW = computed(() => ({
  2: { scene: 'cards', topic: 'Tactics', title: 'You can play a tactic', text: 'Add one tactic card to an attack. Each card shows the odds it would give you.',
    tip: by('You draw back up to three each round. You can also call on the Hush for +4, but its cost grows.', 'You draw back up to three each round, so don’t save them.') },
  3: { scene: 'doctrine', topic: 'Doctrines and bounties', title: 'Choose how your side fights', text: 'Pick a doctrine now, and it lasts for the whole war. A world marked with a star pays 3 supply and a tactic if you take it.',
    tip: 'Under Stay, you can now choose what a fleet does if it is attacked.' },
  4: { scene: 'event', topic: 'Events', title: 'Each round brings an event', text: 'It affects both sides, and the overview shows it. You will also face a command decision now and then.',
    tip: by('The shield over Vesper falls next round. Try to hold two gates by then.', 'The shield over Vesper falls next round. Keep a fleet close to it.') },
  5: { scene: 'siege', topic: 'The siege', title: 'The shield has fallen', text: by('While you hold two gates, your fleets can attack Vesper. Each win there puts out one lamp.', 'While the Unlit hold two gates, they can attack Vesper. Guard it with a fleet, and take gates back.'),
    tip: by('Keep House Morrow away from the gates, where the Vigil can turn the lamps on it.', 'If House Morrow is at a gate, you can turn the lamps on it to try to win at once. If you miss, you lose.') },
}))
const pages = computed(() => props.kind === 'new' ? [NEW.value[props.round]].filter(Boolean) : ALL.value)
const page = computed(() => pages.value[step.value] || pages.value[0])
const last = computed(() => step.value === pages.value.length - 1)
const go = n => { step.value = Math.max(0, Math.min(pages.value.length - 1, n)) }
const next = () => last.value ? emit('close', props.kind === 'all' && props.side < 0 ? 'solo' : '') : go(step.value + 1)
watch(step, () => { if (root.value) root.value.scrollTop = 0; fight.value = null })

const ORDERS = [['swords', 'Attack', 'Fight for a world you don’t hold.'], ['jump', 'Move', 'Go to a world you already hold.'], ['ships', 'Reinforce', 'Add ships for 1 supply.'], ['fort', 'Fortify', 'Add 3 defence here until your next turn.']]
const LATER = [[1, 'Basics'], [2, 'Tactics'], [3, 'Doctrines'], [4, 'Events'], [5, 'The siege']]

// A real battle with real dice, so the choice means something and can be tried again.
const fight = ref(null)
const die = () => 1 + Math.floor(Math.random() * 6)
const lead = computed(() => fight.value ? 6 + fight.value.a - 5 - fight.value.d : 0)
const after = bonus => { let win = 0; for (let a = 1; a < 7; a++) for (let d = 1; d < 7; d++) if (lead.value + bonus + a - d > 0) win++; return Math.round(win / 0.36) }
function open() {
  // Close enough that every choice is worth thinking about.
  let a, d
  do { a = die(); d = die() } while (Math.abs(6 + a - 5 - d) > 2)
  fight.value = { a, d }
}
function decide(choice) {
  if (choice === 'withdraw') { fight.value = { ...fight.value, choice }; return }
  const a2 = die(), d2 = die(), bonus = choice === 'press' ? 2 : 0
  fight.value = { ...fight.value, choice, a2, d2, bonus, won: lead.value + bonus + a2 - d2 > 0 }
}
const verdict = computed(() => {
  const f = fight.value
  if (!f?.choice) return null
  if (f.choice === 'withdraw') return ['You pull back', 'No ships lost, but the order is used up.']
  return f.won ? ['You win', 'The world is yours, and your fleet moves in.'] : ['Beaten back', f.choice === 'press' ? 'Pressing cost you 2 ships.' : 'You lose 1 ship.']
})

let touch = null
const start = e => { touch = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null }
function end(e) {
  if (!touch) return
  const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1]
  touch = null
  if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.6) return
  if (dx > 0) go(step.value - 1)
  else if (!last.value) go(step.value + 1)
}
function key(e) {
  if (e.key === 'Escape') { e.stopPropagation(); emit('close', '') }
  else if (e.key === 'ArrowRight' && !last.value) go(step.value + 1)
  else if (e.key === 'ArrowLeft') go(step.value - 1)
  else if (e.key === 'Tab') {
    // Keep the keyboard inside the guide while it is open.
    const stops = [...root.value.querySelectorAll('button:not(:disabled)')], first = stops[0], final = stops.at(-1)
    if (e.shiftKey ? document.activeElement === first || document.activeElement === root.value : document.activeElement === final) { e.preventDefault(); (e.shiftKey ? final : first).focus() }
  }
}
let before = null
onMounted(() => { before = document.activeElement; window.addEventListener('keydown', key, true); root.value?.focus({ preventScroll: true }) })
onBeforeUnmount(() => { window.removeEventListener('keydown', key, true); before?.focus?.({ preventScroll: true }) })
</script>

<template>
  <div class="v-guide-back" :style="{ '--me': SIDE_COLOR[me], '--foe': SIDE_COLOR[foe], '--unlit': SIDE_COLOR[0], '--vigil': SIDE_COLOR[1] }" @click.self="emit('close', '')">
    <section ref="root" class="v-guide" role="dialog" aria-modal="true" aria-labelledby="v-guide-title" tabindex="-1" @touchstart.passive="start" @touchend.passive="end">
      <button class="v-shut" aria-label="Close the guide" @click="emit('close', '')"><Mark name="close" /></button>

      <div class="v-scene" :class="page.scene">
        <!-- Orders and the practice battle are real content, so they are not drawings. -->
        <ul v-if="page.scene === 'orders'" class="v-orders">
          <li v-for="[icon, name, text] in ORDERS" :key="name"><Mark :name="icon" /><span><strong>{{ name }}</strong>{{ text }}</span></li>
        </ul>

        <div v-else-if="page.scene === 'battle'" class="v-try" aria-live="polite">
          <div class="v-try-sides">
            <div><Mark :name="mine[0].key" :style="{ color: mine[0].color }" /><strong>You</strong><small>6 ships</small></div>
            <div class="v-try-dice">
              <template v-if="fight">
                <b>{{ 6 + fight.a + (fight.a2 || 0) + (fight.bonus || 0) }}</b>
                <i :key="'a' + fight.a">{{ fight.a }}</i><i v-if="fight.a2" key="a2">{{ fight.a2 }}</i>
                <span>to</span>
                <i :key="'d' + fight.d" class="foe">{{ fight.d }}</i><i v-if="fight.d2" key="d2" class="foe">{{ fight.d2 }}</i>
                <b>{{ 5 + fight.d + (fight.d2 || 0) }}</b>
              </template>
              <template v-else><b>6</b><span>against</span><b>5</b></template>
            </div>
            <div><Mark :name="FLEETS[foe * 4 + 2].key" :style="{ color: FLEETS[foe * 4 + 2].color }" /><strong>Enemy</strong><small>5 ships</small></div>
          </div>
          <button v-if="!fight" class="v-main" @click="open">Attack: {{ odds(1) }}% to win</button>
          <div v-else-if="!fight.choice" class="v-try-pick">
            <button @click="decide('steady')"><b>{{ after(0) }}%</b>Fight on<small>Risk 1 ship</small></button>
            <button @click="decide('press')"><b>{{ after(2) }}%</b>Press the attack<small>Risk 2 ships</small></button>
            <button @click="decide('withdraw')"><b><Mark name="back" /></b>Withdraw<small>Risk nothing</small></button>
          </div>
          <div v-else class="v-try-end" :class="{ good: fight.won, bad: fight.won === false }"><p><strong>{{ verdict[0] }}.</strong> {{ verdict[1] }}</p><button class="v-link" @click="fight = null">Try again</button></div>
        </div>

        <svg v-else :key="page.scene" viewBox="0 0 340 168" aria-hidden="true">
          <defs>
            <radialGradient id="vg-gold" cx=".34" cy=".3" r=".85"><stop offset="0" stop-color="#ffeec2" /><stop offset=".45" stop-color="#b98a4a" /><stop offset="1" stop-color="#2a1a10" /></radialGradient>
            <radialGradient id="vg-violet" cx=".34" cy=".3" r=".85"><stop offset="0" stop-color="#ead9ff" /><stop offset=".45" stop-color="#7d4fc0" /><stop offset="1" stop-color="#1a0d33" /></radialGradient>
            <radialGradient id="vg-stone" cx=".34" cy=".3" r=".85"><stop offset="0" stop-color="#d5dae6" /><stop offset=".45" stop-color="#626b80" /><stop offset="1" stop-color="#141824" /></radialGradient>
            <radialGradient id="vg-vesper" cx=".36" cy=".28" r=".9"><stop offset="0" stop-color="#fff6de" /><stop offset=".4" stop-color="#8f8fb6" /><stop offset="1" stop-color="#15172a" /></radialGradient>
            <radialGradient id="vg-halo"><stop offset="0" stop-color="#ffc75e" stop-opacity=".55" /><stop offset="1" stop-color="#ffc75e" stop-opacity="0" /></radialGradient>
            <symbol id="vg-ship" viewBox="-14 -8 28 16" overflow="visible"><path d="M13 0L3 -3.5L-7 -4.500L-11 -7L-10 -1.500L-12 0L-10 1.500L-11 7L-7 4.500L3 3.500Z" /></symbol>
          </defs>
          <g class="stars"><circle v-for="i in 34" :key="i" :cx="(i * 83) % 340" :cy="(i * 47) % 168" :r="i % 5 ? .7 : 1.2" :opacity=".25 + (i % 4) * .17" /></g>

          <!-- Six lamps, and fleets on either side of them -->
          <template v-if="page.scene === 'lamps'">
            <circle cx="170" cy="96" r="84" fill="url(#vg-halo)" />
            <circle cx="170" cy="100" r="34" fill="url(#vg-vesper)" />
            <g v-for="n in 6" :key="n" :transform="`translate(${170 + Math.cos(Math.PI * (1.1 + (n - 1) * .16)) * 58} ${100 + Math.sin(Math.PI * (1.1 + (n - 1) * .16)) * 58})`"><circle r="11" class="glow" :class="{ goes: n > 4 }" :style="{ animationDelay: `${(6 - n) * 1.1}s` }" /><ellipse rx="4" ry="6" class="lamp" :class="{ goes: n > 4 }" :style="{ animationDelay: `${(6 - n) * 1.1}s` }" /></g>
            <g class="fleet unlit"><use v-for="([x, y], i) in [[34, 62], [22, 92], [40, 122]]" :key="i" href="#vg-ship" :x="x" :y="y" width="34" height="20" /></g>
            <g class="fleet vigil"><use v-for="([x, y], i) in [[-296, 58], [-316, 90], [-300, 122]]" :key="i" href="#vg-ship" :x="x" :y="y" width="34" height="20" transform="scale(-1 1)" /></g>
            <text x="40" y="160" class="unlit">Unlit</text><text x="300" y="160" class="vigil">Vigil</text><text x="170" y="154">Vesper</text>
          </template>

          <!-- Four gates, two of them taken -->
          <template v-else-if="page.scene === 'gates'">
            <path class="lane" d="M80 46L170 84M260 46L170 84M80 128L170 84M260 128L170 84" />
            <path class="lane lit one" d="M80 46L170 84" /><path class="lane lit two" d="M260 128L170 84" />
            <circle cx="170" cy="84" r="46" fill="url(#vg-halo)" /><circle cx="170" cy="84" r="24" fill="url(#vg-vesper)" />
            <g v-for="([x, y, t], i) in [[80, 46, 'one'], [260, 46], [80, 128], [260, 128, 'two']]" :key="i" :transform="`translate(${x} ${y})`">
              <circle r="17" fill="url(#vg-stone)" /><circle v-if="t" r="17" fill="url(#vg-violet)" class="taken" :class="t" />
              <circle r="23" class="ring" /><circle v-if="t" r="23" class="ring taken" :class="t" />
              <g transform="translate(-9 -10) scale(.75)" class="icon"><Glyph name="gate" /></g>
            </g>
            <text x="170" y="126">Vesper</text><text x="170" y="158" class="note">2 of 4 gates: the way is open</text>
          </template>

          <!-- Four fleets, each getting its order -->
          <template v-else-if="page.scene === 'fleets'">
            <g v-for="(f, i) in mine" :key="f.key" :transform="`translate(${i % 2 ? 168 : 12} ${i < 2 ? 35 : 80})`">
              <rect width="146" height="40" class="card" /><rect width="3" height="40" :fill="f.color" />
              <g transform="translate(12 8)" :style="{ color: f.color }" class="icon"><Glyph :name="f.key" /></g>
              <text x="44" y="24" class="left">{{ f.name.replace(/^(The|House|Drowned) | (Guild|Wardens|Concord)$/g, '') }}</text>
              <circle cx="132" cy="20" r="4" class="dot" :style="{ animationDelay: `${i * .8}s` }" />
              <path d="M126 20l4 5 8-10" class="tick" :style="{ animationDelay: `${i * .8}s` }" />
            </g>
            <g class="endturn"><rect x="105" y="127" width="130" height="34" /><text x="170" y="149">{{ shared ? 'Mark ready' : 'End turn' }}</text></g>
          </template>

          <!-- Tap a fleet, then a lit world -->
          <template v-else-if="page.scene === 'choose'">
            <path class="lane" d="M76 88L190 42M76 88L206 126M190 42L290 70" /><path class="lane pick" d="M76 88L190 42" /><path class="lane pick" d="M76 88L206 126" /><path class="lane go" d="M76 88L190 42" />
            <circle cx="76" cy="88" r="20" :fill="me ? 'url(#vg-gold)' : 'url(#vg-violet)'" />
            <circle cx="190" cy="42" r="17" fill="url(#vg-stone)" /><circle cx="206" cy="126" r="17" :fill="me ? 'url(#vg-violet)' : 'url(#vg-gold)'" /><circle cx="290" cy="70" r="13" fill="url(#vg-stone)" opacity=".5" />
            <circle cx="190" cy="42" r="23" class="target" /><circle cx="206" cy="126" r="23" class="target" />
            <g class="chip good" transform="translate(236 40)"><rect x="-22" y="-12" width="44" height="24" /><text y="6">84%</text></g>
            <g class="chip even" transform="translate(252 126)"><rect x="-22" y="-12" width="44" height="24" /><text y="6">58%</text></g>
            <g class="sail" :style="{ color: SIDE_COLOR[me] }"><use href="#vg-ship" x="-18" y="-10" width="36" height="20" /></g>
            <g class="finger"><circle r="6" /><circle r="6" class="ripple" /></g>
          </template>

          <!-- A planned attack, and a fleet moving to meet it -->
          <template v-else-if="page.scene === 'threat'">
            <path class="lane" d="M70 84L190 84L280 128" />
            <path class="arrow" d="M100 70Q140 42 168 66l5-9 7 24-25-3 7-7Q138 58 108 82z" />
            <circle cx="70" cy="84" r="21" :fill="foe ? 'url(#vg-gold)' : 'url(#vg-violet)'" /><circle cx="198" cy="92" r="24" :fill="me ? 'url(#vg-gold)' : 'url(#vg-violet)'" /><circle cx="290" cy="134" r="14" :fill="me ? 'url(#vg-gold)' : 'url(#vg-violet)'" />
            <circle cx="198" cy="92" r="33" class="shield" />
            <use href="#vg-ship" x="46" y="38" width="38" height="22" :style="{ color: SIDE_COLOR[foe] }" />
            <g class="defend" :style="{ color: SIDE_COLOR[me] }"><use href="#vg-ship" x="-18" y="-10" width="36" height="20" transform="scale(-1 1)" /></g>
            <text x="70" y="126">Enemy</text><text x="198" y="144">Your world</text>
          </template>

          <!-- Sight around your own fleet -->
          <template v-else-if="page.scene === 'fog'">
            <circle cx="112" cy="84" r="70" class="sight" />
            <circle cx="112" cy="92" r="20" :fill="me ? 'url(#vg-gold)' : 'url(#vg-violet)'" /><use href="#vg-ship" x="96" y="50" width="36" height="20" :style="{ color: SIDE_COLOR[me] }" />
            <circle cx="270" cy="92" r="17" fill="url(#vg-stone)" opacity=".55" />
            <g class="lurk" :style="{ color: SIDE_COLOR[foe] }"><use href="#vg-ship" x="-18" y="-10" width="36" height="20" transform="scale(-1 1)" /></g>
            <text x="112" y="132">Your fleet can see here</text>
          </template>

          <!-- One new thing a round -->
          <template v-else-if="page.scene === 'later'">
            <path class="lane" d="M34 78H306" />
            <g v-for="([n, name], i) in LATER" :key="n" :transform="`translate(${34 + i * 68} 78)`"><circle r="17" class="stop" /><circle r="17" class="stop on" :style="{ animationDelay: `${i * .7}s` }" /><text y="6" class="num">{{ n }}</text><text y="42" class="small">{{ name }}</text></g>
            <text x="170" y="34">Round</text>
          </template>

          <!-- Round 2: a card changes the odds -->
          <template v-else-if="page.scene === 'cards'">
            <g v-for="([name, pct, x], i) in [['Broadside', '78%', 22], ['Sabotage', '83%', 124], ['Flanking run', '91%', 226]]" :key="name" :transform="`translate(${x} 26)`" ><g :class="{ played: i === 1 }"><rect width="92" height="112" class="card" /><rect width="92" height="3" fill="#d9b878" /><text x="46" y="44" class="small">{{ name }}</text><text x="46" y="84" class="pct">{{ pct }}</text></g></g>
          </template>

          <!-- Round 3: a doctrine, and a bounty -->
          <template v-else-if="page.scene === 'doctrine'">
            <g v-for="([icon, name, x], i) in [['fort', 'Shields', 16], ['swords', 'Veterans', 88], ['supply', 'Logistics', 160]]" :key="name" :transform="`translate(${x} 34)`"><g :class="{ played: i === 1 }"><rect width="64" height="94" class="card" /><rect width="64" height="3" fill="#d9b878" /><g transform="translate(18 20) scale(1.2)" class="icon brass"><Glyph :name="icon" /></g><text x="32" y="76" class="small">{{ name }}</text></g></g>
            <circle cx="286" cy="88" r="22" fill="url(#vg-stone)" /><circle cx="286" cy="88" r="30" class="target" /><g transform="translate(274 34)" class="icon brass star"><Glyph name="bounty" /></g><text x="286" y="140" class="small">3 supply + tactic</text>
          </template>

          <!-- Round 4: an event sweeping the map -->
          <template v-else-if="page.scene === 'event'">
            <path class="lane" d="M50 110L120 60L206 104L292 52" /><path class="lane surge" d="M50 110L120 60L206 104L292 52" />
            <circle cx="50" cy="110" r="15" fill="url(#vg-gold)" /><circle cx="120" cy="60" r="18" fill="url(#vg-stone)" /><circle cx="206" cy="104" r="20" fill="url(#vg-stone)" /><circle cx="292" cy="52" r="15" fill="url(#vg-violet)" />
            <g class="chip even" transform="translate(170 146)"><rect x="-74" y="-13" width="148" height="26" /><text y="6">This round: Lane surge</text></g>
          </template>

          <!-- Round 5: the shield breaks -->
          <template v-else>
            <path class="lane lit" d="M44 40L170 84M296 40L170 84" />
            <circle cx="170" cy="84" r="70" fill="url(#vg-halo)" /><circle cx="170" cy="84" r="30" fill="url(#vg-vesper)" />
            <circle cx="170" cy="84" r="50" class="veil" />
            <ellipse v-for="n in 6" :key="n" :cx="130 + n * 11.5" cy="138" rx="3.5" ry="5" class="lamp" />
            <circle cx="44" cy="40" r="15" fill="url(#vg-violet)" /><circle cx="296" cy="40" r="15" fill="url(#vg-violet)" />
            <g class="raid" :style="{ color: SIDE_COLOR[0] }"><use href="#vg-ship" x="-18" y="-10" width="36" height="20" /></g>
          </template>
        </svg>
      </div>

      <p class="v-over">{{ kind === 'new' ? `New in round ${round} · ${page.topic}` : `${page.topic} · ${step + 1} of ${pages.length}` }}</p>
      <!-- A fixed height, so Next stays under the same finger from page to page. -->
      <div class="v-words" :class="{ single: pages.length === 1 }">
        <h2 id="v-guide-title">{{ page.title }}</h2>
        <p v-if="page.text">{{ page.text }}</p>
        <p class="v-guide-tip"><b>Tip</b>{{ page.tip }}</p>
      </div>

      <div v-if="pages.length > 1" class="v-dots"><button v-for="(p, i) in pages" :key="p.topic" :class="{ on: i === step }" :aria-label="`Page ${i + 1}: ${p.topic}`" :aria-current="i === step ? 'step' : null" @click="go(i)"></button></div>
      <div class="v-guide-nav">
        <button v-if="pages.length > 1" class="v-back" :disabled="!step" @click="go(step - 1)">Back</button>
        <button class="v-main" @click="next">{{ kind === 'new' ? 'Got it' : !last ? 'Next' : side < 0 ? 'Start a solo war' : 'Start playing' }}</button>
      </div>
      <button v-if="kind === 'all'" class="v-link" @click="emit('close', 'rules')">Read the full rules</button>
    </section>
  </div>
</template>

<style scoped>
.v-guide-back { position: absolute; inset: 0; z-index: 13; display: grid; place-items: center; padding: 16px; background: rgba(3, 4, 9, .72); animation: g-in .25s ease-out; }
.v-guide { position: relative; width: min(480px, 100%); max-height: calc(100dvh - 32px); overflow-y: auto; display: grid; gap: 9px; padding: 20px 22px 14px; background: #0a0d18; border-top: 2px solid #d9b878; outline: none; clip-path: polygon(0 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%); }
.v-guide h2 { font-size: 27px; line-height: 1.12; color: #ffe9bd; }
.v-guide > .v-over { margin-top: 5px; }
.v-words { display: grid; gap: 9px; align-content: start; min-height: 158px; } .v-words.single { min-height: 0; }
.v-guide .v-shut { background: rgba(10, 13, 24, .8); right: 4px; top: 4px; min-width: 44px; min-height: 44px; display: grid; place-items: center; z-index: 2; }
.v-scene { height: 214px; margin: 0 -22px; margin-top: -20px; display: grid; align-items: center; background: radial-gradient(ellipse at 50% 38%, #1b2140, #090c18 74%); overflow: hidden; }
.v-scene svg:not(.mark) { width: 100%; height: 100%; display: block; }
.v-guide-tip { padding: 9px 12px; background: rgba(217, 184, 120, .1); border-left: 2px solid var(--brass); font-size: 16px; line-height: 1.35; }
.v-guide-tip b { color: var(--brass); margin-right: 7px; }
.v-dots { display: flex; justify-content: center; }
.vesper .v-dots button { width: 28px; height: 28px; display: grid; place-items: center; }
.v-dots button::before { content: ''; width: 8px; height: 12px; border-radius: 50% 50% 46% 46%; background: #2d3145; transition: background .2s, box-shadow .2s; }
.v-dots button.on::before { background: #ffc75e; box-shadow: 0 0 10px #ffb84a; }
.v-guide-nav { display: flex; gap: 9px; }
.v-guide-nav .v-main { flex: 2; }
.vesper .v-back { flex: 1; min-height: 46px; text-align: center; border: 1px solid var(--edge); }
.v-guide > .v-link { justify-self: center; padding: 8px; font-size: 16px; }

/* Orders and the practice battle */
.v-orders { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 34px 16px 14px !important; height: 100%; }
.v-orders li { display: flex; gap: 10px; align-items: center; padding: 8px 10px; background: rgba(255, 255, 255, .06); line-height: 1.2; font-size: 15.5px; }
.v-orders .mark { width: 28px; height: 28px; color: var(--brass); }
.v-orders strong { display: block; font-size: 18px; }
.v-try { display: grid; gap: 14px; padding: 32px 18px 16px; }
.v-try-sides { display: grid; grid-template-columns: 74px 1fr 74px; align-items: center; text-align: center; }
.v-try-sides > div:not(.v-try-dice) { display: grid; justify-items: center; line-height: 1.2; }
.v-try-sides .mark { width: 34px; height: 34px; }
.v-try-dice { display: flex; justify-content: center; align-items: center; gap: 6px; min-height: 48px; }
.v-try-dice b { font: 700 32px/1 Cinzel, serif; min-width: 1.3em; }
.v-try-dice span { color: var(--soft); }
.v-try-dice i { width: 28px; height: 28px; display: grid; place-items: center; font-style: normal; font-weight: 700; font-size: 18px; color: #15110a; background: #ece2c8; border-radius: 4px; animation: g-roll .5s cubic-bezier(.2, 1.4, .5, 1); }
.v-try-dice i.foe { background: #2c3247; color: #f0ecff; }
.v-try > .v-main { justify-self: center; min-width: 220px; }
.v-try-pick { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; }
.vesper .v-try-pick button { text-align: center; padding: 8px 4px; min-height: 76px; line-height: 1.15; font-weight: 700; font-size: 16px; background: rgba(8, 11, 21, .85); border: 1px solid var(--edge); }
.vesper .v-try-pick button:hover { background: rgba(120, 86, 34, .8); }
.v-try-pick b { display: block; font: 700 23px/1.2 Cinzel, serif; color: #ffe3a6; }
.v-try-pick small { display: block; font-weight: 400; }
.v-try-end { text-align: center; min-height: 76px; display: grid; align-content: center; gap: 4px; }
.v-try-end.good strong { color: var(--good); } .v-try-end.bad strong { color: var(--poor); }
.v-try-end .v-link { justify-self: center; padding: 8px; }

/* Drawings */
.stars circle { fill: #cfd6f2; }
text { fill: #ece6d8; font: 500 13px 'Alegreya Sans', sans-serif; text-anchor: middle; }
text.left { text-anchor: start; font-size: 14px; font-weight: 700; } text.small { font-size: 12.5px; } text.unlit { fill: #cda3ff; } text.vigil { fill: #ffd98f; } text.note { font-size: 14px; font-weight: 700; fill: #cda3ff; animation: g-note 6s infinite; } text.num { font: 700 17px Cinzel, serif; } text.pct { font: 700 25px Cinzel, serif; fill: #8fd6a0; }
.icon { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; } .icon.brass { color: #f0cf8c; }
.lamp { fill: #ffd27a; } .glow { fill: #ffb84a; opacity: .4; }
.lamp.goes { animation: g-out 8s infinite; } .glow.goes { animation: g-glow 8s infinite; }
use { fill: currentColor; } .fleet use { fill: currentColor; } .fleet.unlit { color: #b98aff; animation: g-east 5s ease-in-out infinite alternate; } .fleet.vigil { color: #ffd98f; animation: g-west 5s ease-in-out infinite alternate; }
.lane { fill: none; stroke: #7482ac; stroke-opacity: .45; stroke-width: 1.6; }
.lane.lit { stroke: #b06bff; stroke-opacity: 1; stroke-width: 3; stroke-dasharray: 7 6; animation: g-flow 1s linear infinite; } .lane.lit.one, .lane.lit.two { animation: g-flow 1s linear infinite, g-open 6s infinite; }
.lane.pick { stroke: #ffe3a6; stroke-opacity: .85; } .lane.go { stroke: #8fd6a0; stroke-width: 3; stroke-opacity: 1; stroke-dasharray: 124; animation: g-draw 5s infinite; } .lane.surge { stroke: #7fd8ff; stroke-opacity: 1; stroke-width: 3; stroke-dasharray: 20 14; animation: g-surge .9s linear infinite; }
.ring { fill: none; stroke: #7482ac; stroke-width: 1.4; } .ring.taken { stroke: #b06bff; stroke-width: 2.4; } .taken.one { animation: g-one 6s infinite; } .taken.two { animation: g-two 6s infinite; }
.card { fill: #151a2c; stroke: rgba(214, 190, 138, .24); } .dot { fill: #ffc75e; animation: g-dot 6s infinite; } .tick { fill: none; stroke: #8fd6a0; stroke-width: 2.6; stroke-linecap: round; opacity: 0; animation: g-tick 6s infinite; }
.endturn rect { fill: #2b2618; stroke: #d9b878; animation: g-gold 6s infinite; } .endturn text { font-weight: 700; font-size: 16px; animation: g-ink 6s infinite; }
.target { fill: none; stroke: #ffe3a6; stroke-width: 1.8; animation: g-pulse 1.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
.chip rect { fill: #0a0d18; stroke: currentColor; } .chip text { font-weight: 700; font-size: 15px; fill: currentColor; } .chip.good { color: #8fd6a0; } .chip.even { color: #f0cd7a; }
.finger circle { fill: rgba(255, 255, 255, .9); } .finger .ripple { fill: none; stroke: #fff; stroke-width: 2; animation: g-ripple 2.5s infinite; } .finger { animation: g-tap 5s infinite; }
.sail { animation: g-sail 5s infinite; } .defend { animation: g-defend 5s infinite; } .raid { animation: g-raid 4.5s ease-in infinite; } .lurk { animation: g-lurk 6s infinite; }
.arrow { fill: #ff4a30; animation: g-warn 1.4s ease-in-out infinite; } .shield { fill: rgba(143, 200, 255, .1); stroke: #8fc8ff; stroke-width: 2; animation: g-shield 5s infinite; } .sight { fill: rgba(255, 220, 150, .09); stroke: #ffe3a6; stroke-opacity: .5; stroke-dasharray: 4 5; }
.stop { fill: #151a2c; stroke: #7482ac; } .stop.on { fill: #a9761f; stroke: #ffd27a; opacity: 0; animation: g-stop 5s infinite; }
.played { animation: g-played 4s ease-in-out infinite; } .played .card { stroke: #ffd27a; stroke-width: 2; fill: #2b2416; } .star { animation: g-warn 1.8s infinite; }
.veil { fill: rgba(150, 190, 255, .12); stroke: #a8c8ff; stroke-width: 2; stroke-dasharray: 26 5; transform-origin: 170px 84px; animation: g-break 4.5s infinite; }

@keyframes g-in { from { opacity: 0; } }
@keyframes g-roll { from { transform: rotate(-200deg) scale(.2); opacity: 0; } }
@keyframes g-out { 0%, 25% { fill: #ffd27a; } 32%, 92% { fill: #2a2d3f; } 100% { fill: #ffd27a; } }
@keyframes g-glow { 0%, 25% { opacity: .4; } 32%, 92% { opacity: 0; } 100% { opacity: .4; } }
@keyframes g-east { to { transform: translateX(14px); } } @keyframes g-west { to { transform: translateX(-14px); } }
@keyframes g-flow { to { stroke-dashoffset: -13; } } @keyframes g-surge { to { stroke-dashoffset: -34; } }
@keyframes g-open { 0%, 50% { opacity: 0; } 58%, 94% { opacity: 1; } 100% { opacity: 0; } }
@keyframes g-note { 0%, 50% { opacity: 0; } 58%, 94% { opacity: 1; } 100% { opacity: 0; } }
@keyframes g-one { 0%, 14% { opacity: 0; } 22%, 94% { opacity: 1; } 100% { opacity: 0; } } @keyframes g-two { 0%, 40% { opacity: 0; } 48%, 94% { opacity: 1; } 100% { opacity: 0; } }
@keyframes g-dot { 0%, 8% { opacity: 1; } 12%, 60% { opacity: 0; } 100% { opacity: 0; } } @keyframes g-tick { 0%, 8% { opacity: 0; } 12%, 80% { opacity: 1; } 90%, 100% { opacity: 0; } }
@keyframes g-gold { 0%, 52% { fill: #2b2618; } 58%, 94% { fill: #e2bd74; } 100% { fill: #2b2618; } } @keyframes g-ink { 0%, 52% { fill: #ece6d8; } 58%, 94% { fill: #1b1206; } 100% { fill: #ece6d8; } }
@keyframes g-pulse { 50% { transform: scale(1.12); opacity: .5; } } @keyframes g-ripple { from { r: 6px; opacity: 1; } to { r: 24px; opacity: 0; } }
@keyframes g-tap { 0%, 30% { transform: translate(84px, 96px); } 48%, 92% { transform: translate(194px, 48px); } 100% { transform: translate(84px, 96px); } }
@keyframes g-draw { 0%, 48% { stroke-dashoffset: 124; } 62%, 96% { stroke-dashoffset: 0; } 100% { stroke-dashoffset: 124; opacity: 0; } }
@keyframes g-sail { 0%, 60% { transform: translate(76px, 58px); } 84%, 97% { transform: translate(160px, 28px); } 100% { transform: translate(160px, 28px); opacity: 0; } }
@keyframes g-defend { 0%, 18% { transform: translate(290px, 104px); } 52%, 100% { transform: translate(216px, 48px); } } @keyframes g-shield { 0%, 50% { opacity: 0; } 60%, 94% { opacity: 1; } 100% { opacity: 0; } }
@keyframes g-raid { 0%, 30% { transform: translate(58px, 24px) rotate(20deg); opacity: 1; } 78% { transform: translate(132px, 60px) rotate(20deg); opacity: 1; } 92%, 100% { transform: translate(140px, 66px) rotate(20deg); opacity: 0; } }
@keyframes g-lurk { 0%, 22% { transform: translate(272px, 60px); opacity: 0; } 46%, 84% { transform: translate(170px, 56px); opacity: 1; } 100% { transform: translate(280px, 60px); opacity: 0; } }
@keyframes g-warn { 50% { opacity: .5; } } @keyframes g-stop { 0% { opacity: 0; } 8%, 88% { opacity: 1; } 100% { opacity: 0; } }
@keyframes g-played { 0%, 20% { transform: none; } 45%, 85% { transform: translateY(-12px); } } @keyframes g-break { 0%, 22% { transform: none; opacity: 1; } 44%, 100% { transform: scale(1.6); opacity: 0; } }

/* Reduced motion: show each drawing at the moment that makes its point. */
@media (prefers-reduced-motion: reduce) {
  .v-guide-back *, .v-guide-back { animation: none !important; }
  .goes.lamp { fill: #2a2d3f; } .goes.glow, .dot, .veil { opacity: 0; } .tick, .stop.on { opacity: 1; } .endturn rect { fill: #e2bd74; } .endturn text { fill: #1b1206; }
  .finger { transform: translate(194px, 48px); } .sail { transform: translate(76px, 58px); } .defend { transform: translate(216px, 48px); } .raid { transform: translate(110px, 50px) rotate(20deg); } .lurk { transform: translate(170px, 56px); }
}
@media (max-width: 560px) {
  .v-guide-back { padding: 0; place-items: end stretch; }
  .v-guide { width: 100%; max-height: 100dvh; padding: 20px 18px calc(10px + env(safe-area-inset-bottom)); clip-path: none; }
  .v-guide h2 { font-size: 23px; } .v-words { min-height: 172px; } .v-scene { margin: -20px -18px 0; height: 200px; }
  .v-orders { padding: 30px 12px 10px !important; } .v-orders li { font-size: 15px; padding: 7px 8px; } .v-try { padding: 34px 12px 12px; } .v-try-sides { grid-template-columns: 56px minmax(0, 1fr) 56px; padding-right: 26px; } .v-try-dice { gap: 4px; } .v-try-dice b { font-size: 26px; min-width: 1.15em; } .v-try-dice i { width: 25px; height: 25px; font-size: 16px; }
}
@media (max-height: 560px) {
  .v-guide { max-height: 100dvh; } .v-scene { height: 150px; } .v-guide-tip { display: none; } .v-words { min-height: 0; }
  .v-scene:is(.orders, .battle) { height: auto; min-height: 150px; }
}
</style>
