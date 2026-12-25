<script setup>
import PushSettings from './PushSettings.vue'
import { computed, ref, watch } from 'vue'
import { tripInfo } from './poll'
import { forgetGame, rememberGame } from './lastGame'
const props = defineProps(['game','seat','code','kind','offline','lost','player','canMove'])
const emit = defineEmits(['continue','exit'])
const panel = ref(null), key = ref(''), name = ref(''), message = ref(''), issued = ref('')
const wanted = ref(''), available = ref([])
const held = computed(() => props.game && props.seat && !props.lost)
const trip = computed(() => props.game?.stop && props.player && tripInfo(props.game, props.player, props.game.stop))
watch(() => props.lost, lost => { if (lost) { forgetGame(props.code); open() } })
// The host's shared map takes no turns, so the app reopens a player's own seat instead.
watch([() => held.value && props.seat !== 'host', () => props.code, () => props.seat,
  () => Boolean(props.game?.winner || props.game?.status === 'over')], ([own,code,seat,over]) => {
  if (own && code) over ? forgetGame(code,seat) : rememberGame(props.kind,code,seat)
}, { immediate:true })
watch(() => [props.code,props.seat], () => { issued.value = '' })
async function call(action, data) {
  message.value = ''
  const code = wanted.value.trim().toUpperCase()
  if (!/^[A-Z0-9]{6}$/.test(code)) throw Error('Enter the six-character game code.')
  const kind = held.value ? props.kind : await fetch('/api/game-codes/'+code).then(async r => {
    if (!r.ok) throw Error(r.status === 429 ? 'Try again in one minute.' : 'Check the game code.')
    return { 'iron-throne':'thrones', 'vesper-war':'vesper', saturnine:'saturnine' }[(await r.json()).type] || 'games'
  })
  // Saturnine shows its own list of places to take.
  if (kind==='saturnine' && action==='open') return location.assign('/?saturnine='+code)
  const r = await fetch('/api/'+kind+'/'+code+'/'+action, {
    method: data ? 'POST' : 'GET',
    headers: { 'Content-Type':'application/json', ...(held.value ? {'X-Game-Seat':props.seat} : {}) },
    body: JSON.stringify(data)
  })
  if (!r.ok) throw Error(r.status===429 ? 'Try again in one minute.' : 'Check your code, seat and name.')
  const result = r.status===204 ? {} : await r.text().then(v=>v ? JSON.parse(v) : {})
  if (result.seat && result.recovery) {
    window.prompt('Save your new private recovery code for '+code, result.recovery)
  }
  if (result.seat) location.assign('/?'+(kind==='games'?'game':kind)+'='+code+'&seat='+result.seat)
  if (result.recovery) issued.value = result.recovery
  if (action==='open') {
    available.value = result
    if (!result.length) message.value = 'No seats available.'
  }
  if (action==='clock') {
    message.value = 'Saved'
    window.dispatchEvent(new Event('online'))
  }
  if (action==='release') message.value = 'Seat released.'
}
/** The alerts guide copies the game code and recovery code together, so one paste fills both boxes. */
function splitTicket() {
  const both = key.value.trim().match(/^([A-Z0-9]{6})\s+(\S+)$/i)
  if (both) [wanted.value,key.value] = [both[1].toUpperCase(),both[2]]
}
function run(action,data) { return call(action,data).catch(e=>message.value=e.message) }
function open(find = false) {
  wanted.value = props.code || ''
  available.value = []
  message.value = ''
  panel.value.showModal()
  if (find === true) run("open")
}
const navigator = window.navigator
function release(p) {
  if (confirm('Release '+p.name+' and cancel their access?')) run('release',{seat:p.id})
}
const clock = computed(()=>props.game?.clock)
const playing = computed(()=>props.game?.status==='campaign' && !props.game?.winner)
const urgent = computed(()=>props.seat === (props.game?.activeHouse || props.game?.activeCharacter) && clock.value?.seconds <= 30)
const time = computed(()=>{
  if (!playing.value || !clock.value) return ''
  if (clock.value.paused) return 'Paused'
  if (clock.value.covered) return 'Return'
  if (clock.value.finishing) return 'Bot finishing'
  const seconds = clock.value.seconds
  return clock.value.minutes ? Math.floor(seconds/60)+'∶'+String(seconds%60).padStart(2,'0') : ''
})
function leave() {
  if (confirm('A bot will play. Anyone with the game code may take this seat if joining is enabled. Continue?')) run('clock',{action:'leave'})
}
/** Back to the start page. The seat stays theirs and is listed there to resume. */
function exit() {
  panel.value.close()
  emit('exit')
}
defineExpose({open})
</script>
<template>
  <button type="button" class="seat-tools" :class="{urgent:urgent && time}" @click="open()">{{ held ? 'Seat' : 'Rejoin' }}<small v-if="time" style="display:block">{{ time }}</small></button>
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
        <button class="exit" @click="exit">‹ Back to start page</button>
        <p class="hint">Your seat is saved. Resume from the start page any time.</p>
        <section v-if="clock && game.host">
          <label v-if="game.status==='lobby'">Turn clock
            <select :value="clock.minutes" @change="run('clock',{minutes:Number($event.target.value)})">
              <option v-for="m in [0,1,3,5,10]" :key="m" :value="m">{{ m ? m+' min' : 'Off' }}</option>
            </select>
          </label>
          <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" :checked="clock.joining" @change="run('clock',{joining:$event.target.checked})">Allow mid-game joining</label>
          <button v-if="playing" @click="run('clock',{paused:!clock.paused})">{{ clock.paused ? 'Resume' : 'Pause' }}</button>
        </section>
        <section v-else-if="playing && clock">
          <button v-if="clock.covered" @click="run('clock',{action:'return'})">Take back my seat</button>
          <button v-else @click="leave">Let a bot play for me</button>
        </section>
        <p v-if="clock?.minutes">When time runs out a hard bot finishes your turn. After three misses, use Seat to take back control.</p>
        <PushSettings :key="code+seat" :base="'/api/'+kind+'/'+code" :code="code" :seat="seat" />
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
        <input v-model="key" placeholder="Private recovery code" autocomplete="off" @input="splitTicket">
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
.seat-tools.urgent{background:#972b1a;color:white}
.seat-tools,.seat-panel button,.seat-alert button{background:#30291d;color:#ffe2a1;border:1px solid #a38249;border-radius:6px;padding:6px;cursor:pointer}
.seat-panel,.seat-alert{background:#151916;color:#f5e9cf;border:1px solid #a38249;border-radius:10px;padding:16px;font:16px/1.45 system-ui;max-width:min(92vw,380px)}
.seat-panel{margin:auto;max-height:88dvh;overflow:auto}
.seat-panel::backdrop{background:#0009}
.seat-panel input,.seat-panel button,.seat-panel a{display:block;margin:8px 0;padding:10px}
.seat-panel .exit{width:100%;font-weight:700}
.seat-panel .hint{margin:-2px 0 10px;font-size:14px;color:#cbb88f}
.seat-panel a{color:#ffe2a1}
.seat-alert{position:fixed;z-index:80;top:65px;left:50%;transform:translateX(-50%);padding:6px;width:max-content;font-size:13px}
</style>
