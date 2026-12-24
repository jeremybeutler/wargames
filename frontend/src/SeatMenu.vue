<script setup>
import { computed, ref, watch } from 'vue'
import { tripInfo } from './poll'
const props = defineProps(['game','seat','code','kind','offline','lost','player','canMove'])
defineEmits(['continue'])
const panel = ref(null), key = ref(''), name = ref(''), message = ref(''), issued = ref('')
const wanted = ref(''), available = ref([])
const held = computed(() => props.game && props.seat && !props.lost)
const trip = computed(() => props.game?.stop && props.player && tripInfo(props.game, props.player, props.game.stop))
watch(() => props.lost, lost => { if (lost) open() })
watch(() => [props.code,props.seat], () => { issued.value = '' })
async function call(action, data) {
  message.value = ''
  const code = wanted.value.trim().toUpperCase()
  if (!/^[A-Z0-9]{6}$/.test(code)) throw Error('Enter the six-character game code.')
  const kind = held.value ? props.kind : await fetch('/api/game-codes/'+code).then(async r => {
    if (!r.ok) throw Error(r.status === 429 ? 'Try again in one minute.' : 'Check the game code.')
    return (await r.json()).type === 'iron-throne' ? 'thrones' : 'games'
  })
  const r = await fetch('/api/'+kind+'/'+code+'/'+action, {
    method: data ? 'POST' : 'GET',
    headers: { 'Content-Type':'application/json', ...(held.value ? {'X-Game-Seat':props.seat} : {}) },
    body: JSON.stringify(data)
  })
  if (!r.ok) throw Error(r.status===429 ? 'Try again in one minute.' : 'Check your code, seat and name.')
  const result = r.status===204 ? {} : await r.text().then(v=>v ? JSON.parse(v) : {})
  if (result.seat) location.assign('/?'+(kind==='games'?'game':'thrones')+'='+code+'&seat='+result.seat)
  if (result.recovery) issued.value = result.recovery
  if (action==='open') available.value = result
  if (action==='release') message.value = 'Seat released.'
}
function run(action,data) { return call(action,data).catch(e=>message.value=e.message) }
function open() {
  wanted.value = props.code || ''
  available.value = []
  message.value = ''
  panel.value.showModal()
}
const navigator = window.navigator
function release(p) {
  if (confirm('Release '+p.name+' and cancel their access?')) run('release',{seat:p.id})
}
defineExpose({open})
</script>
<template>
  <button type="button" class="seat-tools" @click="open">{{ held ? 'Seat' : 'Rejoin' }}</button>
  <Teleport to="body">
    <div class="seat-alert" v-if="offline || trip" role="status">
      <span v-if="offline">Reconnecting…</span>
      <template v-else>{{ game.stop.trouble ? 'Trouble' : 'Out of movement' }} · {{ trip.miles }} mi left
        <button v-if="canMove" @click="$emit('continue',game.stop)">Continue to {{ trip.name }}</button>
      </template>
    </div>
    <dialog ref="panel" class="seat-panel">
      <button style="float:right" @click="panel.close()">Close</button>
      <h3>{{ held ? 'My seat · '+code : 'Rejoin a game' }}</h3>
      <template v-if="held">
        <p>Keep the game code and private recovery code together. Creating a new code cancels the last one.</p>
        <button @click="run('recovery',{})">Create recovery code</button>
        <p v-if="issued"><code>{{ issued }}</code> <button @click="navigator.clipboard.writeText(issued)">Copy</button></p>
        <section v-if="game.host">
          <h4>Release a lost seat</h4>
          <template v-for="p in game.seats || game.houses" :key="p.id">
            <button v-if="p.playerName && !p.bot && !p.ai" @click="release(p)">{{ p.name }}</button>
          </template>
        </section>
      </template>
      <template v-else>
        <p v-if="lost">This device lost its seat or the game could not be found.</p>
        <input v-model="wanted" placeholder="Game code" maxlength="6" @input="available=[]">
        <input v-model="key" placeholder="Private recovery code" autocomplete="off">
        <button @click="run('recover',{recovery:key.trim()})">Recover my seat</button>
        <button @click="run('open')">Find free seats</button>
        <template v-if="available.length">
          <input v-model="name" placeholder="Your name">
          <button v-for="seatId in available" :key="seatId" @click="run('claim',{seat:seatId,name})">Join as {{ seatId }}</button>
        </template>
        <a href="/">Home</a>
      </template>
      <p role="alert">{{ message }}</p>
    </dialog>
  </Teleport>
</template>
<style>
.seat-tools,.seat-panel button,.seat-alert button{background:#30291d;color:#ffe2a1;border:1px solid #a38249;border-radius:6px;padding:6px;cursor:pointer}
.seat-panel,.seat-alert{background:#151916;color:#f5e9cf;border:1px solid #a38249;border-radius:10px;padding:16px;font:16px/1.45 system-ui;max-width:min(92vw,380px)}
.seat-panel{margin:auto;max-height:88dvh;overflow:auto}
.seat-panel::backdrop{background:#0009}
.seat-panel input,.seat-panel button,.seat-panel a{display:block;margin:8px 0;padding:10px}
.seat-panel a{color:#ffe2a1}
.seat-alert{position:fixed;z-index:80;top:65px;left:50%;transform:translateX(-50%);padding:6px;width:max-content;font-size:13px}
</style>
