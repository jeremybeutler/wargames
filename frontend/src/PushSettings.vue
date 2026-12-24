<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import AlertsGuide from './AlertsGuide.vue'
import { alertDevice, guideMode } from './alertDevice'
const props = defineProps(['base','seat','code'])
const labels = {turn:'Your turn',minute:'One minute left',attack:'Attacked',offer:'Diplomacy',cover:'Stand-in',over:'Game over'}
const key = ref(''), types = ref(Object.keys(labels)), status = ref(''), enabled = ref(false), busy = ref(false)
const guideOpen = ref(false), ticket = ref('')
const device = alertDevice()
const permission = ref(device.capable ? Notification.permission : 'default')
const mode = computed(() => guideMode(device,permission.value,enabled.value))
// Turning alerts off is remembered on this device, so later games don't ask again.
const OFF = 'alerts-off', ASKED = 'alerts-asked'
const store = {
  get(name) { try { return localStorage.getItem(name) } catch { return null } },
  set(name,value) { try { value ? localStorage.setItem(name,value) : localStorage.removeItem(name) } catch { /* private window */ } }
}
let waiting = 0, watched = null, disposed = false
async function request(options={},path='/push') {
  const r = await fetch(props.base+path,{...options,headers:{'Content-Type':'application/json','X-Game-Seat':props.seat}})
  if (!r.ok) throw Error('Could not update notifications.')
  return r
}
onMounted(async()=>{
  try {
    const info = await (await request()).json()
    if (disposed) return
    key.value = info.key
    if (!key.value) return
    document.addEventListener('visibilitychange',permissionChanged)
    // Chrome on Android lets a player answer later, from the site controls.
    if (device.capable) navigator.permissions?.query({name:'notifications'}).then(p => {
      if (disposed) return
      watched = p
      p.addEventListener('change',permissionChanged)
    }).catch(()=>{})
    if (info.types.length) {
      enabled.value = true
      types.value = info.types
    } else offerByDefault()
  } catch { /* Optional feature */ }
})
onBeforeUnmount(()=>{
  disposed = true
  clearInterval(waiting)
  document.removeEventListener('visibilitychange',permissionChanged)
  watched?.removeEventListener('change',permissionChanged)
})
function permissionChanged() {
  if (!device.capable) return
  permission.value = Notification.permission
  if (permission.value === 'granted' && !enabled.value && !store.get(OFF) && props.seat !== 'host') save()
}
/** Alerts are on by default: turn them on if this device already said yes, otherwise show the guide once a game. */
function offerByDefault() {
  // The host's shared map takes no turns; they are asked at their own seat.
  if (props.seat === 'host' || store.get(OFF) || !mode.value) return
  if (device.capable && permission.value === 'granted') return save()
  if (store.get(ASKED) === props.base) return
  // Never on top of a tutorial, a battle or another window. A campaign can also ask it to wait with data-hold-alerts.
  let clear = 0
  waiting = setInterval(()=>{
    clear = document.hidden || document.querySelector('[role="dialog"],dialog[open],[data-hold-alerts]') ? 0 : clear+1
    if (clear < 3) return
    clearInterval(waiting)
    if (!enabled.value && !store.get(OFF)) openGuide()
  },500)
}
function openGuide() {
  clearInterval(waiting)
  store.set(ASKED,props.base)
  status.value = ''
  guideOpen.value = true
}
function never() {
  store.set(OFF,'1')
  guideOpen.value = false
}
/** The game code and a fresh recovery code together; the Rejoin form accepts both in one paste. */
async function makeTicket() {
  busy.value = true
  try {
    ticket.value = props.code+' '+(await (await request({method:'POST',body:'{}'},'/recovery')).json()).recovery
    status.value = 'Keep this private. It replaces any older recovery code for your seat.'
  } catch { status.value = 'Could not get your seat code. Try again.' }
  finally { busy.value = false }
}
async function testAlert() {
  try {
    const registration = await navigator.serviceWorker.ready
    await registration.showNotification('Wargames',{body:'Alerts are working.',icon:'/icon-192.png',tag:'test',data:location.href,vibrate:[80,60,120]})
  } catch { /* the guide already says where to look */ }
}
async function save() {
  if (busy.value) return
  busy.value = true
  status.value = types.value.length ? 'Turning on alerts. The first time can take up to a minute.' : 'Saving…'
  try {
    let body = {types:types.value}
    if (types.value.length) {
      if (Notification.permission !== 'granted') {
        permission.value = await Notification.requestPermission()
        if (permission.value === 'denied') throw Error('Notifications are blocked.')
        if (permission.value !== 'granted') throw Error('No answer yet. Turn on alerts again, then choose Allow.')
      }
      const registration = await navigator.serviceWorker.ready
      const sub = await registration.pushManager.getSubscription() ||
        await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key.value})
      body = {...body,endpoint:sub.endpoint,...sub.toJSON().keys}
    }
    if (disposed) return
    await request({method:'POST',body:JSON.stringify(body)})
    enabled.value = !!types.value.length
    store.set(OFF,enabled.value ? '' : '1')
    status.value = enabled.value ? 'Notifications saved.' : 'Notifications off.'
  } catch (error) { status.value = error.message }
  finally { busy.value = false }
}
</script>
<template>
  <fieldset v-if="key && mode" class="push-settings">
    <legend>Notifications</legend>
    <template v-if="mode === 'ask' || mode === 'done'">
      <label v-for="(name,id) in labels" :key="id">
        <input type="checkbox" v-model="types" :value="id">{{ name }}
      </label>
      <button :disabled="busy" @click="save">{{ enabled ? 'Save alerts' : 'Notify me' }}</button>
      <small>Clear all to turn off. Timers and alerts can pause while the server sleeps.</small>
      <p role="status">{{ status }}</p>
    </template>
    <p v-else>{{ mode === 'blocked' ? 'Alerts are blocked on this device.' : 'Alerts need a quick setup on this device.' }}</p>
    <button @click="openGuide">{{ enabled ? 'Test alerts' : 'Show me how' }}</button>
  </fieldset>
  <Teleport to="body">
    <AlertsGuide v-if="guideOpen && mode" :mode="mode" :device="device" :busy="busy" :status="status" :ticket="ticket"
      @enable="save" @ticket="makeTicket" @test="testAlert" @later="guideOpen=false" @never="never" @close="guideOpen=false" />
  </Teleport>
</template>
<style scoped>
label{display:flex;align-items:center;gap:10px}
fieldset{margin:15px 0;border:1px solid #93734c}
</style>
