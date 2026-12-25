<script setup>
// A castle just captured: how many units stay behind to hold it. Used by both campaigns.
import { computed, ref, watch } from 'vue'

const props = defineProps({
  /** The server's offer: { castleId, castle, units }. */
  hold: { type: Object, required: true },
  reinforce: Boolean,
  busy: { type: Boolean, default: false },
})
defineEmits(['leave'])

const count = ref(0)
// Start from what a bot would leave: a third of the army, at most 2.
watch(() => [props.hold.castleId, props.hold.units, props.reinforce], () => { count.value = props.reinforce ? 1 : Math.min(2, Math.floor(props.hold.units / 3)) }, { immediate: true })
const going = computed(() => props.hold.units - count.value)
const units = number => `${number} ${number === 1 ? 'unit' : 'units'}`
</script>

<template>
  <section class="hold-card" :aria-label="`Hold ${hold.castle}`">
    <p v-if="reinforce"><b>Reinforce {{ hold.castle }}</b> instead of regrouping. This reveals your army and ends your turn.</p>
    <p v-else><b>{{ hold.castle }} is yours.</b> How many units stay to hold it?</p>
    <div class="hold-count">
      <button type="button" aria-label="One fewer stays" :disabled="busy || count <= (reinforce ? 1 : 0)" @click="count -= 1">−</button>
      <span aria-live="polite"><b>{{ count }}</b> {{ count === 1 ? 'stays' : 'stay' }} · {{ going ? `${units(going)} in your army` : 'your leader goes on alone' }}</span>
      <button type="button" aria-label="One more stays" :disabled="busy || going <= 0" @click="count += 1">+</button>
    </div>
    <button class="hold-go" type="button" :disabled="busy" @click="$emit('leave', count)">{{ reinforce ? `Leave ${units(count)} and end turn` : count ? `Leave ${units(count)}` : 'Leave nobody' }}</button>
  </section>
</template>

<style scoped>
.hold-card { display: grid; gap: 10px; padding: 12px; border: 1px solid var(--cine-gold-hi); border-radius: 10px; background: linear-gradient(180deg, rgba(66, 48, 20, .6), rgba(14, 10, 12, .92)); }
.hold-card p { margin: 0; color: var(--cine-ink); font-size: 14px; line-height: 1.4; }
.hold-count { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.hold-count span { color: var(--cine-ink); font-size: 14px; text-align: center; }
.hold-count b { font-size: 18px; }
.hold-card button { min-height: 48px; border-radius: 8px; cursor: pointer; font: 700 15px var(--cine-body); }
.hold-card button:disabled { opacity: .5; cursor: default; }
.hold-card button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
.hold-count button { flex: 0 0 48px; border: 1px solid var(--cine-line-strong); background: #1d1920; color: var(--cine-ink); font-size: 22px; }
.hold-count button:hover:not(:disabled) { border-color: var(--cine-gold-hi); }
.hold-go { border: 1px solid var(--cine-gold-hi); background: linear-gradient(#f0cf83, #c79a48); color: #1b1408; }
.hold-go:hover:not(:disabled) { filter: brightness(1.07); }
@media (max-width: 760px) { .hold-card { gap: 8px; padding: 10px; } }
</style>
