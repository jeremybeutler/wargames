<script setup>
import { ref } from 'vue'
import { playSound, soundOn, toggleSound } from './sounds.js'
import { musicOn, toggleMusic } from './music.js'
const panel = ref(null)
const iphone = /iPhone/.test(navigator.userAgent)
</script>
<template>
  <button type="button" class="audio-button" aria-label="Music and sound" title="Music and sound" aria-haspopup="dialog"
    :style="{ opacity: soundOn || musicOn ? 1 : .65 }" @click="panel.showModal()">{{ soundOn || musicOn ? '🔊' : '🔇' }}</button>
  <Teleport to="body">
    <dialog ref="panel" class="audio-panel" aria-labelledby="audio-title" @click.self="panel.close()">
      <h3 id="audio-title">Music and sound</h3>
      <button type="button" role="switch" :aria-checked="musicOn" @click="toggleMusic">Music<b>{{ musicOn ? 'On' : 'Off' }}</b></button>
      <button type="button" role="switch" :aria-checked="soundOn" @click="toggleSound">Sound effects<b>{{ soundOn ? 'On' : 'Off' }}</b></button>
      <button v-if="soundOn" type="button" @click="playSound('horn')">Test sound</button>
      <p v-if="iphone && soundOn">Can't hear anything? Turn off Silent Mode and turn up the volume.</p>
      <button type="button" class="done" @click="panel.close()">Done</button>
    </dialog>
  </Teleport>
</template>
<style>
.audio-button{flex:none;width:36px;height:36px;display:inline-grid;place-items:center;padding:0;border:1px solid rgba(217,178,106,.42);border-radius:8px;background:rgba(217,178,106,.04);font-size:14px;line-height:1;cursor:pointer}
.audio-button:hover{border-color:#d9b26a}
.audio-panel{margin:auto;width:min(88vw,320px);box-sizing:border-box;background:#151916;color:#f5e9cf;border:1px solid #a38249;border-radius:12px;padding:16px;font:16px/1.45 system-ui}
.audio-panel::backdrop{background:#0009}
.audio-panel h3{margin:0 0 10px}
.audio-panel p{margin:8px 0;font-size:14px;color:#cbb88f}
.audio-panel button{display:flex;justify-content:space-between;width:100%;min-height:46px;align-items:center;margin:8px 0;padding:8px 14px;font:inherit;background:#30291d;color:#ffe2a1;border:1px solid #a38249;border-radius:8px;cursor:pointer}
.audio-panel [aria-checked=true]{background:#5b4520;border-color:#f4d094}
.audio-panel .done{justify-content:center;background:#f4d094;color:#241910;font-weight:700}
</style>
