<script setup>
import { computed } from 'vue'
import { FLEETS, SIDE_COLOR, VESPER, WORLDS } from './data.js'
import { Mark } from './icons.js'
/** The frame round a battle: who fights, how the dice fell, and the attacker's decision. */
const props = defineProps(['battle', 'busy'])
defineEmits(['decide', 'next', 'skip'])
const from = computed(() => FLEETS[props.battle.fleet])
const foe = computed(() => props.battle.guard >= 0 ? FLEETS[props.battle.guard] : null)
const foeName = computed(() => foe.value ? foe.value.name : props.battle.world === VESPER ? 'The Lamp Keep' : 'Garrison')
const foeColor = computed(() => foe.value?.color || (props.battle.owner >= 0 ? SIDE_COLOR[props.battle.owner] : '#b9c2d0'))
const lead = computed(() => {
  const b = props.battle, f = b.fight
  return f && b.step === 'result' ? [f.attackTotal, f.defenceTotal] : [b.attack + b.dice[0], b.defence + b.dice[1]]
})
const loss = n => n == null ? 'You may lose ships' : n ? `Lose ${n} ${n === 1 ? 'ship' : 'ships'}` : 'No ships lost'
const parts = list => Object.entries(list || {}).filter(([, n]) => n)
const signed = n => n > 0 ? `+${n}` : `−${-n}`
const outcome = computed(() => {
  const b = props.battle, f = b.fight
  if (!f) return null
  const good = b.mySide === from.value.side ? f.won : !f.won
  const title = b.duel ? (f.won ? 'The beam goes wide' : 'The light finds her') : f.withdrew ? 'The attack is called off' : f.won ? (f.vesper ? 'A lamp goes out' : f.captured ? `${WORLDS[b.world].name} is taken` : 'The defenders break') : 'The attack is thrown back'
  return { title, good: f.withdrew ? null : good }
})
</script>

<template>
  <div class="v-battle" :class="[`step-${battle.step}`, { flat: battle.flat }]">
    <div class="v-bar" aria-hidden="true"></div>
    <header>
      <p class="v-over">{{ battle.duel ? 'The lamps turn' : battle.world === VESPER ? 'The siege of Vesper' : 'Battle' }}</p>
      <h2>{{ WORLDS[battle.world].name }}</h2>
    </header>

    <div v-if="battle.step === 'result' && outcome" class="v-outcome" :class="{ good: outcome.good === true, bad: outcome.good === false }" role="status">
      <h2>{{ outcome.title }}</h2>
      <p>{{ battle.text }}</p>
      <p v-if="!battle.duel && !battle.fight.withdrew" class="v-equation">Attack {{ battle.attack }} + {{ battle.dice[0] }} + {{ battle.fight.attackDie2 }}{{ battle.fight.order === 'press' ? ' + ' + battle.fight.attackParts.Pressed + ' press' : '' }} = {{ lead[0] }} · Defence {{ battle.defence }} + {{ battle.dice[1] }} + {{ battle.fight.defenceDie2 }} = {{ lead[1] }}</p>
      <button class="v-main" autofocus @click="$emit('next')">Continue</button>
    </div>

    <footer>
      <div class="v-force" :style="{ '--fleet': from.color }">
        <Mark :name="from.key" />
        <div><strong>{{ from.name }}</strong><small v-if="!battle.duel">{{ parts(battle.attackParts).map(([k, n]) => `${k} ${signed(n)}`).join(' · ') }}</small></div>
      </div>
      <div class="v-dice" aria-live="polite">
        <template v-if="battle.step !== 'opening'">
          <span class="v-total" :class="{ ahead: lead[0] > lead[1] }">{{ lead[0] }}</span>
          <span class="v-die">{{ battle.dice[0] }}</span><span v-if="battle.fight?.attackDie2" class="v-die">{{ battle.fight.attackDie2 }}</span>
          <i>against</i>
          <span class="v-die foe">{{ battle.dice[1] }}</span><span v-if="battle.fight?.defenceDie2" class="v-die foe">{{ battle.fight.defenceDie2 }}</span>
          <span class="v-total" :class="{ ahead: lead[1] >= lead[0] }">{{ lead[1] }}</span>
        </template>
        <i v-else>{{ battle.duel ? 'The keepers take aim' : 'The guns open fire' }}</i>
      </div>
      <div class="v-force foe" :style="{ '--fleet': foeColor }">
        <Mark :name="foe ? foe.key : battle.world === VESPER ? 'vigil' : 'fort'" />
        <div><strong>{{ foeName }}</strong><small v-if="!battle.duel">{{ parts(battle.defenceParts).map(([k, n]) => `${k} ${signed(n)}`).join(' · ') }}</small></div>
      </div>
    </footer>

    <div v-if="battle.step === 'decide'" class="v-decide">
      <p><strong>{{ lead[0] > lead[1] ? 'You are ahead' : lead[0] === lead[1] ? 'You are level' : 'You are behind' }}, {{ lead[0] }} to {{ lead[1] }}.</strong> One die each to go, and the defender wins ties.</p>
      <div>
        <button :disabled="busy" :class="{ best: battle.advice === 'steady' }" @click="$emit('decide', 'steady')"><b>{{ battle.odds.steady }}%</b>Fight on<small>{{ loss(battle.losses?.steady) }} if you fail</small></button>
        <button class="hot" :disabled="busy" :class="{ best: battle.advice === 'press' }" @click="$emit('decide', 'press')"><b>{{ battle.odds.press }}%</b>Press the attack<small>+{{ battle.odds.bonus }}, but {{ loss(battle.losses?.press).toLowerCase() }} if you fail</small></button>
        <button :disabled="busy || !battle.odds.leave" :class="{ best: battle.advice === 'withdraw' }" @click="$emit('decide', 'withdraw')"><b class="v-out"><Mark name="back" /></b>{{ battle.odds.leave ? 'Withdraw' : 'No way back' }}<small>{{ battle.odds.leave ? `${loss(battle.losses?.withdraw)}. The order is used up` : 'The Harrow never withdraw' }}</small></button>
      </div>
    </div>
    <div v-if="battle.step === 'sure'" class="v-decide"><p><strong>You cannot lose from here.</strong> Finishing the battle.</p></div>
    <button v-if="!battle.flat && ['opening', 'finish'].includes(battle.step)" class="v-skip" @click="$emit('skip')">Skip</button>
  </div>
</template>
