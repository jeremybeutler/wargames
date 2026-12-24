// Run against a disposable local API proxied by Vite on port 15173. Requires playwright-core and Chrome.
const {chromium}=require('playwright-core')
const baseURL='http://127.0.0.1:15173'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{await Promise.all(['games','thrones'].flatMap(kind=>[375,1280].map(async width=>{
 const c=await browser.newContext({baseURL,viewport:{width,height:812},hasTouch:width===375})
 const p=await c.newPage(), t=kind==='thrones', id=t?'stark':'frodo', root='/api/'+kind
 const post=async(url,data,seat='host')=>{let r=await c.request.post(root+url,{data,headers:{'X-Game-Seat':seat}});if(!r.ok())throw Error(await r.text());return r.json()}
 const {code}=await post('',{playerName:'Table'})
 if(t){
 await p.goto('/?thrones='+code)
 await p.locator('.lobby').waitFor()
 await p.setViewportSize({width:360,height:440})
 console.log('picker',await p.locator('.lobby').evaluate(e=>{e.scrollTop=e.scrollHeight;return [e.scrollTop,e.getBoundingClientRect().bottom]}))
 await p.goto('/?thrones='+code+'&seat=host')
 await p.locator('.lobby').waitFor()
 console.log('host',await p.locator('.lobby').evaluate(e=>{e.scrollTop=e.scrollHeight;return [e.scrollTop,e.getBoundingClientRect().bottom]}))
 }
 await post('/'+code+'/join',{playerName:'Tester',characterId:id,houseId:id})
 await post('/'+code+'/bots',{difficulty:'easy'})
 await post('/'+code+'/clock',{minutes:1})
 await post('/'+code+'/start',{})
 await post('/'+code+'/clock',{paused:true})
 await post('/'+code+'/clock',{paused:false})
 await p.setViewportSize({width,height:812})
 const url='/?'+(t?'thrones':'game')+'='+code+'&seat='+id
 let polls=0
 p.on('pageerror',e=>{throw e})
 p.on('response',r=>{if(r.url().endsWith('/'+code)&&r.ok())polls++})
 await p.addInitScript(()=>{localStorage.setItem('wotr-tutorial-seen','1');localStorage.setItem('thrones-guide-seen','1')})
 await p.goto(url);await p.waitForTimeout(2300)
 const label=process.argv[2]+kind+width
 console.log(label,(await p.locator('body').innerText()).slice(0,110))
 await p.screenshot({path:label+'.png'})
 for (const [w,h] of [[375,812],[360,640],[360,440]]) {
 await p.setViewportSize({width:w,height:h})
 await p.waitForTimeout(300)
 const details = await p.evaluate(()=>Object.fromEntries(['main','.turn-card','.mobile-dock','.map-stage','.game-topbar','.topbar'].map(s=>{
 const e=document.querySelector(s)
 return [s,e&&[Math.round(e.getBoundingClientRect().bottom),e.clientHeight,e.scrollHeight,e.scrollWidth]]
 })))
 if (details.main[0]>h || details.main[3]>w) throw Error('Clipping '+JSON.stringify(details))
 console.log(kind,w,h,details.main)
 if(h===440)await p.screenshot({path:label+'short.png'})
 if(t){
 await p.locator('.houses-button').click()
 await p.locator('.drawer').evaluate(el=>el.scrollTop=el.scrollHeight)
 console.log('drawer',await p.locator('.drawer').evaluate(el=>[el.clientWidth,el.scrollWidth,el.scrollTop,el.getBoundingClientRect().bottom]))
 await p.locator('.drawer header button').click()
 }
 }
 await p.locator('.talk-toggle').click()
 await p.locator('.talk-panel input').first().focus({timeout:2500}).catch(()=>{})
 console.log(kind,'chat',await p.locator('.talk-panel').boundingBox())
 await p.locator('.talk-toggle').click()
 if(t){
 await p.getByText("How to play",{exact:true}).first().click()
 await p.getByText("Next",{exact:true}).click()
 await p.getByText("Next",{exact:true}).click()
 console.log('guide',await p.locator('.guide').boundingBox())
 await p.getByText('Read the full rules',{exact:true}).click({timeout:2200}).catch(()=>{})
 await p.locator('.sheet').first().waitFor({timeout:3000})
 }
 }))) }finally{await browser.close()}
})()
