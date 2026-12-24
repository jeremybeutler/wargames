<script setup>
/** Who is at the table, on which side, and how to get more people here. Used in the lobby and during battle. */
import { computed, ref } from 'vue'
import QRCode from 'qrcode'
import Icon from './Icon.vue'
const props = defineProps({ view: Object, wire: Object, sides: Array, invite: Boolean }), emit = defineEmits(['error'])
const ABSENT = 45, HOST_ABSENT = 120, MOST = 3
const me = computed(() => props.view.people.find(p => p.id === props.view.you)), hosting = computed(() => props.view.host === props.view.you), fighting = computed(() => props.view.stage === 'battle'), hostPerson = computed(() => props.view.people.find(p => p.id === props.view.host))
const on = side => props.view.people.filter(p => p.side === side), quiet = p => p.id !== props.view.you && p.gone >= ABSENT
const state = p => [p.id === props.view.host && 'host', p.id === props.view.you && 'you', p.away ? 'stepped away' : quiet(p) && `not heard from for ${p.gone < 90 ? `${p.gone} seconds` : p.gone < 5400 ? `${Math.round(p.gone / 60)} minutes` : 'hours'}`].filter(Boolean).join(', ')
const may = side => me.value && me.value.side !== side && (side < 0 || on(side).length < MOST) && !(fighting.value && me.value.side >= 0)
const busy = ref(false), sure = ref(''), copied = ref(''), code = ref('')
async function go(path, body) { busy.value = true; try { await props.wire.ask(path, body) } catch (e) { emit('error', e.message) } busy.value = false }
function remove(p) { if (sure.value !== p.id) { sure.value = p.id; return } sure.value = ''; go('/remove', { seat: p.id }) }
const link = computed(() => `${location.origin}/?saturnine=${props.view.code}`)
async function copy() { try { await navigator.clipboard.writeText(link.value); copied.value = 'Copied' } catch { copied.value = link.value } setTimeout(() => { copied.value = '' }, 6000) }
async function share() { if (navigator.share) { try { await navigator.share({ title: 'Saturnine', text: `Join my table with code ${props.view.code}`, url: link.value }) } catch { /* they changed their mind */ } } else copy() }
async function qr() { code.value = code.value ? '' : await QRCode.toDataURL(link.value, { margin: 1, width: 220, color: { dark: '#1a130a', light: '#ebe1ca' } }) }
</script>
<template>
  <div class="s-people">
    <div v-if="invite" class="invite"><span>Game code</span><strong class="num">{{ view.code }}</strong><button class="s-btn small" @click="share">{{ copied || 'Send the link' }}</button><button class="s-btn small" :aria-expanded="Boolean(code)" @click="qr">{{ code ? 'Hide' : 'Show' }} QR code</button><img v-if="code" :src="code" alt="QR code that opens this table" width="180" height="180"></div>
    <section v-for="side in [0, 1]" :key="side" :class="{ foe: side }"><slot name="head" :side="side"><h3>{{ sides[side] }}</h3></slot>
      <ul><li v-for="p in on(side)" :key="p.id" :class="{ off: p.away || quiet(p) }"><Icon :name="p.away ? 'reserve' : 'people'" :size="17" /><span><b>{{ p.name }}</b><small v-if="state(p)">{{ state(p) }}</small></span>
        <button v-if="fighting && quiet(p) && !p.away" class="s-btn small" :disabled="busy" @click="go('/away', { seat: p.id, on: true })">Cover for them</button>
        <template v-if="hosting && p.id !== view.you"><button class="s-link" :disabled="busy" @click="go('/host', { seat: p.id })">Make host</button><button class="s-link" :disabled="busy" @click="remove(p)">{{ sure === p.id ? 'Really remove' : 'Remove' }}</button></template></li></ul>
      <p v-if="!on(side).some(p => !p.away)" class="soft">{{ on(side).length ? 'The AI commands until someone returns.' : 'Nobody yet. The AI commands an empty side.' }}</p>
      <button v-if="may(side)" class="s-btn small" :disabled="busy" @click="go('/side', { side })">{{ fighting ? 'Step in here' : 'Command this side' }}</button></section>
    <section v-if="on(-1).length || may(-1)" class="watch"><h3>Watching</h3><ul><li v-for="p in on(-1)" :key="p.id" :class="{ off: quiet(p) }"><Icon name="eye" :size="17" /><span><b>{{ p.name }}</b><small v-if="state(p)">{{ state(p) }}</small></span><template v-if="hosting && p.id !== view.you"><button class="s-link" @click="go('/host', { seat: p.id })">Make host</button><button class="s-link" @click="remove(p)">{{ sure === p.id ? 'Really remove' : 'Remove' }}</button></template></li></ul><button v-if="may(-1)" class="s-btn small" :disabled="busy" @click="go('/side', { side: -1 })">Watch instead</button></section>
    <p v-if="!hosting && hostPerson && hostPerson.gone >= HOST_ABSENT" class="takeover">{{ hostPerson.name }} set up this table but has gone quiet. <button class="s-btn small" :disabled="busy" @click="go('/host', { seat: view.you })">Take over as host</button></p>
  </div>
</template>
<style>
.s-people { display: grid; gap: 14px; } .s-people .invite { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; } .s-people .invite span { color: var(--soft); } .s-people .invite strong { font: 600 1.9em/1 var(--head); letter-spacing: .16em; color: var(--goldhi); user-select: all; -webkit-user-select: all; } .s-people .invite img { display: block; border: 5px solid var(--ink); }
.s-people section { display: grid; gap: 7px; justify-items: start; padding-left: 13px; border-left: 2px solid var(--mine); } .s-people section.foe { border-color: var(--theirs); } .s-people section.watch { border-color: var(--steel); } .s-people h3 { font-size: 1.12em; color: var(--mine); } .s-people .foe h3 { color: var(--theirs); } .s-people .watch h3 { color: var(--soft); } .s-people ul { width: 100%; display: grid; gap: 5px; margin: 0; padding: 0; list-style: none; } .s-people li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; min-height: 30px; } .s-people li > span { flex: 1; min-width: 120px; } .s-people li small { margin-left: 8px; color: var(--soft); } .s-people li svg { color: var(--gold); } .s-people li.off { color: var(--dim); } .s-people .takeover { padding: 9px 12px; background: rgba(126, 27, 23, .4); }
</style>
