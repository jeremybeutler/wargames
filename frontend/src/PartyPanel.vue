<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { CAMPAIGNS, chooseNext, follow, leaveParty, party } from './party'
/** What the party does next. On an end screen it picks or follows the next game; in a lobby it shows who is still coming. */
const emit = defineEmits(['exit'])
const view = computed(() => party.view)
const lobby = computed(() => view.value?.stage === 'lobby')
const staying = computed(() => view.value?.members.filter(member => !member.left) || [])
const here = computed(() => staying.value.filter(member => !member.waiting).length)
const alone = computed(() => staying.value.length < 2)
const nextName = computed(() => CAMPAIGNS[view.value?.next?.kind]?.name || '')
const picking = ref(false), kind = ref(party.kind || 'games'), revised = ref(true), players = ref(6)
const count = ref(0)
let timer = 0
function stay() { clearInterval(timer); count.value = 0 }
// Everyone follows the host by themselves after a moment, unless they tap to stay.
watch(() => view.value?.next?.code, code => {
  stay()
  if (!code || view.value.lead) return
  count.value = 10
  timer = setInterval(() => { count.value -= 1; if (count.value <= 0) { stay(); follow() } }, 1000)
}, { immediate: true })
onBeforeUnmount(stay)
async function leave() { if (await leaveParty()) emit('exit') }
</script>

<template>
  <section v-if="view && (view.members.length || view.next)" class="party" aria-label="Your party">
    <header>
      <h3>{{ alone && !lobby ? 'Play again' : 'Your party' }}</h3>
      <span v-if="lobby">{{ here }} of {{ staying.length }} ready</span>
    </header>
    <ul v-if="!alone || lobby || view.left">
      <li v-for="member in view.members" :key="member.name" :class="{ gone: member.left, waiting: member.waiting }">
        {{ member.name }}<small>{{ member.left ? 'left' : member.waiting ? 'choosing' : member.host ? 'host' : member.you ? 'you' : lobby ? 'ready' : '' }}</small>
      </li>
    </ul>

    <template v-if="view.left">
      <p>You left this party.</p>
      <button type="button" class="party-plain" :disabled="party.busy" @click="leaveParty(true)">Go back to the party</button>
    </template>
    <template v-else-if="view.next">
      <p role="status"><b>{{ view.lead ? 'You' : view.leader }}</b> chose <b>{{ nextName }}</b>.{{ count ? ` Joining in ${count}…` : '' }}</p>
      <div class="party-row">
        <button type="button" class="party-go" @click="follow">Join {{ nextName }}</button>
        <button v-if="count" type="button" class="party-plain" @click="stay">Wait here</button>
      </div>
    </template>
    <template v-else-if="view.lead && (!lobby || picking)">
      <p v-if="!alone">Choose the next game. Everyone who stays goes with you.</p>
      <div class="party-games" role="radiogroup" aria-label="Next game">
        <button v-for="(campaign, id) in CAMPAIGNS" :key="id" type="button" role="radio" :aria-checked="kind === id" @click="kind = id">{{ campaign.name }}</button>
      </div>
      <div v-if="CAMPAIGNS[kind].rules" class="party-rules" role="radiogroup" aria-label="Rules">
        <button v-for="(rule, index) in CAMPAIGNS[kind].rules" :key="rule" type="button" role="radio" :aria-checked="revised === !!index" @click="revised = !!index">{{ rule }}</button>
      </div>
      <div v-if="kind === 'games' && staying.length <= 6" class="party-rules" role="radiogroup" aria-label="Number of characters">
        <button v-for="n in [6, 8]" :key="n" type="button" role="radio" :aria-checked="players === n" @click="players = n">{{ n }} characters</button>
      </div>
      <button type="button" class="party-go" :disabled="party.busy" @click="chooseNext(kind, revised, players)">{{ party.busy ? 'Opening…' : `Play ${CAMPAIGNS[kind].name}` }}</button>
      <button v-if="lobby" type="button" class="party-plain" @click="picking = false">Keep this game</button>
    </template>
    <button v-else-if="view.lead" type="button" class="party-plain" @click="picking = true">Choose a different game</button>
    <p v-else-if="!lobby" role="status">Waiting for <b>{{ view.leader }}</b> to choose the next game.</p>

    <p v-if="party.error" class="party-error" role="alert">{{ party.error }}</p>
    <button v-if="!lobby && !view.left && !alone" type="button" class="party-plain" :disabled="party.busy" @click="leave">
      Leave the party<small v-if="view.lead && !view.next">The next player becomes the host</small>
    </button>
  </section>
</template>

<style scoped>
.party { box-sizing: border-box; display: grid; gap: 10px; width: min(100%, 460px); margin: 4px auto; padding: 14px; text-align: left; color: #efe3c8;
  background: rgba(12, 10, 12, .82); border: 1px solid rgba(214, 178, 106, .5); border-radius: 10px; font-size: 15px; line-height: 1.4; }
.party header { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.party h3 { margin: 0; color: #f1d28e; font-size: 17px; font-weight: 700; letter-spacing: .02em; }
.party header span, .party small { color: #cbbd9f; font-size: 13px; }
.party p { margin: 0; font-size: 15px; max-width: none; }
.party b { color: #ffe3a3; font-weight: 700; }
.party ul { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
.party li { display: flex; align-items: baseline; gap: 6px; padding: 4px 10px; background: rgba(214, 178, 106, .16); border-radius: 14px; overflow-wrap: anywhere; }
.party li.waiting { background: transparent; box-shadow: inset 0 0 0 1px rgba(214, 178, 106, .4); }
.party li.gone { opacity: .6; text-decoration: line-through; }
.party button { box-sizing: border-box; min-height: 44px; margin: 0; padding: 8px 12px; border-radius: 7px; border: 1px solid rgba(214, 178, 106, .45); background: #211c1d; color: #efe3c8; font: inherit; font-weight: 600; text-align: center; cursor: pointer; }
.party button[aria-checked=true] { border-color: #f0cb85; background: #57401d; color: #fff1cf; }
.party .party-go { flex: 1; border-color: transparent; background: linear-gradient(#f0d59b, #c4954a); color: #1d1406; font-weight: 700; }
.party .party-plain { background: transparent; }
.party .party-plain small { display: block; font-weight: 400; }
.party button:disabled { opacity: .6; cursor: default; }
.party button:focus-visible { outline: 2px solid #ffe3a3; outline-offset: 2px; }
.party-row, .party-rules { display: flex; flex-wrap: wrap; gap: 8px; }
.party-rules button { flex: 1 1 120px; }
.party-games { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.party-error { color: #ffb9a3; }
@media (max-width: 420px) { .party-games { grid-template-columns: 1fr; } }
</style>
