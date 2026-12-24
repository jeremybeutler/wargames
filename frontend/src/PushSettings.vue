<script setup>
import { ref, onMounted } from 'vue'
const props = defineProps(['base','seat'])
const labels = {turn:'Your turn',minute:'One minute left',attack:'Attacked',offer:'Diplomacy',cover:'Stand-in',over:'Game over'}
const key = ref(''), types = ref(Object.keys(labels)), status = ref(''), enabled = ref(false)
async function request(options={}) {
  const r = await fetch(props.base+'/push',{...options,headers:{'Content-Type':'application/json','X-Game-Seat':props.seat}})
  if (!r.ok) throw Error('Could not update notifications.')
  return r
}
onMounted(async()=>{
  if (!('PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator)) return
  try {
    const info = await (await request()).json()
    key.value = info.key
    if (info.types.length) {
      enabled.value = true
      types.value = info.types
    }
  } catch { /* Optional feature */ }
})
async function save() {
  try {
    let body = {types:types.value}
    if (types.value.length) {
      if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted')
        throw Error('Notifications are blocked. Check browser settings.')
      const registration = await navigator.serviceWorker.ready
      const sub = await registration.pushManager.getSubscription() ||
        await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key.value})
      body = {...body,endpoint:sub.endpoint,...sub.toJSON().keys}
    }
    await request({method:'POST',body:JSON.stringify(body)})
    enabled.value = !!types.value.length
    status.value = enabled.value ? 'Notifications saved.' : 'Notifications off.'
  } catch (error) { status.value = error.message }
}
</script>
<template>
  <fieldset v-if="key">
    <legend>Notifications</legend>
    <label v-for="(name,id) in labels" :key="id">
      <input type="checkbox" v-model="types" :value="id">{{ name }}
    </label>
    <button @click="save">{{ enabled ? 'Save alerts' : 'Notify me' }}</button>
    <small>Clear all to turn off. On iPhone add to Home Screen first and recover your seat there. Your phone controls vibration. Timers and alerts can pause while the server sleeps.</small>
    <p role="status">{{ status }}</p>
  </fieldset>
</template>
<style scoped>
label{display:flex;align-items:center;gap:10px}
fieldset{margin:15px 0;border:1px solid #93734c}
</style>
