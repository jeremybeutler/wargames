/**
 * Dragging your own party's icon to plan a march, shared by every campaign. The map hands over the
 * press; the rest of the gesture is followed on the window, so the icon keeps its ordinary tap.
 */
import { onBeforeUnmount, ref, watch } from 'vue'

const DRAG_START_PX = 6
const CLICK_WAIT_MS = 400
// A finger may land this far from the icon's middle and still have it: a 44 px target.
const TOUCH_REACH_PX = 22

/** A browser may still fire a click after a drag. Ignores that one, but never the player's next tap. */
function swallowNextClick() {
  const stop = () => {
    window.clearTimeout(timer)
    window.removeEventListener('click', swallow, true)
    window.removeEventListener('pointerdown', stop, true)
  }
  const swallow = event => {
    event.stopPropagation()
    event.preventDefault()
    stop()
  }
  const timer = window.setTimeout(stop, CLICK_WAIT_MS)
  window.addEventListener('click', swallow, true)
  window.addEventListener('pointerdown', stop, true)
}

/**
 * `world`, `canMove` and `markers` are refs; `origin()` gives the party's place in map percentages.
 * `ownIcon` is the selector of the icon that can be dragged. Icons carry their marker's key in
 * `data-marker`. `controls` is the selector of what lies on top of the map without being part of it.
 * `onDrop` gets the marker released on, or else the point, clamped to the map. Letting go on your own
 * icon, on a control or off the map calls the drag off.
 * `line` is the line to draw, in map percentages, while a drag is under way.
 */
export function useRouteDrag({ world, canMove, markers, origin, ownIcon, controls, onStart, onDrop, onCancel }) {
  const line = ref(null)
  let press = null // state: 'pressed', then 'dragging'; 'dropped' once called off with the finger still down
  let frame = 0

  function pointerSpot() {
    const bounds = world.value?.getBoundingClientRect()
    if (!bounds?.width || !bounds.height) return null
    return { x: ((press.x - bounds.left) / bounds.width) * 100, y: ((press.y - bounds.top) / bounds.height) * 100 }
  }

  // Redrawn every frame, so the line stays under the pointer when the map zooms beneath it.
  function draw() {
    const from = origin()
    const to = pointerSpot()
    if (!from || !to) {
      cancel()
      return
    }
    const next = { x1: from.x, y1: from.y, x2: to.x, y2: to.y }
    if (!line.value || Object.keys(next).some(key => next[key] !== line.value[key])) line.value = next
    frame = window.requestAnimationFrame(draw)
  }

  function clearLine() {
    window.cancelAnimationFrame(frame)
    line.value = null
  }

  function cancel() {
    if (!press || press.state === 'dropped') return
    const dragging = press.state === 'dragging'
    press.state = 'dropped'
    clearLine()
    if (dragging) onCancel()
  }

  function release() {
    press = null
    window.removeEventListener('pointerdown', onDown, true)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onPointerCancel)
  }

  // Any other finger calls the drag off. A new first finger means the last release was never seen.
  function onDown(event) {
    cancel()
    if (event.isPrimary) release()
  }

  function onMove(event) {
    if (event.pointerId !== press.id || press.state === 'dropped') return
    press.x = event.clientX
    press.y = event.clientY
    if (press.state !== 'pressed' || Math.hypot(press.x - press.startX, press.y - press.startY) <= DRAG_START_PX) return
    press.state = 'dragging'
    onStart()
    draw()
  }

  function onUp(event) {
    if (event.pointerId !== press.id) return
    if (press.state !== 'pressed') swallowNextClick()
    if (press.state === 'dragging') {
      press.x = event.clientX
      press.y = event.clientY
      drop()
    }
    release()
  }

  /** Whether a pointer is on the player's own icon. Icons are small on phones, so a finger gets some room. */
  function onOwnIcon(target, pointerType, x, y) {
    const icon = target.closest?.('[data-marker]')
    if (icon) return icon.matches(ownIcon)
    if (pointerType !== 'touch' || target.closest?.(controls)) return false
    const bounds = world.value?.querySelector(ownIcon)?.getBoundingClientRect()
    return Boolean(bounds) && Math.hypot(x - (bounds.left + bounds.width / 2), y - (bounds.top + bounds.height / 2)) <= TOUCH_REACH_PX
  }

  function drop() {
    const spot = pointerSpot()
    const under = document.elementFromPoint(press.x, press.y)
    const onMap = under && world.value?.parentElement.contains(under) && !under.closest(controls)
    if (!spot || !onMap || !canMove.value || onOwnIcon(under, press.pointerType, press.x, press.y)) {
      cancel()
      return
    }
    clearLine()
    const icon = under.closest('[data-marker]')
    const marker = icon && markers.value.find(item => item.key === icon.dataset.marker)
    onDrop(marker || { x: Math.max(0, Math.min(100, spot.x)), y: Math.max(0, Math.min(100, spot.y)) })
  }

  function onPointerCancel(event) {
    if (event.pointerId !== press.id) return
    cancel()
    release()
  }

  /** Call for a pointerdown on the map: a press on the player's own icon may become a drag. True if it is one. */
  function pressIcon(event) {
    if (press || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return false
    if (!canMove.value || !origin() || !onOwnIcon(event.target, event.pointerType, event.clientX, event.clientY)) return false
    press = { id: event.pointerId, pointerType: event.pointerType, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, state: 'pressed' }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onPointerCancel)
    return true
  }

  watch(canMove, can => { if (!can) cancel() })
  onBeforeUnmount(() => {
    clearLine()
    release()
  })

  return { line, pressIcon }
}
