<script setup>
import { computed } from 'vue'
import { ICONS } from './icons.js'
import { emblemPath } from '../gfx/heraldry.js'
const props = defineProps({ name: String, legion: String, size: { type: [Number, String], default: 18 } })
const path = computed(() => (props.legion ? emblemPath(props.legion) : ICONS[props.name] || ''))
</script>
<template>
  <svg v-if="legion" :width="size" :height="size" viewBox="-1.05 -1.05 2.1 2.1" fill="currentColor" aria-hidden="true"><path :d="path" /></svg>
  <svg v-else :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="path" /></svg>
</template>
