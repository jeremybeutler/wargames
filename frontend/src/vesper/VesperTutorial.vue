<script setup>
import { computed, onMounted, ref } from 'vue'
import { Mark } from './icons.js'
import { odds } from './data.js'

const emit = defineEmits(['close', 'solo'])
defineProps({ canStart: Boolean, live: Boolean })
const modal = ref(null)
const step = ref(0)
const choice = ref('')
const lessons = [
  ['Save the six lamps', 'You’re the Vigil, in gold. Keep at least one lamp lit through round 14 or destroy House Morrow. The purple Unlit attack first. Each win at Vesper puts out one lamp.'],
  ['Choose a fleet', 'The Unlit hold two of the four gates. That lets them attack Vesper. You can close the route by taking Sorrel. Select your Lampwrights at Rimewatch.'],
  ['Choose a target', 'The line connects your fleet to Sorrel. Attack the purple gate to block the siege. You could also jump to a friendly world, dig in to defend or muster more ships.'],
  ['Read the odds', 'Your six ships face a garrison worth three. Each side adds two dice. The defender wins ties. Opening fire spends this fleet’s order, even if you withdraw.'],
  ['Decide after the first volley', 'You rolled 6. The garrison rolled 5. One die remains on each side. Press adds 2 and risks another ship if you lose. Here it guarantees victory.'],
  ['Check what changed', ''],
  ['Finish your phase', 'Your other three fleets can still act. Supply pays for ships and tactics. Try ending this practice phase after they finish their orders.'],
  ['Ready for a campaign', 'The Unlit act first each round. Against AI, look for intercepted orders before you act. Against people, scouts reveal nearby fleets and enemy plans stay hidden.'],
]
const won = computed(() => step.value >= 5 && choice.value !== 'Withdraw')
const result = computed(() => choice.value === 'Withdraw'
  ? 'You kept all six ships but spent the order. Both enemy gates are still open. Try the attack again to close the route.'
  : 'Sorrel is yours. The enemy holds one gate, so the route to Vesper is closed. No lamps were lost. Watch for a counterattack next phase.')
function go(n) {
  step.value = n
  modal.value.scrollTop = 0
  modal.value.focus()
}
function decide(order) { choice.value = order; go(5) }
onMounted(() => modal.value.showModal())
</script>

<template>
  <dialog ref="modal" class="v-drill" aria-labelledby="lesson-title" @cancel.prevent="emit('close')">
    <div class="v-training-row"><span>Practice · {{ step + 1 }} / 8</span><button @click="emit('close')">Exit tutorial</button></div>
    <p v-if="live" class="v-warn">Practice only. Your online game continues while you read.</p>
    <div class="v-training-map" aria-label="Practice map">
      <div class="v-training-lamps"><i v-for="i in 6" :key="i"></i></div>
      <strong>Vesper</strong>
      <div class="v-training-row">
        <span><Mark name="gate"/> Rimewatch</span>
        <span :class="{ enemy: !won }"><Mark name="gate"/> Sorrel</span>
      </div>
      <small>{{ won ? '1 enemy gate · Siege blocked' : '2 enemy gates · Siege possible' }}</small>
    </div>
    <div aria-live="polite" :key="step">
      <h2 id="lesson-title">{{ lessons[step][0] }}</h2>
      <p>{{ step === 5 ? result : lessons[step][1] }}</p>
    </div>
    <button v-if="step === 1" class="v-main" @click="go(2)"><Mark name="lampwrights"/> The Lampwrights · 6 ships</button>
    <button v-else-if="step === 2" class="v-main" @click="go(3)">Attack Sorrel · {{ odds(3) }}%</button>
    <template v-else-if="step === 3">
      <b>6 attack vs 3 defence · {{ odds(3) }}% before the volley</b>
      <button class="v-main" @click="go(4)">Open fire</button>
    </template>
    <template v-else-if="step === 4">
      <b>6 + 6 = 12 &nbsp; against &nbsp; 3 + 5 = 8</b>
      <div class="v-row"><button v-for="(label, i) in ['Hold steady', 'Press', 'Withdraw']" :key="label" @click="decide(label)">{{ label }}<small>{{ ['92%', '100%', 'No loss'][i] }}</small></button></div>
    </template>
    <template v-else-if="step === 5">
      <b v-if="won">Final dice · 3 and 5. {{ choice === 'Press' ? '12 + 3 + 2 = 17' : '12 + 3 = 15' }} beats 8 + 5 = 13.</b>
      <button class="v-main" @click="go(won ? 6 : 4)">{{ won ? 'Return to your fleets' : 'Retry the volley' }}</button>
    </template>
    <template v-else-if="step === 7">
      <p>In multiplayer, command your fleet and share unclaimed fleets with allies. Everyone on your side must finish. An empty side plays by AI.</p>
      <button v-if="canStart" class="v-main" @click="emit('solo')">Set up a solo game</button>
      <button class="v-main" @click="emit('close')">{{ canStart ? 'Back to menu' : 'Return to game' }}</button>
    </template>
    <button v-else class="v-main" @click="go(step + 1)">{{ step === 6 ? 'End phase' : 'Defend Vesper' }}</button>
    <div class="v-training-row"><button v-if="step" @click="go(step - 1)">← Back</button><small>Scripted example · No orders sent</small></div>
  </dialog>
</template>

<style scoped>
.v-drill { width:min(490px,94vw); max-height:92dvh; padding:clamp(16px,4vw,28px); color:var(--ink); background:#0b1020; border:1px solid var(--edge); border-top:3px solid var(--brass); }
.v-drill[open] { display:grid; gap:15px }
.v-drill::backdrop { background:#020510db }
.v-drill h2 { color:#ffe2a5; line-height:1.15; margin-bottom:9px }
.v-training-row { display:flex; align-items:center; justify-content:space-between; gap:10px; color:var(--brass) }
.v-training-row button { min-height:38px; text-decoration:underline; text-underline-offset:4px }
.v-training-map { background:radial-gradient(ellipse at 50% 35%, #66513455, transparent 60%),#060918; padding:15px 12px; text-align:center; display:grid; gap:9px; color:#ffd788 }
.v-training-map .v-training-row { background:linear-gradient(#bfa366,#bfa366) center / 88% 1px no-repeat }
.v-training-map span { background:#29202b; border:1px solid currentColor; display:flex; align-items:center; gap:4px; padding:7px; font-size:15px }
.v-training-map .enemy { color:#d1a3ff; background:#291b43 }
.v-training-lamps { display:flex; justify-content:center; gap:9px }
.v-training-lamps i { width:9px; height:14px; background:#ffda76; border-radius:50%; box-shadow:0 0 12px #fdb832 }
.v-drill .v-row button { padding:8px 4px }
.v-drill .v-row small { display:block }
</style>
