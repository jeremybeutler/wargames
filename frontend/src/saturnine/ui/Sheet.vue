<script setup>
/** A unit's datasheet: characteristics, weapons and rules, with every term explained on hover or tap. */
import { computed, ref } from 'vue'
import { LEGIONS } from '../data/legions.js'
import { modelsFor, PROFILES, pointsFor, UNITS } from '../data/units.js'
import { WEAPONS } from '../data/weapons.js'
import { describe, RULES, STATS, TERMS } from '../data/glossary.js'
import { STATUSES, stat } from '../engine/core.js'
import Icon from './Icon.vue'
const props = defineProps({ battle: Object, unit: String, entry: Object, legion: String, flat: Boolean })
defineEmits(['close'])
const u = computed(() => props.battle?.state.units[props.unit]), type = computed(() => UNITS[u.value?.type || props.entry.unit]), legion = computed(() => LEGIONS[u.value ? u.value.legion || props.battle.state.sides[u.value.side].legion : props.entry.legion || props.legion])
const models = computed(() => (u.value ? u.value.models.map(id => props.battle.state.models[id]) : modelsFor(props.entry))), g = props.battle?.g()
const rows = computed(() => { const m = new Map(); for (const x of models.value) { const k = x.profile + (x.home && x.home !== props.unit ? x.home : ''); if (!m.has(k)) m.set(k, { p: PROFILES[x.profile], model: x, n: 0, up: 0 }); const r = m.get(k); r.n += 1; if (x.alive !== false) { r.up += 1; r.model = x } } return [...m.values()] })
const cell = (r, key) => { const base = r.p[key], v = g && r.model.alive ? stat(g, r.model, key) : base; if (key === 'SV' || key === 'INV') return base ? `${base}+` : '–'; return v === undefined ? '–' : v }
const shown = computed(() => STATS.filter(([k]) => rows.value.some(r => r.p[k])))
const arms = computed(() => { const n = new Map(); for (const m of models.value) if (m.alive !== false) for (const id of m.arms) n.set(id, (n.get(id) || 0) + 1); return [...n].map(([id, count]) => ({ w: WEAPONS[id], count })) })
const guns = computed(() => arms.value.filter(a => a.w.kind === 'ranged').flatMap(a => (a.w.modes || [a.w]).map(w => ({ ...w, count: a.count })))), blades = computed(() => arms.value.filter(a => a.w.kind === 'melee'))
const notes = w => Object.entries(w.rules).map(([k, v]) => describe(k, v)).filter(Boolean)
const mod = v => (v && typeof v === 'object' ? (v.set !== undefined ? v.set : `×${v.mult}`) : v ? `${v > 0 ? '+' : ''}${v}` : '–')
const rules = computed(() => { const out = new Map(); const add = (k, v) => { if (v && RULES[k]) out.set(k, describe(k, v)) }; for (const [k, v] of Object.entries(type.value.rules || {})) add(k, v); for (const r of rows.value) for (const [k, v] of Object.entries(r.p.rules || {})) add(k, v); for (const m of models.value) if (m.alive !== false) for (const [k, v] of Object.entries(m.rules || {})) add(k, v); return [...out.values()] })
const record = computed(() => u.value?.record || {}), told = ref(null)
</script>
<template>
  <component :is="flat ? 'div' : 'div'" :class="flat ? 's-flat' : 's-shade'" @click.self="$emit('close')">
    <article :class="flat ? 's-data' : 's-plate s-sheet s-data'">
      <button v-if="!flat" class="s-x" aria-label="Close" @click="$emit('close')"><Icon name="close" /></button>
      <div :class="flat ? '' : 's-scroll'">
        <header><span class="em" :style="{ color: legion.ui }"><Icon :legion="legion.emblem" :size="38" /></span><div><h2>{{ u?.name || entry.name || type.name }}</h2><p>{{ type.name }}, {{ type.role }}, {{ legion.name }}. <span class="num">{{ u ? u.points : pointsFor(entry) }} points</span></p></div></header>
        <p class="blurb">{{ type.blurb }}</p>
        <div class="wide"><table class="s-table"><thead><tr><th>Model</th><th v-for="[k, name, text] in shown" :key="k" :title="`${name}. ${text}`">{{ k }}</th></tr></thead><tbody><tr v-for="(r, i) in rows" :key="i"><td>{{ r.p.name }} <small class="num">{{ u && r.up < r.n ? `${r.up} of ${r.n}` : r.n > 1 ? `× ${r.n}` : '' }}</small></td><td v-for="[k] in shown" :key="k">{{ cell(r, k) }}</td></tr></tbody></table></div>
        <template v-if="guns.length"><h4>Shooting</h4><div class="wide"><table class="s-table"><thead><tr><th>Weapon</th><th title="Range in inches">Range</th><th title="Firepower: dice each">FP</th><th title="Strength">S</th><th title="Armour penetration: ignores armour saves equal or worse">AP</th><th title="Damage for each wound">D</th><th>Rules</th></tr></thead><tbody><tr v-for="w in guns" :key="w.name"><td>{{ w.name }} <small>{{ w.count > 1 ? `× ${w.count}` : '' }}</small></td><td>{{ w.r === 'T' ? 'Flame' : `${w.r}"` }}</td><td>{{ w.fp }}</td><td>{{ w.s }}</td><td>{{ w.ap || '–' }}</td><td>{{ w.d }}</td><td class="r"><button v-for="n in notes(w)" :key="n.name" class="s-tag" :title="n.text" @click="told = n">{{ n.name }}</button></td></tr></tbody></table></div></template>
        <template v-if="blades.length"><h4>Close combat</h4><div class="wide"><table class="s-table"><thead><tr><th>Weapon</th><th title="Change to initiative">I</th><th title="Change to attacks">A</th><th title="Change to strength">S</th><th title="Armour penetration">AP</th><th title="Damage for each wound">D</th><th>Rules</th></tr></thead><tbody><tr v-for="{ w, count } in blades" :key="w.id"><td>{{ w.name }} <small>{{ count > 1 ? `× ${count}` : '' }}</small></td><td>{{ mod(w.im) }}</td><td>{{ mod(w.am) }}</td><td>{{ mod(w.sm) }}</td><td>{{ w.ap || '–' }}</td><td>{{ w.d }}</td><td class="r"><button v-for="n in notes(w)" :key="n.name" class="s-tag" :title="n.text" @click="told = n">{{ n.name }}</button></td></tr></tbody></table></div></template>
        <p v-if="told" class="told"><b>{{ told.name }}.</b> {{ told.text }}</p>
        <h4>Rules</h4><dl><template v-for="r in rules" :key="r.name"><dt>{{ r.name }}</dt><dd>{{ r.text }}</dd></template><dt>{{ legion.tactica.name }}</dt><dd>{{ legion.tactica.text }}</dd><dt>{{ legion.reaction.name }}</dt><dd>{{ legion.reaction.text }} Once a battle.</dd></dl>
        <template v-if="u"><template v-for="s in STATUSES" :key="s"><p v-if="u.status[s]" class="told bad"><b>{{ TERMS[s][0] }}.</b> {{ TERMS[s][1] }}</p></template><p class="blurb num">This battle: {{ record.kills || 0 }} killed, {{ u.lost || 0 }} lost, {{ record.reactions || 0 }} reactions used.</p></template>
        <slot />
      </div>
    </article>
  </component>
</template>
<style>
.s-data header { display: flex; align-items: center; gap: 14px; padding-right: 40px; } .s-data h2 { font-size: 1.6em; } .s-data header p, .s-data .blurb { color: var(--soft); } .s-data .blurb { margin: 9px 0 13px; } .s-data h4 { margin: 17px 0 3px; color: var(--gold); font-size: 1em; } .s-data .wide { overflow-x: auto; } .s-data td.r { text-align: left; } .s-data .s-tag { margin-right: 9px; padding: 0; border-width: 0 0 1px; background: none; } .s-data dl { display: grid; grid-template-columns: minmax(130px, auto) 1fr; gap: 5px 16px; margin: 4px 0; } .s-data dt { color: var(--ink); font-weight: 700; } .s-data dd { margin: 0; color: var(--soft); } .s-data .told { margin-top: 10px; padding: 8px 12px; border-left: 2px solid var(--gold); background: rgba(78, 66, 50, .3); }
@media (max-width: 600px) { .s-data dl { grid-template-columns: 1fr; gap: 0 0; } .s-data dd { margin-bottom: 7px; } .s-scroll { padding: 18px 15px; } .s-data { font-size: .95em; } }
</style>
