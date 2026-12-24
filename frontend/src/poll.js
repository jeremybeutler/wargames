import { ref, onBeforeUnmount } from 'vue'

export function usePolling(refresh) {
  const reconnecting = ref(false)
  const rejoin = ref(false)
  let timer, generation = 0, delay = 0, running = false
  function stopPolling() {
    clearTimeout(timer)
    generation++
    running = reconnecting.value = rejoin.value = false
    delay = 0
  }
  async function tick() {
    const id = ++generation
    clearTimeout(timer)
    try {
      await refresh(() => id === generation)
      if (generation !== id) return
      reconnecting.value = false
      delay = 0
    } catch (e) {
      if (generation !== id) return
      if ([403,404].includes(e.status)) {
        stopPolling()
        rejoin.value = true
        return
      }
      reconnecting.value = true
      delay = Math.min(15000, delay ? 2 * delay : 2000)
    }
    timer = setTimeout(tick, delay || 2000)
  }
  function startPolling(now = false) {
    stopPolling()
    running = true
    if (now) return tick()
    timer = setTimeout(tick, 2000)
  }
  const wake = () => { if (running && !document.hidden) tick() }
  window.addEventListener('online', wake)
  document.addEventListener('visibilitychange', wake)
  onBeforeUnmount(() => {
    stopPolling()
    window.removeEventListener('online', wake)
    document.removeEventListener('visibilitychange', wake)
  })
  return { rejoin, reconnecting, stopPolling, startPolling }
}

export function tripInfo(game, from, end) {
  const ratio = game.castles ? 1 : .5
  const distance = item => Math.hypot(end.x-item.x, (end.y-item.y)*ratio)
  const name = [...(game.castles || game.objectives || []), ...(game.places || []), ...(game.beacons || [])]
    .find(item => distance(item) < .1)?.name || 'destination'
  return { name, miles: Math.ceil(distance(from)*game.mapWidthMiles/100) }
}

export function shortfall(game, way) {
  const [x,y] = way.wholePath.at(-1)
  const {name,miles} = tripInfo(game, way, {x,y})
  const turns = Math.max(1, Math.ceil(miles / Math.max(1, way.miles)))
  return ' · Stops '+miles+' miles short of '+name+'. About '+turns+' more turn'+(turns===1?'':'s')
}
