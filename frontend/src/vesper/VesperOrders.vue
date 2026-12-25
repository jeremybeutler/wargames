<script setup>
import { computed, ref, watch } from 'vue'
import { DEPOTS, EVENTS, FLEETS, GATES, LANES, ROUNDS, SIDES, SIDE_COLOR, STANCES, TACTICS, VESPER, WORLDS, odds } from './data.js'
import { best, chance, heldGates, hintFor, plural, reason, say, siegeState, threats, weight, why } from './advice.js'
import { Mark } from './icons.js'
/** The working panel. It shows one thing at a time: the turn, one fleet, one target, or one world. */
const props = defineProps(['game', 'picked', 'aimed', 'canAct', 'playing', 'busy'])
const emit = defineEmits(['order', 'aim', 'pick', 'show', 'hover', 'duel', 'close'])
const root = ref(null), card = ref(-1), gift = ref(false), command = ref(false), confirmDuel = ref(false), tab = ref('attack'), all = ref(false)
const g = computed(() => props.game)
const fleet = computed(() => props.picked >= 0 ? g.value.fleets[props.picked] : null)
const look = computed(() => fleet.value && FLEETS[props.picked])
const target = computed(() => fleet.value?.targets.find(t => t.world === props.aimed) || null)
watch(() => [props.picked, props.aimed], () => { card.value = top.value?.kind === 'attack' && top.value.world === props.aimed ? top.value.card : -1; gift.value = command.value = confirmDuel.value = false; if (root.value) root.value.scrollTop = 0 })

const signed = n => n > 0 ? `+${n}` : `−${-n}`
const parts = list => Object.entries(list || {}).filter(([, n]) => n)
const tone = n => n >= 65 ? 'good' : n >= 40 ? 'even' : 'poor'
const verdict = n => n >= 97 ? 'Almost certain' : n >= 85 ? 'Very likely' : n >= 65 ? 'Good odds' : n >= 40 ? 'A gamble' : 'A long shot'

// ---------------------------------------------------------------- the turn at a glance
const state = computed(() => siegeState(g.value))
const coming = computed(() => props.playing ? [] : threats(g.value))
const advice = computed(() => props.canAct ? best(g.value) : null)
/** The odds of a suggested attack, with the tactic suggested alongside it. */
const hintOdds = o => { const t = o?.kind === 'attack' && g.value.fleets[o.fleet].targets.find(x => x.world === o.world), c = t && t.cards.find(x => x.card === o.card); return t ? odds(t.attackTotal + (c?.attack || 0) - t.defenceTotal - (c?.defence || 0)) : 0 }
const adviceOdds = computed(() => hintOdds(advice.value))
function follow(o) {
  emit('pick', o.fleet)
  if (o.kind === 'attack' || o.kind === 'move') emit('aim', o.world)
  else tab.value = 'stay'
}

// ---------------------------------------------------------------- one fleet
const top = computed(() => fleet.value && props.canAct ? hintFor(g.value, fleet.value.id) : null)
/** The suggested world first, then what matters most. */
const ranked = attack => (fleet.value?.targets || []).filter(t => t.attack === attack).sort((a, b) => (b.world === top.value?.world) - (a.world === top.value?.world) || weight(g.value, b) - weight(g.value, a))
const attacks = computed(() => ranked(true)), moves = computed(() => ranked(false))
const suggested = t => top.value?.kind === 'attack' && top.value.world === t.world
/** What a row shows: the suggested attack counts its tactic, so the number matches the next page. */
const rowOdds = t => suggested(t) ? hintOdds(top.value) : chance(t)
const shownAttacks = computed(() => all.value ? attacks.value : attacks.value.slice(0, 4))
const wounded = computed(() => coming.value.find(o => o.world === fleet.value?.world))
const locked = computed(() => !fleet.value || fleet.value.side !== g.value.side ? '' : !props.canAct ? 'Orders open on your turn.' : !fleet.value.mine ? 'A teammate leads this fleet.' : fleet.value.done ? 'This fleet has its order for this turn.' : '')
watch(() => props.picked, () => { all.value = false; const k = top.value?.kind; tab.value = k === 'move' ? 'move' : k === 'muster' || k === 'dig' ? 'stay' : attacks.value.length ? 'attack' : moves.value.length ? 'move' : 'stay' }, { immediate: true, flush: 'post' })
const tabs = computed(() => [['attack', 'Attack', attacks.value.length], ['move', 'Move', moves.value.length], ['stay', 'Stay', 0]])
const dug = computed(() => fleet.value && g.value.forts.includes(fleet.value.world))

