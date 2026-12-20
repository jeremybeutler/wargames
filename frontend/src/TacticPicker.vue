<script setup>
// Picks how the next attack is fought. Tactics that can't be used here are shown, disabled, with why.
import { TACTICS, tacticRefusal } from './tactics.js'

const props = defineProps({
  modelValue: { type: String, default: 'assault' },
  againstWalls: { type: Boolean, default: false },
  allyNear: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

function refusal(key) {
  return tacticRefusal(key, { againstWalls: props.againstWalls, allyNear: props.allyNear })
}
</script>

<template>
  <div class="tactic-picker" role="radiogroup" aria-label="Battle tactic">
    <button v-for="tactic in TACTICS" :key="tactic.key" type="button" role="radio"
      :aria-checked="modelValue === tactic.key && !refusal(tactic.key)" :disabled="Boolean(refusal(tactic.key))"
      :title="refusal(tactic.key) || tactic.short" @click="emit('update:modelValue', tactic.key)">
      <b>{{ tactic.label }}</b><span>{{ refusal(tactic.key) || tactic.short }}</span>
    </button>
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
</style>
