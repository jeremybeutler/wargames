<script setup>
// The choice after each clash of a Risk-style attack: press it, or stop here.
import { chanceLine } from './tactics.js'

defineProps({
  press: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  /** Shown outside the battle scene, where nothing else says what this is about. */
  standalone: { type: Boolean, default: false },
})
defineEmits(['press', 'stop'])
</script>

<template>
  <div class="press-card" :class="{ standalone }">
    <p v-if="standalone"><b>Your attack on {{ press.target }} can go on.</b> You have {{ press.units }}, they have {{ press.targetUnits }}.</p>
    <button class="press-go" type="button" :disabled="busy" @click="$emit('press')">
      Press the attack<span>{{ chanceLine(press.goal, press.odds) }}</span>
    </button>
    <button class="press-stop" type="button" :disabled="busy" @click="$emit('stop')">Stop here</button>
  </div>
</template>

<style scoped>
.press-card { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
.press-card p { flex: 1 1 100%; margin: 0; color: var(--cine-ink); font-size: 14px; line-height: 1.4; }
.press-card button { min-height: 48px; padding: 6px 20px; border-radius: 8px; cursor: pointer; font: 700 15px var(--cine-body); }
.press-card button:disabled { opacity: .5; cursor: default; }
.press-card button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
.press-go { border: 1px solid var(--cine-gold-hi); background: linear-gradient(#f0cf83, #c79a48); color: #1b1408; }
.press-go span { display: block; font-size: 13px; font-weight: 500; }
.press-go:hover:not(:disabled) { filter: brightness(1.07); }
.press-stop { border: 1px solid var(--cine-line-strong); background: #1d1920; color: var(--cine-ink); }
.press-stop:hover:not(:disabled) { border-color: var(--cine-gold-hi); }
.standalone { padding: 12px; border: 1px solid var(--cine-ember); border-radius: 10px; background: linear-gradient(180deg, rgba(74, 28, 18, .55), rgba(14, 10, 12, .92)); }
.standalone button { flex: 1 1 auto; }
</style>
