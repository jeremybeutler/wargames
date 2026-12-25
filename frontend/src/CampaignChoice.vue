<script setup>
defineProps({ title:String, detail:String })
const revised = defineModel({type:Boolean})
</script>
<template>
  <div class="edition">
    <div role="group" aria-label="Campaign rules">
      <button type="button" :aria-pressed="!revised" @click="revised=false">Classic</button>
      <button type="button" :aria-pressed="revised" @click="revised=true">✦ {{ title }}</button>
    </div>
    <p><b>New rules · </b>{{ detail }}</p>
  </div>
</template>
<style scoped>
.edition {margin:12px 0;padding:10px;border:1px solid #88693f77;background:#100e10;border-radius:8px}
.edition div {display:grid;grid-template-columns:1fr 2fr;gap:5px}
.edition button {border-radius:5px;background:#262123;color:#e9dabd;border:1px solid transparent;font:600 14px Georgia;min-height:42px;cursor:pointer}
.edition button[aria-pressed=true] {border-color:#f0cb85;color:#251807;background:linear-gradient(#ffe9ae,#c99953)}
.edition p {margin:8px 2px 0;font:13px/1.4 system-ui;color:#d6c7af}
.edition b {color:#eac37e}
</style>
