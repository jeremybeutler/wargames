<script setup>
/** Everything that has happened, with the dice, so any result can be checked. */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
const props = defineProps({ battle: Object }); defineEmits(['close'])
const box = ref(null), only = ref(false), ui = props.battle.ui, lines = computed(() => ui.log.filter(l => !only.value || ['loss', 'vp', 'status', 'turn', 'reaction', 'challenge'].includes(l.mark)))
const down = () => nextTick(() => { if (box.value) box.value.scrollTop = box.value.scrollHeight }); onMounted(down); watch(() => ui.log.length, down)
const MARK = { shoot: 'shoot', charge: 'charge', reaction: 'reaction', vp: 'hold', loss: 'skull', status: 'stunned', challenge: 'command', strike: 'focus' }
</script>
<template><aside class="s-log s-plate" aria-label="Battle log"><header><h3>Battle log</h3><label><input v-model="only" type="checkbox"> Key moments</label><button class="s-x" aria-label="Close" @click="$emit('close')"><Icon name="close" :size="16" /></button></header><ol ref="box"><li v-for="l in lines" :key="l.n" :class="[l.side === undefined ? '' : l.side === ui.side ? 'mine' : 'theirs', l.mark]"><Icon v-if="MARK[l.mark]" :name="MARK[l.mark]" :size="14" /><span>{{ l.text }}<i v-if="l.rolls" class="num"><b v-for="(d, i) in l.rolls" :key="i">{{ d }}</b></i></span></li></ol></aside></template>
<style>
.s-log { position: absolute; top: 60px; right: 12px; bottom: 12px; z-index: 15; width: min(350px, calc(100vw - 24px)); display: grid; grid-template-rows: auto 1fr; } .s-log header { display: flex; align-items: center; gap: 14px; padding: 13px 48px 9px 17px; } .s-log label { color: var(--soft); font-size: .92em; margin-left: auto; } .s-log .s-x { top: 7px; } .s-log ol { margin: 0; padding: 0 15px 14px 17px; overflow: auto; list-style: none; } .s-log li { display: flex; gap: 7px; padding: 3px 0 3px 8px; border-left: 2px solid transparent; color: var(--soft); font-size: .95em; } .s-log li svg { flex: none; margin-top: 3px; } .s-log li.mine { border-color: var(--mine); } .s-log li.theirs { border-color: var(--theirs); border-left-style: dashed; } .s-log li.turn { margin-top: 12px; color: var(--ink); font: 600 1em var(--head); border: 0; padding-left: 0; } .s-log li.loss, .s-log li.vp { color: var(--ink); } .s-log i { font-style: normal; } .s-log i b { display: inline-block; min-width: 1.35em; margin-left: 3px; background: #d8ccaf; color: #1d1712; font-size: .8em; text-align: center; }
</style>
