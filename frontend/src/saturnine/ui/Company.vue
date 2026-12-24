<script setup>
/** The strip over the command table: how the campaign stands. */
import * as C from '../campaign.js'
import { LEGIONS } from '../data/legions.js'
import Icon from './Icon.vue'
defineProps({ c: Object })
</script>
<template>
  <header class="s-bar2"><slot name="left" /><span class="big"><Icon :legion="LEGIONS[c.legion].emblem" :size="26" /><b>Dakar's Company</b></span><span class="num soft">{{ c.done.length }} of 7 battles</span><span v-if="!C.betrayed(c)" class="num soft"><b>{{ c.supply }}</b> supply</span><span v-if="c.dead" class="num soft">{{ c.dead }} dead</span><span v-if="c.doctrine" class="soft" :title="C.DOCTRINES[c.doctrine].text">{{ C.DOCTRINES[c.doctrine].name }}</span><span class="grow"></span><slot /></header>
</template>
