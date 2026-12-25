// No fetch handler or cache. Only deliver opt-in messages.
const messages = {
  turn: 'Your turn', minute: 'One minute left', attack: 'You were attacked',
  offer: 'A diplomatic offer arrived', cover: 'A stand-in took over', over: 'Game over', party: 'Your party has a new game'
}
self.addEventListener('push', event => event.waitUntil((async () => {
  const {type,url} = event.data.json()
  if (!Object.hasOwn(messages,type) || !/^\/\?((game)|(thrones)|(vesper)|(saturnine))=[A-Z0-9]{6}&seat=[a-z]+$/.test(url)) return
  const target = new URL(url,self.location.origin).href
  const windows = await clients.matchAll({type:'window',includeUncontrolled:true})
  if (windows.some(w => w.url===target && w.visibilityState==='visible')) return
  await self.registration.showNotification('Wargames', {
    body: messages[type], icon:'/icon-192.png', tag:type+url, data:target, vibrate:[80,60,120]
  })
})()))
self.addEventListener('notificationclick', event => event.waitUntil((async () => {
  const target = event.notification.data
  event.notification.close()
  if (new URL(target).origin !== self.location.origin) return
  const windows = await clients.matchAll({type:'window',includeUncontrolled:true})
  const existing = windows.find(w=>w.url===target)
  if (existing) await existing.focus()
  else await clients.openWindow(target)
})()))
