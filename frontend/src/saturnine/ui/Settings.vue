<script setup>
import { settings, DEFAULTS } from '../store.js'
import { soundOn, toggleSound } from '../../sounds.js'
import { musicOn, toggleMusic } from '../../music.js'
import Icon from './Icon.vue'
const props = defineProps({ battle: Object }); defineEmits(['close'])
const ASK = { move: 'moves near you', shoot: 'shoots at you', arrive: 'brings on reserves' }, muted = key => props.battle.ui.sides[props.battle.me]?.mute[key]
const PICK = { pace: ['How fights are shown', [['full', 'Every roll'], ['standard', 'Standard'], ['fast', 'Quick']]], quality: ['Picture quality', [[0, 'Low'], [1, 'Balanced'], [2, 'High']]], text: ['Text size', [[0.9, 'Small'], [1, 'Normal'], [1.15, 'Large'], [1.3, 'Largest']]], colours: ['Side colours', [['legion', 'Gold and red'], ['clear', 'Blue and orange']]] }
const FLIP = { confirm: ['Confirm moves and phase ends', 'First click previews, second commits.'], follow: ['Follow the action', 'The camera moves to events you cannot see. Touching it takes it back.'], labels: ['Unit labels', 'Off shows them only for units you point at.'], hints: ['Hints', 'Explain a rule the first time it matters.'], calm: ['Reduce motion', 'No camera moves, shake or idle sway.'], particles: ['Full smoke and embers', 'Decoration only. It never blocks sight.'] }
const KEYS = [['W A S D', 'Slide'], ['Q E', 'Turn'], ['+ −', 'Closer, further'], ['Page Up/Down', 'Tilt'], ['F', 'Look closer'], ['V', 'Whole table'], ['Tab', 'Next unit'], ['Space', 'Confirm or skip'], ['Esc', 'Cancel'], ['R', 'Rush'], ['1 to 4', 'Formation'], ['[ ]', 'Turn formation'], ['T', 'What they see'], ['G', 'Grid'], ['I', 'Datasheet'], ['L', 'Log'], ['Backspace', 'End phase']]
</script>
<template>
  <div class="s-shade" @click.self="$emit('close')"><div class="s-plate s-sheet s-set" role="dialog" aria-label="Settings"><button class="s-x" aria-label="Close" @click="$emit('close')"><Icon name="close" /></button><div class="s-scroll">
    <h2>Settings</h2>
    <div v-for="([name, list], key) in PICK" :key="key" class="line"><span>{{ name }}</span><span class="opts"><button v-for="([id, text]) in list" :key="id" class="s-btn small" :class="{ on: settings[key] === id }" :aria-pressed="settings[key] === id" @click="settings[key] = id">{{ text }}</button></span></div>
    <hr class="s-rule">
    <label v-for="([name, text], key) in FLIP" :key="key" class="line check"><input v-model="settings[key]" type="checkbox"><span><b>{{ name }}</b><small>{{ text }}</small></span></label>
    <template v-if="battle?.seats && (!battle.net || battle.place >= 0) && !battle.ui.team.length"><hr class="s-rule"><h4>In this battle, stop and ask when the enemy</h4><label v-for="(text, key) in ASK" :key="key" class="line check"><input type="checkbox" :checked="!muted(key)" @change="battle.mute(key, !$event.target.checked)"><span>{{ text }}</span></label></template>
    <hr class="s-rule">
    <div class="line"><span>Sound</span><span class="opts"><button class="s-btn small" :class="{ on: soundOn }" :aria-pressed="soundOn" @click="toggleSound">{{ soundOn ? 'On' : 'Off' }}</button></span></div>
    <template v-if="soundOn"><label class="line"><span>Weapons and movement</span><input v-model.number="settings.effects" type="range" min="0" max="1" step="0.05"></label><label class="line"><span>Wind and machinery</span><input v-model.number="settings.ambience" type="range" min="0" max="1" step="0.05"></label></template>
    <div class="line"><span>Music</span><span class="opts"><button class="s-btn small" :class="{ on: musicOn }" :aria-pressed="musicOn" @click="toggleMusic">{{ musicOn ? 'On' : 'Off' }}</button></span></div>
    <label v-if="musicOn" class="line"><span>Music volume</span><input v-model.number="settings.music" type="range" min="0" max="1" step="0.05"></label>
    <hr class="s-rule"><h4>Keys</h4><dl class="keys"><div v-for="[k, t] in KEYS" :key="k"><dt class="s-key">{{ k }}</dt><dd>{{ t }}</dd></div></dl><p class="soft">Drag to slide, right-drag to turn, scroll to zoom. On a touch screen, use two fingers to turn and zoom.</p>
    <button class="s-link" @click="Object.assign(settings, DEFAULTS)">Restore defaults</button>
  </div></div></div>
</template>
<style>
.s-set { width: min(100%, 600px); } .s-set h2 { margin-bottom: 12px; } .s-set .line { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 42px; } .s-set .opts { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; } .s-set .check { justify-content: flex-start; cursor: pointer; } .s-set .check small { display: block; color: var(--dim); } .s-set input[type=checkbox] { width: 19px; height: 19px; accent-color: var(--gold); flex: none; } .s-set input[type=range] { width: 200px; accent-color: var(--gold); } .s-set .keys { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 5px 12px; margin: 8px 0 10px; } .s-set .keys div { display: flex; align-items: center; gap: 8px; } .s-set .keys dd { margin: 0; color: var(--soft); } .s-set .soft { color: var(--soft); margin-bottom: 8px; }
</style>
