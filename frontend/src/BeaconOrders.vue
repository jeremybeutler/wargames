<script setup>
import { computed,ref,watch } from 'vue'
const props = defineProps({game:Object, party:Object, canMove:Boolean, busy:Boolean})
defineEmits(['order','target'])
const confirm = ref(false)
const free = computed(() => props.party.team === 'Free Peoples')
const open = computed(() => props.game.beacons.filter(b => !b.owner))
const here = computed(() => open.value.find(b => Math.hypot(b.x-props.party.x,b.y-props.party.y)<.5))
const recruits = computed(() => props.game.armyGrowth ? Math.max(0, Math.min(2, props.party.capacity - props.party.units)) : 2)
const effect = computed(() => free.value ? -Math.min(3,props.game.corruption) : Math.min(3,12-props.game.corruption))
watch(() => props.game.forced, () => { confirm.value=false })
</script>
<template>
  <section class="signals" aria-label="Fires of Middle-earth">
    <template v-if="confirm">
      <p>Reveal your position through round {{ game.round }}. Gain 5 movement now, lose 3 next turn. No attack{{ party.id === 'frodo' ? ' or wearing the Ring' : '' }} this turn.</p>
      <div><button type="button" :disabled="busy" @click="$emit('order','force-march',{})">Break cover</button>
      <button type="button" @click="confirm=false">Cancel</button></div>
    </template>
    <template v-else>
      <p v-if="here">Light {{ here.name }} · Reveal yourself and end your turn</p>
      <p v-else-if="open.length">Race to a beacon for troops or {{ free ? 'relief from the Eye' : 'a heavier Ring' }}.</p>
      <div v-if="here">
        <button type="button" :disabled="busy || !recruits" @click="$emit('order','beacon',{name:here.name,reward:'rally'})">{{ recruits ? (recruits === 1 ? "Rally +1 unit" : "Rally +2 units") : "Army full" }}</button>
        <button v-if="effect" type="button" :disabled="busy" @click="$emit('order','beacon',{name:here.name,reward:'burden'})">Burden {{ effect>0?'+':'' }}{{ effect }}</button>
      </div>
      <div v-if="canMove">
        <button v-if="!game.forced && !party.ringWorn" type="button" class="pace" :disabled="busy" @click="confirm=true">Forced march</button>
        <button v-for="site in open.filter(s=>s!==here)" :key="site.name" type="button" :disabled="busy" @click="$emit('target',site)">{{ site.name }}</button>
      </div>
      <p v-if="game.forced">In sight · No attack this turn · −3 movement next turn</p>
    </template>
  </section>
</template>
<style scoped>
.signals {display:grid;gap:4px;min-width:0;padding:6px 0;border-block:1px solid #ac7b4266;color:#ffda96}
p {font:12px/1.35 system-ui;margin:0}
div {display:flex;gap:4px;flex-wrap:wrap}
button {background:#34231a;color:#ffdda8;border:1px solid #966236;padding:6px 8px;min-height:38px;border-radius:5px;font:600 13px var(--cine-body, system-ui);cursor:pointer}
button:hover {background:#643c22}
button:disabled {opacity:.5}
.pace {color:#c6ece4;border-color:#466c65;background:#152726}
@media(max-width:760px) {div {flex-wrap:nowrap;overflow:auto} button {white-space:nowrap} .signals {max-width:calc(100vw - 20px)}}
</style>
