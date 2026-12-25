<script setup>
import { computed, onMounted, ref } from 'vue'
import { pointers, quietSteps, shareStep, unblockSteps } from './alertDevice'
const props = defineProps(['mode','device','busy','status','ticket'])
const emit = defineEmits(['enable','later','never','ticket','test','close'])
const dialog = ref(null), copied = ref(false), tested = ref(false)
onMounted(() => dialog.value.showModal())
const title = computed(() => ({
  ask: "Know when it's your turn", home: 'Get turn alerts on your ' + (props.device.tablet ? 'iPad' : 'iPhone'),
  blocked: 'Alerts are blocked', browser: 'Open this in your browser', done: 'Alerts are on'
})[props.mode])
const steps = computed(() => unblockSteps(props.device))
const quiet = computed(() => quietSteps(props.device))
const arrows = computed(() => pointers(props.device,props.mode))
const share = computed(() => shareStep(props.device))
/** Steps mark button names with **stars** and Apple's icons with {share} and {menu}. */
const ICONS = { '{share}': { label: 'Share icon', path: 'M10 15V2M6 5.5 10 1.5l4 4M6 9H3v13h14V9h-3' }, '{menu}': { label: 'three lines', path: 'M1 6h18M1 12h18M1 18h11' } }
const parts = text => text.split(/(\*\*.+?\*\*|\{\w+\})/).filter(Boolean).map(value => ICONS[value] ? { icon: ICONS[value] }
  : value.startsWith('**') ? { value: value.slice(2,-2), strong: true } : { value })
async function copy() {
  try { await navigator.clipboard.writeText(props.ticket); copied.value = true } catch { copied.value = false }
}
function test() { tested.value = true; emit('test') }
</script>
<template>
  <dialog ref="dialog" class="alerts-guide" :class="arrows.length && (arrows[0].at.startsWith('top') ? 'high' : 'low')" aria-labelledby="alerts-title" @close="emit('close')">
    <div v-for="arrow in arrows" :key="arrow.at" class="pointer" :class="arrow.at" aria-hidden="true"><span>{{ arrow.text }}</span><b>{{ arrow.at.startsWith('top') ? '↑' : '↓' }}</b></div>
    <section>
      <h2 id="alerts-title">{{ title }}</h2>

      <template v-if="mode === 'ask'">
        <p>Put your phone away between turns. We'll alert you when you're up, attacked or offered a deal.</p>
        <div class="shot prompt" aria-hidden="true">
          <small>Wargames wants to send you notifications</small>
          <span><i>{{ device.ios ? "Don't Allow" : 'Block' }}</i><i class="hit">Allow</i></span>
        </div>
        <ol>
          <li>Tap <b>Turn on alerts</b> below.</li>
          <li>Tap <b>Allow</b> when your {{ device.ios || device.android ? 'phone' : 'browser' }} asks.</li>
        </ol>
        <p v-if="status" role="status" class="note">{{ status }}</p>
        <button type="button" class="main" :disabled="busy" @click="emit('enable')">{{ busy ? 'Waiting for you to allow it…' : 'Turn on alerts' }}</button>
      </template>

      <template v-else-if="mode === 'home'">
        <p>Apple only allows alerts from apps on your Home Screen. It takes about a minute.</p>
        <ol>
          <li v-if="!device.movesSeat">Save your seat, so you can pick it up in the new app.
            <button v-if="!ticket" type="button" :disabled="busy" @click="emit('ticket')">Get my seat code</button>
            <span v-else class="ticket"><code>{{ ticket }}</code><button type="button" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button></span>
          </li>
          <li><template v-for="(part, i) in parts(share)" :key="i"><b v-if="part.strong">{{ part.value }}</b><svg v-else-if="part.icon" class="share" viewBox="0 0 20 24" role="img" :aria-label="part.icon.label"><path :d="part.icon.path" /></svg><template v-else>{{ part.value }}</template></template></li>
          <li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>. If it isn't listed, tap <b>View More</b> first. Leave <b>Open as Web App</b> on.</li>
          <li v-if="device.movesSeat">Open <b>Wargames</b> from your Home Screen. It should go straight to this game.</li>
          <li v-else>Open <b>Wargames</b> from your Home Screen. Tap <b>Rejoin</b>, paste your seat code and tap <b>Recover my seat</b>.</li>
          <li>Tap <b>Turn on alerts</b> there, then <b>Allow</b>.</li>
        </ol>
        <details v-if="device.movesSeat">
          <summary>Did it ask for a code?</summary>
          <p>Come back to this page and copy your seat code. In the app, paste it as the recovery code and tap <b>Recover my seat</b>.</p>
          <button v-if="!ticket" type="button" :disabled="busy" @click="emit('ticket')">Get my seat code</button>
          <span v-else class="ticket"><code>{{ ticket }}</code><button type="button" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button></span>
        </details>
        <p v-if="status" role="status" class="note">{{ status }}</p>
      </template>

      <template v-else-if="mode === 'blocked'">
        <p>This {{ device.ios || device.android ? 'phone' : 'browser' }} was told not to show alerts from the game. To allow them:</p>
        <div v-if="!device.installed && device.browser !== 'samsung'" class="shot bar" aria-hidden="true"><i class="hit">⚙</i><small>wargames</small></div>
        <ol><li v-for="step in steps" :key="step"><template v-for="(part, i) in parts(step)" :key="i"><b v-if="part.strong">{{ part.value }}</b><template v-else>{{ part.value }}</template></template></li></ol>
        <p class="note">Alerts turn on by themselves once you allow them.</p>
      </template>

      <template v-else-if="mode === 'browser'">
        <p>You opened this link inside another app, which can't show alerts.</p>
        <ol>
          <li>Tap the <b>•••</b> or <b>⋮</b> menu in the corner of this screen.</li>
          <li>Tap <b>Open in {{ device.ios ? 'Safari' : 'browser' }}</b>.</li>
          <li>Tap <b>Rejoin</b> there and use your seat code.
            <button v-if="!ticket" type="button" :disabled="busy" @click="emit('ticket')">Get my seat code</button>
            <span v-else class="ticket"><code>{{ ticket }}</code><button type="button" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button></span>
          </li>
        </ol>
        <p v-if="status" role="status" class="note">{{ status }}</p>
      </template>

      <template v-else>
        <p>We'll let you know when it's your turn. Choose which alerts you get under <b>Seat</b>.</p>
        <button type="button" @click="test">Send a test alert</button>
        <p v-if="tested" class="note"><b>Didn't see it?</b> {{ quiet }}</p>
        <button type="button" class="main" @click="dialog.close()">Done</button>
      </template>

      <footer v-if="mode !== 'done'">
        <button type="button" class="quiet" @click="emit('later')">Not now</button>
        <button type="button" class="quiet" @click="emit('never')">Don't ask again</button>
      </footer>
    </section>
  </dialog>
