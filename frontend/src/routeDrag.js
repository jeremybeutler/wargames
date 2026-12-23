/**
 * Dragging your own party's icon to plan a march, shared by every campaign. The map hands over the
 * press; the rest of the gesture is followed on the window, so the icon keeps its ordinary tap.
 */
import { onBeforeUnmount, ref, watch } from 'vue'

const DRAG_START_PX = 6
const CLICK_WAIT_MS = 400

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
 * `data-marker`. `onDrop` gets the marker released on, or else the point, clamped to the map.
 * `line` is the line to draw, in map percentages, while a drag is under way.
 */
export function useRouteDrag({ world, canMove, markers, origin, ownIcon, onStart, onDrop, onCancel }) {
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
    line.value = { x1: from.x, y1: from.y, x2: to.x, y2: to.y }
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

  // Any other finger calls the drag off. The same pointer again means its release was never seen.
  function onDown(event) {
    cancel()
    if (event.pointerId === press.id) release()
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

  function drop() {
    const spot = pointerSpot()
    const under = document.elementFromPoint(press.x, press.y)?.closest('[data-marker]')
    const icon = under && world.value?.contains(under) ? under : null
    if (!spot || !canMove.value || icon?.matches(ownIcon)) {
      cancel()
      return
    }
    clearLine()
    const marker = icon && markers.value.find(item => item.key === icon.dataset.marker)
    onDrop(marker || { x: Math.max(0, Math.min(100, spot.x)), y: Math.max(0, Math.min(100, spot.y)) })
  }

  function onPointerCancel(event) {
    if (event.pointerId !== press.id) return
    cancel()
    release()
  }

  /** Call for a pointerdown on the map: a press on the player's own icon may become a drag. */
  function pressIcon(event) {
    if (press || !event.isPrimary || !canMove.value || !origin() || !event.target.closest?.(ownIcon)) return
    press = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, state: 'pressed' }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onPointerCancel)
  }

  watch(canMove, can => { if (!can) cancel() })
  onBeforeUnmount(() => {
    clearLine()
    release()
  })

  return { line, pressIcon }
}
