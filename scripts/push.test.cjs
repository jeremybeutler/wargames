// Run with node --test scripts/push.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

test('worker suppresses visible alerts, replaces turns and opens the seat', async () => {
  const handlers={}, shown=[], opened=[]
  const url='/?game=ABC123&seat=frodo'
  const origin='https://example.com'
  const windows=[{url:origin+url,visibilityState:'visible'}]
  vm.runInNewContext(fs.readFileSync('frontend/public/sw.js','utf8'), {
    URL, self:{location:{origin},addEventListener:(name,fn)=>handlers[name]=fn,
      registration:{showNotification:(name,payload)=>shown.push(payload)}},
    clients:{matchAll:async()=>windows,openWindow:target=>opened.push(target)}
  })
  assert.equal(handlers.fetch,undefined)
  const push=(type,path=url)=>handlers.push({data:{json:()=>({type,url:path})},waitUntil:p=>p})
  await push('turn')
  assert.equal(shown.length,0)
  windows.pop()
  await push('turn','https://example.org/')
  assert.equal(shown.length,0)
  for(const type of ['turn','turn','attack','minute','offer','over','cover']) await push(type)
  assert.equal(shown.length,7)
  assert.equal(shown[0].tag,shown[1].tag)
  await handlers.notificationclick({notification:{...shown[0],close(){}},waitUntil:p=>p})
  assert.deepEqual(opened,[origin+url])
})