</template>
<style scoped>
.alerts-guide{margin:auto;padding:0;border:0;background:none;color:#f5e9cf;width:min(92vw,400px);max-height:none;overflow:visible;font:16px/1.45 system-ui}
.alerts-guide::backdrop{background:#000b}
.alerts-guide.low{margin-top:5dvh}
.alerts-guide.high{margin-top:84px}
section{background:#151916;border:1px solid #a38249;border-radius:12px;padding:18px;max-height:84dvh;overflow:auto;box-sizing:border-box}
.low section,.high section{max-height:calc(100dvh - 5dvh - 90px)}
h2{margin:0 0 6px;font-size:20px;color:#ffe2a1}
p{margin:8px 0}
ol{padding-left:22px;margin:10px 0}
li{margin:8px 0}
button{font:inherit;min-height:44px;padding:8px 14px;border-radius:8px;border:1px solid #a38249;background:#30291d;color:#ffe2a1;cursor:pointer}
button:disabled{opacity:.7;cursor:default}
li button{display:block;margin-top:6px}
summary{min-height:32px;color:#cbb88f;cursor:pointer}
.main{display:block;width:100%;margin-top:10px;background:#f4d094;color:#241910;font-weight:700}
footer{display:flex;justify-content:space-between;margin-top:8px}
.quiet{border:0;background:none;color:#cbb88f;padding:8px 2px}
.note{font-size:14px;color:#f4dca4;border-left:3px solid #e2b45f;padding-left:10px}
.ticket{display:flex;gap:8px;align-items:center;margin-top:6px}
.ticket button{margin:0;flex:none}
code{overflow-wrap:anywhere;background:#000;padding:6px 8px;border-radius:6px;font-size:14px;user-select:all}
.share{width:15px;height:18px;vertical-align:-3px;fill:none;stroke:#7fb8ff;stroke-width:2}
.shot{background:#f3f3f5;color:#222;border-radius:10px;padding:10px 12px;margin:12px 0}
.prompt span{display:flex;justify-content:flex-end;gap:14px;margin-top:8px}
.shot i{font-style:normal;padding:4px 10px}
.bar{display:flex;align-items:center;gap:8px;border-radius:22px;padding:6px 10px}
.hit{border-radius:16px;background:#1a64d6;color:#fff;outline:3px solid #e2b45f;outline-offset:2px}
.pointer{position:fixed;z-index:1;display:flex;flex-direction:column;align-items:center;color:#ffe2a1;font-weight:700;font-size:14px;text-shadow:0 1px 3px #000}
.pointer b{font-size:30px;line-height:1}
.pointer.bottom{bottom:4px;left:0;right:0}
.pointer.bottom-menu{bottom:4px;left:29.5%;transform:translateX(-50%);white-space:nowrap}
.pointer.bottom-right{bottom:4px;right:14px;align-items:flex-end}
.pointer.top,.pointer.top-left,.pointer.top-right{top:4px;flex-direction:column-reverse}
.pointer.top{left:0;right:0}
.pointer.top-left{left:14px;align-items:flex-start}
.pointer.top-right{right:14px;align-items:flex-end}
@media (prefers-reduced-motion:no-preference){.pointer b{animation:nudge 1s ease-in-out infinite alternate}@keyframes nudge{to{transform:translateY(5px)}}}
</style>
