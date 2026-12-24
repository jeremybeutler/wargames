<script setup>
/** The whole table at a glance: walls, units by shape, objectives, and where the camera is looking. */
import { computed, ref } from 'vue'
import { BOARDS } from '../data/boards.js'
import { solidPoly } from '../engine/terrain.js'
const props = defineProps({ battle: Object })
const canvas = ref(null), board = BOARDS[props.battle.state.board], W = 416, k = W / board.w, H = Math.round(board.h * k), ratio = computed(() => `${W} / ${H}`)
let base = null
function backdrop() {
  base = document.createElement('canvas'); base.width = W; base.height = H; const c = base.getContext('2d'); c.scale(k, k); c.fillStyle = '#2f2923'; c.fillRect(0, 0, board.w, board.h)
  for (const h of board.hills || []) { c.save(); c.translate(h.x, h.y); c.rotate((h.rot || 0) * Math.PI / 180); c.fillStyle = h.h < 0 ? 'rgba(0,0,0,.28)' : 'rgba(255,226,170,.11)'; c.beginPath(); if (h.square) c.rect(-h.rx, -h.ry, h.rx * 2, h.ry * 2); else c.ellipse(0, 0, h.rx, h.ry, 0, 0, 7); c.fill(); c.restore() }
  const poly = (p, fill) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = fill; c.fill() }
  for (const a of board.areas || []) poly(a.poly, 'rgba(188,156,104,.24)'); for (const s of board.solids || []) poly(solidPoly(s), '#8d7c62')
}
function draw(stage) {
  const c = canvas.value?.getContext('2d'); if (!c) return; if (!base) backdrop(); const { ui, state } = props.battle; c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(base, 0, 0); c.setTransform(k, 0, 0, k, 0, 0); const css = getComputedStyle(canvas.value), mine = css.getPropertyValue('--mine'), theirs = css.getPropertyValue('--theirs')
  for (const o of ui.objectives) { if (o.done) continue; c.strokeStyle = o.who === 'mine' ? mine : o.who === 'theirs' ? theirs : '#e9dfc8'; c.lineWidth = 0.55; c.beginPath(); c.arc(o.x, o.y, 2.2, 0, 7); c.stroke() }
  c.strokeStyle = '#ff5136'; c.lineWidth = 0.5; for (const m of state.strikes) { c.beginPath(); c.moveTo(m.x - 1.6, m.y - 1.6); c.lineTo(m.x + 1.6, m.y + 1.6); c.moveTo(m.x + 1.6, m.y - 1.6); c.lineTo(m.x - 1.6, m.y + 1.6); c.stroke() }
  for (const u of ui.units) { if (u.gone || u.reserve || u.joined) continue; const p = stage.centre(u.id); if (!p) continue; const own = u.side === ui.side, r = Math.min(2.4, 1 + p.r * 0.3); c.fillStyle = own ? mine : theirs; c.globalAlpha = u.done ? 0.6 : 1; c.beginPath(); if (own) c.arc(p.x, p.y, r, 0, 7); else { c.moveTo(p.x, p.y - r * 1.2); c.lineTo(p.x + r * 1.2, p.y); c.lineTo(p.x, p.y + r * 1.2); c.lineTo(p.x - r * 1.2, p.y); c.closePath() } c.fill(); if (u.id === ui.selected) { c.strokeStyle = '#fff'; c.lineWidth = 0.6; c.stroke() } c.globalAlpha = 1 }
  const a = stage.rig.at, x = a.x + board.w / 2, y = a.z + board.h / 2, s = a.dist * 0.42; c.save(); c.translate(x, y); c.rotate(-a.yaw); c.strokeStyle = 'rgba(255,244,214,.8)'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(-s * 0.62, s * 0.5); c.lineTo(-s, -s * 0.5); c.lineTo(s, -s * 0.5); c.lineTo(s * 0.62, s * 0.5); c.closePath(); c.stroke(); c.restore()
}
function go(e) { if (e.type === 'pointermove' && !e.buttons) return; const r = canvas.value.getBoundingClientRect(); props.battle.stage.rig.focus((e.clientX - r.left) / r.width * board.w - board.w / 2, (e.clientY - r.top) / r.height * board.h - board.h / 2) }
defineExpose({ draw })
</script>
<template><canvas ref="canvas" class="s-map" :width="W" :height="H" :style="{ aspectRatio: ratio }" aria-label="Map. Click to look there." @pointerdown="go" @pointermove="go"></canvas></template>
<style>.s-map { display: block; width: 100%; border: 1px solid var(--line); cursor: pointer; touch-action: none; }</style>
