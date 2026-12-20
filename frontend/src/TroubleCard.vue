<script setup>
// Trouble on a road or river: pay the price and finish the march, or leave the route and stop.
defineProps({ trouble: { type: Object, required: true }, busy: { type: Boolean, default: false } })
defineEmits(['answer'])
</script>

<template>
  <section class="trouble-card" :class="`way-${trouble.way}`" role="alert">
    <small>Trouble on the {{ trouble.name }}</small>
    <strong>{{ trouble.title }}</strong>
    <p>{{ trouble.text }}</p>
    <div>
      <button type="button" class="press-on" :disabled="busy" @click="$emit('answer', true)">
        <b>Press on</b><span>{{ trouble.cost }}. Finish the last {{ trouble.milesLeft.toFixed(0) }} miles.</span>
      </button>
      <button type="button" :disabled="busy" @click="$emit('answer', false)">
        <b>Stop here</b><span>Lose nothing, but go no further this turn.</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.trouble-card { grid-column: 1 / -1; padding: 12px; border: 1px solid #8a6a3a; border-radius: 8px; background: #17130f; color: #efe6d2; text-align: left; }
.trouble-card small { display: block; color: #cfb478; font-size: 12px; }
.trouble-card strong { display: block; margin-top: 2px; font-size: 18px; }
.trouble-card p { margin: 4px 0 10px; font-size: 14px; line-height: 1.4; }
.trouble-card div { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; }
.trouble-card button { min-height: 48px; padding: 8px 10px; border: 1px solid #5b4b33; border-radius: 6px; background: #231d16; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.trouble-card .press-on { border-color: #cfa656; background: #3a2d18; }
.trouble-card button:disabled { opacity: .55; cursor: default; }
.trouble-card b { display: block; font-size: 14px; }
.trouble-card span { display: block; margin-top: 2px; color: #d6cab0; font-size: 12px; line-height: 1.35; }
</style>
