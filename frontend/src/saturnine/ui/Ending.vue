<script setup>
/** How the campaign ends: seven battles, and who got aboard. */
import { CAMPAIGN } from '../data/missions.js'
import { UNITS } from '../data/units.js'
defineProps({ c: Object })
</script>
<template>
  <section class="s-after"><div class="page"><header><h1>{{ c.ended.title }}</h1></header><p class="tale">{{ c.ended.text }}</p><ul class="roll"><li v-for="d in c.done" :key="d.id"><b>{{ CAMPAIGN[d.id].name }}</b><span :class="d.win ? 'good' : 'bad'">{{ d.win ? 'Won' : 'Lost' }}</span><span class="num">{{ d.vp[0] }} – {{ d.vp[1] }}</span><span class="num soft">{{ d.lost ? `${d.lost} dead` : 'No dead' }}</span></li></ul><h2>Aboard the Stormbird</h2><p v-if="!c.ended.units.length" class="soft">No one.</p><ul class="roll"><li v-for="u in c.roster.filter(x => c.ended.units.includes(x.name))" :key="u.id"><b>{{ u.name }}</b><span>{{ UNITS[u.unit].name }}</span><span class="num soft">{{ u.kills }} kills in {{ u.battles }} battles</span></li></ul><footer><slot /></footer></div></section>
</template>
