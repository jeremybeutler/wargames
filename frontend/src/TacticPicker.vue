<script setup>
// Picks how the next attack is fought. Tactics that can't be used here are shown, disabled, with why.
import { computed } from 'vue'
import { RISK_TACTICS, TACTICS, tacticRefusal } from './tactics.js'

const props = defineProps({
  modelValue: { type: String, default: 'assault' },
  againstWalls: { type: Boolean, default: false },
  allyNear: { type: Boolean, default: false },
  /** The game has Risk-style battles. */
  risk: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])
const tactics = computed(() => props.risk ? RISK_TACTICS : TACTICS)
const chosen = computed(() => tactics.value.find(tactic => tactic.key === props.modelValue) || tactics.value[0])

function refusal(key) {
  return tacticRefusal(key, { againstWalls: props.againstWalls, allyNear: props.allyNear })
}
</script>

<template>
  <div class="tactic-picker" role="radiogroup" aria-label="Battle tactic">
    <button v-for="tactic in tactics" :key="tactic.key" type="button" role="radio"
      :aria-checked="modelValue === tactic.key && !refusal(tactic.key)" :disabled="Boolean(refusal(tactic.key))"
      :title="refusal(tactic.key) || tactic.short" @click="emit('update:modelValue', tactic.key)">
      <b>{{ tactic.label }}</b><span>{{ refusal(tactic.key) || tactic.short }}</span>
    </button>
    <p class="tactic-note">{{ chosen.short }}</p>
  </div>
</template>

<style scoped>
.tactic-picker { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; margin: 4px 0 6px; }
.tactic-picker button { display: grid; gap: 1px; padding: 6px 8px; border: 1px solid #4a3f2c; border-radius: 7px; background: #15121180;
  color: #e9dcbd; text-align: left; cursor: pointer; font: inherit; }
.tactic-picker button b { font: 700 11.5px 'Cinzel', serif; letter-spacing: .5px; }
.tactic-picker button span { font-size: 10.5px; line-height: 1.3; opacity: .78; }
.tactic-picker button[aria-checked="true"] { border-color: #d9b45c; background: linear-gradient(#3a2b14, #241a0d); box-shadow: 0 0 0 1px #d9b45c55 inset; }
.tactic-picker button:disabled { opacity: .42; cursor: not-allowed; }
.tactic-note { display: none; }
/* Phones: one row of four, with the chosen tactic's effect spelled out underneath. */
@media (max-width: 760px) {
  .tactic-picker { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
  .tactic-picker button { min-height: 40px; place-items: center; padding: 4px 2px; text-align: center; }
  .tactic-picker button b { font-size: 10.5px; letter-spacing: .2px; }
  .tactic-picker button span { display: none; }
  .tactic-note { display: block; grid-column: 1 / -1; margin: 0; font-size: 11px; line-height: 1.35; opacity: .8; }
}
</style>
