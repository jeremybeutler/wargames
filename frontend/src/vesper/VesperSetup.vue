<script setup>
import { computed, ref } from 'vue'
import { DIFFICULTY, FLEETS, SIDES, SIDE_COLOR } from './data.js'
import { Mark } from './icons.js'
import PartyPanel from '../PartyPanel.vue'
import { partyName } from '../party'
/** Everything before the war: the title, choosing a fleet, and the lobby. The flagship flies behind it. */
const props = defineProps(['view', 'mode', 'game', 'seat', 'pick', 'saved', 'busy', 'wide'])
const emit = defineEmits(['tutorial', 'go', 'pick', 'begin', 'join', 'find', 'start', 'resume', 'exit'])
const name = ref(''), code = ref(''), level = ref(0), minutes = ref(5), chat = ref('text'), copied = ref(false)
try { name.value = partyName() || localStorage.getItem('vesper-name') || '' } catch { /* private mode */ }
const fleet = computed(() => FLEETS[props.pick])
const taken = computed(() => Object.fromEntries((props.game?.seats || []).map(s => [s.id, s.playerName])))
const seated = computed(() => props.view === 'lobby' && props.seat)
const free = computed(() => !taken.value[fleet.value.key])
function begin() {
  try { localStorage.setItem('vesper-name', name.value.trim()) } catch { /* not saved */ }
  if (props.view === 'lobby') emit('join', { playerName: name.value.trim() || 'Commander', fleet: fleet.value.key })
  else emit('begin', { playerName: name.value.trim() || 'Commander', fleet: fleet.value.key, difficulty: level.value, solo: props.mode === 'solo', chatMode: chat.value, minutes: minutes.value })
}
async function copy() {
  const link = `${location.origin}/?vesper=${props.game.code}`
  try { await navigator.clipboard.writeText(link); copied.value = true; setTimeout(() => { copied.value = false }, 2000) } catch { window.prompt('Copy this link', link) }
}
</script>