// ---------------------------------------------------------------- one target
/** The Hush takes a ship as it reaches 6 and 12. */
const price = computed(() => [4, 10].includes(g.value.hush) ? 1 : 0)
const forecast = computed(() => {
  const t = target.value
  if (!t?.attack) return null
  const extra = t.cards.find(c => c.card === card.value) || { attack: 0, defence: 0 }
  const attack = t.attackTotal + extra.attack + (gift.value ? 4 - (fleet.value.units > 1 || card.value === 2 ? price.value : 0) : 0) + (command.value ? 4 : 0), defence = t.defenceTotal + extra.defence
  return { attack, defence, odds: odds(attack - defence) }
})
/** Two copies of a tactic share one button. */
const hand = computed(() => [...new Set(g.value.hand)].map(c => ({ c, n: g.value.hand.filter(x => x === c).length })))
const withCard = c => { const e = target.value.cards.find(x => x.card === c); return e ? odds(forecast.value.attack - (target.value.cards.find(x => x.card === card.value)?.attack || 0) + e.attack - (forecast.value.defence - (target.value.cards.find(x => x.card === card.value)?.defence || 0) + e.defence)) : 0 }
const holder = t => t.guard >= 0 ? `${FLEETS[t.guard].name}, ${plural(g.value.fleets[t.guard].units, 'ship')}` : t.world === VESPER ? 'The Lamp Keep' : 'A small garrison'
const victory = computed(() => {
  const t = target.value, w = t.world
  if (w === VESPER) return 'One lamp goes out. Your fleet stays where it is.'
  const others = g.value.fleets.filter(f => f.alive && f.units != null && f.world === w && f.side !== g.value.side).length
  if (others > 1) return `${FLEETS[t.guard].name} is driven off, but another fleet still holds the world.`
  const out = ['You take the world and move in.']
  if (GATES.includes(w)) {
    const n = heldGates(g.value).length + (g.value.side ? (g.value.owner[w] === 0 ? -1 : 0) : 1)
    out.push(!g.value.side ? `You would hold ${plural(n, 'gate')}.` : g.value.owner[w] === 0 ? `That leaves the enemy ${n ? plural(n, 'gate') : 'no gates'}.` : 'The enemy would have to fight you for this gate.')
  }
  if (DEPOTS.includes(w)) out.push('You gain 2 supply.')
  if (t.guard >= 0) out.push(`${FLEETS[t.guard].name} loses a ship and falls back.`)
  return out.join(' ')
})
const defeat = computed(() => card.value === 4 ? 'No ships lost. You stay where you are.' : `You lose 1 ship and stay at ${WORLDS[fleet.value.world].name}.`)
const spends = computed(() => [card.value >= 0 && `${TACTICS[card.value].name}${TACTICS[card.value].cost ? ` (${TACTICS[card.value].cost} supply)` : ''}`, gift.value && '2 Hush', command.value && 'The Long Plan'].filter(Boolean))
function fire() { emit('order', { kind: 'attack', fleet: look.value.key, world: target.value.world, card: card.value, gift: gift.value, command: command.value }) }
const order = (kind, extra = {}) => emit('order', { kind, fleet: look.value.key, ...extra })

// ---------------------------------------------------------------- one world
const here = computed(() => g.value.fleets.filter(f => f.alive && f.units != null && f.world === props.aimed))
const near = computed(() => LANES.filter(l => l.includes(props.aimed)).map(([a, b]) => a === props.aimed ? b : a))
const tags = w => [GATES.includes(w) && 'Gate to Vesper', DEPOTS.includes(w) && 'Supply depot', g.value.forts.includes(w) && 'Fortified', g.value.bounty === w && 'Bounty'].filter(Boolean)

const duelOdds = computed(() => {
  // One die, and one more for every two lamps, against the flagship's three to seven as the Hush thickens.
  const roll = n => { let p = [1]; for (let i = 0; i < n; i++) { const q = Array(p.length + 6).fill(0); p.forEach((v, s) => { for (let d = 1; d <= 6; d++) q[s + d] += v / 6 }); p = q } return p }
  const a = roll(g.value.lanceDice || 4), b = roll(g.value.flagDice || 3)
  let win = 0
  a.forEach((p, i) => b.forEach((q, j) => { if (i > j) win += p * q }))
  return Math.round(win * 100)
})
</script>

