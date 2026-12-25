<script setup>
/** The orders for the next battle, beside the command table. `leader` is the person who decides, when it is not you. */
import { computed, ref } from 'vue'
import * as C from '../campaign.js'
import { CAMPAIGN } from '../data/missions.js'
import { LEGIONS } from '../data/legions.js'
import Icon from './Icon.vue'
const props = defineProps({ c: Object, focus: String, held: Boolean, leader: String, busy: Boolean }), emit = defineEmits(['focus', 'march', 'muster', 'resume'])
const now = computed(() => C.open(props.c)), brief = computed(() => C.shaped(props.c, props.focus)), intel = ref(innerWidth > 760)
const going = computed(() => (CAMPAIGN[props.focus].limit ? C.fielded(props.c) : props.c.roster)), points = computed(() => going.value.reduce((n, u) => n + C.worth(u), 0)), over = computed(() => brief.value.mission.limit && points.value > brief.value.mission.limit)
const owed = computed(() => props.c.roster.some(u => C.honoursOwed(u) > 0 && C.choicesFor(u).length)), worn = computed(() => props.c.roster.some(u => u.alive < u.size))
</script>
<template>
  <article class="s-brief s-plate"><div><div v-if="now.length > 1" class="fork"><p>There is time for one of these. The other is left to someone else.</p><button v-for="id in now" :key="id" class="s-btn small" :class="{ on: focus === id }" :disabled="Boolean(leader)" @click="emit('focus', id)">{{ CAMPAIGN[id].name }}</button></div>
    <p class="where">{{ brief.mission.brief.place }}</p><h2>{{ brief.mission.name }}</h2><p class="lead">{{ brief.mission.brief.lead }}</p><p v-for="t in brief.mission.brief.text" :key="t">{{ t }}</p>
    <ul class="orders"><li v-for="t in brief.mission.brief.orders" :key="t"><Icon name="focus" :size="15" />{{ t }}</li></ul>
    <ul v-if="brief.notes.length" class="orders"><li v-for="n in brief.notes" :key="n.text" :class="n.good ? 'good' : 'bad'"><Icon :name="n.good ? 'done' : 'skull'" :size="15" />{{ n.text }}</li></ul>
    <button class="s-link" :aria-expanded="intel" @click="intel = !intel">Intelligence: {{ LEGIONS[brief.mission.enemy.legion].name }}</button><ul v-if="intel" class="intel"><li v-for="t in brief.mission.brief.intel" :key="t">{{ t }}</li></ul></div>
    <footer><p v-if="brief.mission.limit" class="num" :class="{ bad: over }">Sending {{ going.length }} units, {{ points }} of {{ brief.mission.limit }} points.</p>
      <p v-if="leader" class="soft">{{ leader }} chooses the force and gives the order to march.</p>
      <template v-else><p v-if="owed" class="gold">Someone has earned an honour.</p><p v-else-if="worn && !C.betrayed(c) && c.supply > 40 && brief.mission.limit" class="soft">Some squads are under strength.</p><span class="row"><button class="s-btn gold" :disabled="busy || over || !going.length" @click="emit('march')">{{ held ? 'Start again' : 'March' }}</button><button v-if="brief.mission.limit" class="s-btn" @click="emit('muster')">Muster</button><button v-if="held" class="s-btn" @click="emit('resume')">Return to the battle</button></span></template></footer></article>
</template>