<template>
  <section v-if="view === 'title'" class="v-title">
    <p class="v-over">A campaign of the long dark</p>
    <h1>The Vesper War</h1>
    <p class="v-lede">Six lamps light every road between the stars. Four fleets have sworn to put them out, and four to keep them burning.</p>
    <nav>
      <button class="v-main" @click="emit('go', 'solo')">Solo campaign<small>Lead four fleets against the AI</small></button>
      <button @click="emit('go', 'host')">Host multiplayer<small>2–8 players · Co-op or opposing teams</small></button>
      <button @click="emit('tutorial')">How to play<small>A two-minute walkthrough with a practice battle</small></button>
      <button v-for="s in saved" :key="s.code + s.seatId" @click="emit('resume', s)">Return to {{ s.name }}<small>War {{ s.code }}</small></button>
    </nav>
    <form class="v-code" @submit.prevent="emit('find', code)">
      <label for="v-code">Join multiplayer</label>
      <input id="v-code" v-model="code" maxlength="6" placeholder="Game code" autocapitalize="characters" autocomplete="off" spellcheck="false">
      <button :disabled="code.trim().length !== 6 || busy">Join</button>
    </form>
    <button class="v-quiet" @click="emit('exit')">All campaigns</button>
  </section>

  <template v-else>
    <aside class="v-roster" aria-label="Fleets">
      <button class="v-quiet" @click="emit('go', 'title')"><Mark name="back" />Back</button>
      <div v-for="side in [1, 0]" :key="side" :style="{ '--side': SIDE_COLOR[side] }">
        <h2><Mark :name="side ? 'vigil' : 'unlit'" />{{ SIDES[side] }}<small>{{ side ? 'Keep the lamps lit' : 'Put out the lamps' }}</small></h2>
        <ul>
          <template v-for="(f, i) in FLEETS" :key="f.key">
            <li v-if="f.side === side">
              <button :aria-pressed="i === pick" :class="{ on: i === pick, gone: taken[f.key] }" :style="{ '--fleet': f.color }" :disabled="Boolean(seated)" @click="emit('pick', i)">
                <Mark :name="f.key" /><span>{{ f.name }}<small>{{ taken[f.key] ? `${taken[f.key]}${f.key === seat ? ' (you)' : ''}` : f.trait }}</small></span>
              </button>
            </li>
          </template>
        </ul>
      </div>
    </aside>

    <section class="v-dossier" :style="{ '--fleet': fleet.color }">
      <template v-if="seated">
        <p class="v-over">War {{ game.code }}</p>
        <h1>{{ game.host ? 'Gather your commanders' : 'Waiting for the host' }}</h1>
        <p>{{ game.host ? 'Send friends this code or link. Any fleet left empty is led by its allies, and an empty side is led by the AI.' : `${game.hostName} will begin the war once everyone has a fleet.` }}</p>
        <p class="v-big">{{ game.code }}</p>
        <PartyPanel @exit="emit('exit')" />
        <div class="v-teams">
          <strong>{{ game.seats.length }} / 8 players · {{ game.seats.length === 1 ? 'Waiting for friends' : 'Lobby' }}</strong>
          <p v-for="side in [0,1]" :key="side" :style="{color: SIDE_COLOR[side]}">{{ SIDES[side] }} · {{ FLEETS.filter(f => f.side === side && taken[f.key]).map(f => taken[f.key]).join(', ') || 'AI if left empty' }}</p>
          <small>Unlit move first. Allies act together and each marks ready. Join the same side for co-op.</small>
        </div>
        <div class="v-row">
          <button @click="copy"><Mark name="copy" />{{ copied ? 'Copied' : 'Copy invite link' }}</button>
          <button v-if="game.host" class="v-main" :disabled="busy" @click="emit('start')">Begin the war</button>
        </div>
      </template>
      <template v-else>
        <p class="v-over">{{ SIDES[fleet.side] }} · {{ fleet.leader }} · {{ fleet.flagship }}</p>
        <h1>{{ fleet.name }}</h1>
        <p>{{ fleet.side ? 'Defend Vesper through round 14. Keep one of its six lamps lit.' : 'Take two gates, then attack Vesper to extinguish all six lamps.' }}</p>
        <PartyPanel v-if="view === 'lobby'" @exit="emit('exit')" />
        <p v-if="view === 'lobby'">Choose an open fleet. Join a friend’s side to cooperate or the other side to compete.</p>
        <dl>
          <dt>{{ fleet.trait }}</dt><dd>{{ fleet.ability }}</dd>
          <dt>How to lead them</dt><dd>{{ fleet.style }}</dd>
        </dl>
        <form @submit.prevent="begin">
          <label>Your name<input v-model="name" maxlength="30" placeholder="Commander" autocomplete="nickname"></label>
          <fieldset v-if="view !== 'lobby'">
            <legend>{{ mode === 'solo' ? 'The enemy' : 'AI fleets' }}</legend>
            <label v-for="(d, i) in DIFFICULTY" :key="d.name" class="v-seg"><input v-model="level" type="radio" name="level" :value="i"><span>{{ d.name }}</span></label>
            <p>{{ DIFFICULTY[level].text }}</p>
          </fieldset>
          <div v-if="view !== 'lobby' && mode === 'host'" class="v-row">
            <label>Turn clock<select v-model="minutes"><option v-for="m in [0, 1, 3, 5, 10]" :key="m" :value="m">{{ m ? `${m} min` : 'Off' }}</option></select></label>
            <label>Table talk<select v-model="chat"><option value="text">Text</option><option value="voice">Voice</option><option value="both">Both</option><option value="off">Off</option></select></label>
          </div>
          <button class="v-main" :disabled="busy || !free">{{ !free ? 'This fleet is taken' : view === 'lobby' ? `Take ${fleet.name}` : mode === 'solo' ? 'Begin the war' : 'Open the war' }}</button>
        </form>
      </template>
    </section>
  </template>
</template>