<template>
  <section ref="root" class="v-panel" :style="look ? { '--fleet': look.color } : null">
    <button class="v-shut" :class="{ 'v-overview-close': !fleet && aimed < 0 }" :aria-label="target ? 'Back to fleet' : 'Close'" @click="emit('close')"><Mark :name="target ? 'back' : 'close'" /></button>

    <!-- One target -->
    <template v-if="target">
      <p class="v-over v-who"><Mark :name="look.key" />{{ look.name }}</p>
      <h2>{{ target.attack ? `Attack ${WORLDS[target.world].name}` : `Move to ${WORLDS[target.world].name}` }}</h2>
      <template v-if="target.attack">
        <div class="v-odds" :class="tone(forecast.odds)"><b>{{ forecast.odds }}%</b><span>chance to win<small>{{ verdict(forecast.odds) }}</small></span></div>
        <dl class="v-ends">
          <dt>Win</dt><dd>{{ victory }}</dd>
          <dt class="bad">Lose</dt><dd>{{ defeat }}</dd>
        </dl>
        <button class="v-main v-go" :disabled="busy || !canAct" @click="fire">Attack</button>
        <p v-if="spends.length" class="v-note">Also spends {{ spends.join(' and ') }}, win or lose.</p>
        <template v-if="g.hand.length">
          <h3>Play a tactic?<small>You have {{ g.supply }} supply</small></h3>
          <div class="v-cards">
            <button v-for="{ c, n } in hand" :key="c" :class="{ on: card === c }" :aria-pressed="card === c" :disabled="TACTICS[c].cost > g.supply" @click="card = card === c ? -1 : c">
              <strong>{{ TACTICS[c].name }}{{ n > 1 ? ` ×${n}` : '' }}<b v-if="withCard(c) !== forecast.odds || card === c" :class="tone(withCard(c))">{{ withCard(c) }}%</b></strong><small>{{ TACTICS[c].text }}</small><em>{{ TACTICS[c].cost ? `${TACTICS[c].cost} supply` : 'Free' }}</em>
            </button>
          </div>
        </template>
        <label v-if="picked === 0 && !g.commandUsed" class="v-tick"><input v-model="command" type="checkbox"><span>Use The Long Plan <small>+4 to this attack. Once per war</small></span></label>
        <label v-if="g.side === 0 && g.round > 1 && g.hush < 12" class="v-tick"><input v-model="gift" type="checkbox"><span>Call on the Hush <small>+4 to this attack. {{ price ? 'This time it costs each of your fleets a ship' : `At ${g.hush < 6 ? 6 : 12} Hush, each of your fleets loses a ship. You are at ${g.hush}` }}</small></span></label>
        <details class="v-why">
          <summary>Strength {{ forecast.attack }} against {{ forecast.defence }}</summary>
          <p>Each side adds two dice. The higher total wins, and the defender wins ties.</p>
          <div class="v-scales">
            <div><strong>You {{ forecast.attack }}</strong><small v-for="[k, n] in parts(target.attackParts)" :key="k">{{ k }} <b>{{ signed(n) }}</b></small></div>
            <div><strong>Them {{ forecast.defence }}</strong><small v-for="[k, n] in parts(target.defenceParts)" :key="k">{{ k }} <b>{{ signed(n) }}</b></small></div>
          </div>
        </details>
      </template>
      <template v-else>
        <p class="v-state calm">{{ reason(g, target) }}.</p>
        <p>You already hold this world, so there is no battle.</p>
        <button class="v-main v-go" :disabled="busy" @click="order('move', { world: target.world })">Move here</button>
      </template>
    </template>

    <!-- One fleet -->
    <template v-else-if="fleet">
      <p class="v-over">{{ fleet.side === g.side ? (!g.solo && fleet.key !== g.seat && fleet.mine ? 'Shared fleet' : 'Your fleet') : 'Enemy fleet' }} · {{ WORLDS[fleet.world].name }}</p>
      <h2>{{ look.name }}</h2>
      <p class="v-strength"><Mark name="ships" /><b>{{ fleet.units ?? '?' }}</b> of {{ fleet.max }} ships</p>
      <p class="v-trait">{{ look.ability }}</p>
      <p v-if="fleet.shaken" class="v-warn">Driven back in battle. This fleet cannot attack until its next turn.</p>
      <template v-if="fleet.side === g.side">
        <p v-if="locked" class="v-note">{{ locked }}</p>
        <template v-else>
          <p v-if="wounded" class="v-alert"><Mark :name="FLEETS[wounded.fleet].key" />{{ FLEETS[wounded.fleet].name }} will attack {{ WORLDS[fleet.world].name }} next.</p>
          <div class="v-tabs" role="tablist">
            <button v-for="[id, label, n] in tabs" :key="id" role="tab" :aria-selected="tab === id" :class="{ on: tab === id }" :disabled="id !== 'stay' && !n" @click="tab = id">{{ label }}<small v-if="n">{{ n }}</small></button>
          </div>
          <template v-if="tab === 'attack'">
            <ul class="v-list">
              <li v-for="t in shownAttacks" :key="t.world"><button :class="{ best: suggested(t) }" @mouseenter="emit('hover', t.world)" @mouseleave="emit('hover', -1)" @click="emit('aim', t.world)">
                <Mark :name="t.guard >= 0 ? FLEETS[t.guard].key : t.world === VESPER ? 'vigil' : GATES.includes(t.world) ? 'gate' : DEPOTS.includes(t.world) ? 'depot' : 'fort'" /><span>{{ WORLDS[t.world].name }}<small>{{ reason(g, t) }}</small><small v-if="t.guard >= 0" class="v-foe">Guarded by {{ holder(t) }}</small><small v-if="suggested(t) && top.card >= 0" class="v-with">With {{ TACTICS[top.card].name }}</small></span><b :class="tone(rowOdds(t))">{{ rowOdds(t) }}%</b>
              </button></li>
            </ul>
            <button v-if="attacks.length > shownAttacks.length" class="v-quiet" @click="all = true">Show {{ attacks.length - shownAttacks.length }} more</button>
          </template>
          <ul v-else-if="tab === 'move'" class="v-list">
            <li v-for="t in moves" :key="t.world"><button :class="{ best: top?.kind === 'move' && top.world === t.world }" @mouseenter="emit('hover', t.world)" @mouseleave="emit('hover', -1)" @click="emit('aim', t.world)">
              <Mark :name="t.world === VESPER ? 'vigil' : GATES.includes(t.world) ? 'gate' : DEPOTS.includes(t.world) ? 'depot' : 'jump'" /><span>{{ WORLDS[t.world].name }}<small>{{ reason(g, t) }}</small></span>
            </button></li>
          </ul>
          <template v-else>
            <ul class="v-list">
              <li><button :class="{ best: top?.kind === 'muster' }" :disabled="busy || fleet.muster <= 0 || g.supply < g.musterCost" @click="order('muster')">
                <Mark name="ships" /><span>Reinforce<small>{{ fleet.muster <= 0 ? 'Already at full strength' : g.supply < g.musterCost ? 'You need 1 supply' : `Grow from ${fleet.units} to ${plural(fleet.units + fleet.muster, 'ship')}. ${g.musterCost ? 'Costs 1 supply' : 'Free this round'}` }}</small></span>
              </button></li>
              <li><button :class="{ best: top?.kind === 'dig' }" :disabled="busy || dug" @click="order('dig')">
                <Mark name="fort" /><span>Fortify<small>{{ dug ? 'Already fortified' : `+3 defence at ${WORLDS[fleet.world].name} until your next turn` }}</small></span>
              </button></li>
            </ul>
            <details v-if="g.round > 2" class="v-why">
              <summary>If attacked: {{ STANCES[fleet.stance]?.name }}</summary>
              <div class="v-segs" role="radiogroup" aria-label="If attacked">
                <button v-for="(s, id) in STANCES" :key="id" role="radio" :aria-checked="fleet.stance === id" :class="{ on: fleet.stance === id }" :disabled="busy" @click="order('stance', { choice: id })">{{ s.name }}</button>
              </div>
              <p>{{ STANCES[fleet.stance]?.text }} Changing this does not use an order.</p>
            </details>
          </template>
        </template>
      </template>
      <p v-else-if="!fleet.seen" class="v-note">Out of sight. Last seen in round {{ fleet.seenRound || 1 }}.</p>
    </template>

    <!-- One world -->
    <template v-else-if="aimed >= 0">
      <p class="v-over">{{ WORLDS[aimed].title }}</p>
      <h2>{{ WORLDS[aimed].name }}</h2>
      <p :style="{ color: g.owner[aimed] >= 0 ? SIDE_COLOR[g.owner[aimed]] : null }">{{ g.owner[aimed] < 0 ? 'Unclaimed' : g.owner[aimed] === g.side ? 'Yours' : `Held by ${SIDES[g.owner[aimed]]}` }}{{ tags(aimed).length ? ` · ${tags(aimed).join(' · ')}` : '' }}</p>
      <p v-if="aimed === VESPER" class="v-state" :class="state.tone">{{ state.text }}</p>
      <p v-else-if="GATES.includes(aimed)">The Unlit need two of the four gates to attack Vesper.</p>
      <p v-else-if="DEPOTS.includes(aimed)">Whoever takes it gains 2 supply, then 1 more each round while it is linked to home.</p>
      <p class="v-note">{{ WORLDS[aimed].lore }}</p>
      <p v-if="aimed && g.owner[aimed] === g.side && !g.supplied.includes(aimed)" class="v-warn">Cut off from home. Fleets here add fewer ships and attack at −2.</p>
      <ul v-if="here.length" class="v-list"><li v-for="f in here" :key="f.id"><button @click="emit('pick', f.id)"><Mark :name="f.key" /><span>{{ FLEETS[f.id].name }}<small>{{ plural(f.units, 'ship') }}</small></span></button></li></ul>
      <h3>Next to</h3>
      <div class="v-chips"><button v-for="w in near" :key="w" @click="emit('show', w)">{{ WORLDS[w].name }}</button></div>
    </template>

    <!-- The turn at a glance -->
    <template v-else>
      <p class="v-over">{{ SIDES[g.side] }} · {{ g.side ? 'Defenders' : 'Attackers' }}</p>
      <h2>{{ g.side ? `Keep one lamp lit through round ${ROUNDS}` : `Put out all six lamps by round ${ROUNDS}` }}</h2>
      <p class="v-state" :class="state.tone">{{ state.text }}</p>
      <button v-if="advice" class="v-suggest" @click="follow(advice)">
        <small>Suggested order</small>
        <strong><Mark :name="FLEETS[advice.fleet].key" />{{ say(advice) }}<b v-if="adviceOdds" :class="tone(adviceOdds)">{{ adviceOdds }}%</b></strong>
        <span>{{ FLEETS[advice.fleet].name }}{{ advice.card >= 0 ? `, with ${TACTICS[advice.card].name}` : '' }}. {{ adviceOdds && adviceOdds < 40 ? 'A long shot. ' : '' }}{{ why(g, advice) }}</span>
      </button>
      <div v-if="!g.solo" class="v-teams">
        <h3>{{ SIDES[g.active] }} to move</h3>
        <p v-for="s in g.seats" :key="s.id">{{ s.playerName }} · {{ FLEETS.find(f => f.key === s.id)?.name }} <b>{{ s.covered ? 'AI' : s.ready ? 'Ready' : '' }}</b></p>
      </div>
      <div v-if="g.duel" class="v-duel">
        <h3>Turn the lamps on House Morrow</h3>
        <p>House Morrow is at a gate, inside the beam. Aim every lamp at that fleet: {{ g.lanceDice }} dice against {{ g.flagDice }}. Win and the war is over. Miss and the lamps burn out, and you lose.</p>
        <button v-if="!confirmDuel" @click="confirmDuel = true">{{ duelOdds }}% to win the war</button>
        <div v-else class="v-row"><button class="v-main" :disabled="busy" @click="emit('duel')">Risk it all</button><button @click="confirmDuel = false">Not yet</button></div>
      </div>
      <template v-if="g.plans?.length">
        <h3>What the enemy will do next</h3>
        <ul v-if="coming.length" class="v-list v-plans"><li v-for="o in coming" :key="o.fleet"><button class="threat" @mouseenter="emit('hover', o.world)" @mouseleave="emit('hover', -1)" @click="emit('show', o.world)">
          <Mark :name="FLEETS[o.fleet].key" /><span>Attack {{ WORLDS[o.world].name }}<small>{{ FLEETS[o.fleet].name }}, {{ plural(g.fleets[o.fleet].units, 'ship') }}</small></span></button></li></ul>
        <p v-else class="v-note">No attacks on your worlds.</p>
      </template>
      <dl v-if="g.event || g.bounty >= 0" class="v-news">
        <template v-if="g.event"><dt>This round · {{ EVENTS[g.event].name }}</dt><dd>{{ EVENTS[g.event].text }}</dd></template>
        <template v-if="g.bounty >= 0"><dt>Bounty</dt><dd>Take <button class="v-link" @click="emit('show', g.bounty)">{{ WORLDS[g.bounty].name }}</button> for 3 supply and a tactic.</dd></template>
      </dl>
    </template>
  </section>
</template>
