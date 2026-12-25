// Run against an isolated local test API. No push service or physical audio output required.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const baseURL='http://127.0.0.1:'+(process.argv[2] || '18489')
async function check(browser,kind,width){
  const c=await browser.newContext({baseURL,viewport:{width,height:812},hasTouch:width===375})
  const p=await c.newPage(), errors=[], writes=[]
  p.setDefaultTimeout(8000)
  p.on('pageerror',e=>errors.push(e.message))
  const t=kind==='thrones', id=t?'stark':'frodo', root='/api/'+kind
  const post=async(path,data)=>{
    const r=await c.request.post(root+path,{data,headers:{'X-Game-Seat':'host'}})
    assert.ok(r.ok(),path);return r.json()
  }
  const {code}=await post('',{playerName:'Table'})
  await post('/'+code+'/join',{playerName:'Test',houseId:id,characterId:id})
  await post('/'+code+'/bots',{difficulty:'easy'})
  await post('/'+code+'/start',{})
  await p.route('**/push',r=>{
    if(r.request().method()==='POST')writes.push(r.request().postDataJSON())
    return r.fulfill({json:{key:'fake',types:[]}})
  })
  await p.addInitScript(()=>{
    for(const k of ['wotr-tutorial','thrones-guide','wotr-fires','thrones-kingsroad'])localStorage.setItem(k+'-seen','1')
    window.alerts=[]
    let permission='default'
    Object.defineProperty(Notification,'permission',{get:()=>permission})
    Notification.requestPermission=async()=>permission='granted'
    const sub={endpoint:'https://example.invalid/notify',toJSON:()=>({keys:{auth:'test',p256dh:'test'}})}
    Object.defineProperty(navigator.serviceWorker,'ready',{value:Promise.resolve({
      pushManager:{getSubscription:async()=>null,subscribe:async()=>sub},
      showNotification:async(title,data)=>window.alerts.push(data.body)
    })})
    window.sources=0
    const start=AudioScheduledSourceNode.prototype.start
    AudioScheduledSourceNode.prototype.start=function(...args){window.sources++;return start.apply(this,args)}
  })
  const url='/?'+(t?'thrones':'game')+'='+code+'&seat='+id
  await p.goto(url)
  const guide=p.locator('.alerts-guide')
  await guide.getByRole('button',{name:'Turn on alerts'}).click()
  await guide.getByText('Send a test alert').click()
  await p.waitForFunction(()=>window.alerts.length===1)
  await guide.getByText('Done').click()
  assert.equal(writes[0].types.length,6)
  await p.locator('.audio-button').click()
  const panel=p.locator('.audio-panel')
  const music=panel.getByRole('switch',{name:/Music/})
  const effects=panel.getByRole('switch',{name:/Sound effects/})
  await effects.click()
  await panel.getByText('Test sound').click()
  await p.waitForFunction(()=>window.sources>0)
  await music.click()
  assert.equal(await music.getAttribute('aria-checked'),'true')
  await effects.click()
  assert.equal(await music.getAttribute('aria-checked'),'true')
  await panel.getByText('Done').click()
  await p.reload()
  await p.locator('.audio-button').click()
  assert.equal(await music.getAttribute('aria-checked'),'true')
  assert.equal(await effects.getAttribute('aria-checked'),'false')
  await music.click()
  await panel.getByText('Done').click()
  await p.locator('.seat-tools').click()
  const input=p.locator('.push-settings input')
  for(const box of await input.all())await box.uncheck()
  await p.locator('.push-settings button').first().click()
  await p.getByText('Notifications off.',{exact:true}).waitFor()
  assert.deepEqual(writes.at(-1).types,[])
  assert.ok((await c.cookies()).some(v=>v.name==='wg_last'&&v.value===kind+'.'+code+'.'+id))
  await p.emulateMedia({media:'screen'})
  await p.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}))
  await p.goto('/')
  await p.waitForURL('**'+url)
  assert.deepEqual(errors,[])
  console.log(kind,width,'alerts, effects, preferences and installed launch passed')
  await c.close()
}
;(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{await Promise.all(['games','thrones'].flatMap(k=>[375,1280].map(w=>check(browser,k,w))))}
  finally{await browser.close()}
})()
