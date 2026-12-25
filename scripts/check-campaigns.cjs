// Run with playwright-core and Chrome against an isolated local test database on port 18487.
const {chromium}=require('playwright-core')
const baseURL='http://127.0.0.1:18487'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{await Promise.all(['games','thrones'].flatMap(kind=>[375,1280].map(async width=>{
 const c=await browser.newContext({baseURL,viewport:{width,height:812},hasTouch:width===375})
 const p=await c.newPage(), t=kind==='thrones', id=t?'stark':'frodo', root='/api/'+kind
 const post=async(url,data,seat='host')=>{let r=await c.request.post(root+url,{data,headers:{'X-Game-Seat':seat}});if(!r.ok())throw Error(await r.text());return r.json()}
 p.setDefaultTimeout(10000)
 await p.goto('/')
 await p.locator('.campaign-choice-'+(t?'thrones':'wotr')).click()
 await p.getByRole('button',{name:/Host a/}).first().click()
 await p.locator('#host-name').fill('Table')
 if(await p.locator('.edition button').first().getAttribute('aria-pressed')!=='true')throw Error('Classic must be the default')
 const classic=t && width===375
 if(!classic)await p.locator('.edition button').last().click()
 if(!t && width===375)await p.locator('#map-scale').fill('300')
 const created=p.waitForResponse(r=>r.url().endsWith(root)&&r.request().method()==='POST')
 await p.locator(t?'.host-card button[type=submit]':'.create-game-button').click()
 const lobby=await (await created).json()
 if(lobby.rulesVersion!==(classic?4:t?3:2))throw Error('Wrong rules')
 const code=lobby.code
 for(const seat of t?['stark','lannister']:lobby.seats.map(s=>s.id)){
 await post('/'+code+'/join',{playerName:'Test '+seat,characterId:seat,houseId:seat})
 }
 let state=await post('/'+code+'/start',{})
 for(let i=0;i<75&&(t?state.activeHouse:state.activeCharacter)!==id;i++){
 let s=t?state.activeHouse:state.activeCharacter
 if(t&&s.startsWith('dead')){
 await p.waitForTimeout(500);state=await (await c.request.get(root+'/'+code,{headers:{'X-Game-Seat':id}})).json()
 }else state=await post('/'+code+'/end-turn',{characterId:s},s)
 }
 if ((t?state.activeHouse:state.activeCharacter)!==id)throw Error('Turn not ready')
 const url='/?'+(t?'thrones':'game')+'='+code+'&seat='+id
 let errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>{localStorage.setItem('wotr-tutorial-seen','1');localStorage.setItem('thrones-guide-seen','1')})
 await p.goto(url);await p.waitForTimeout(1800)
 const label=(process.argv[2]||'check')+kind+width
 const shot=async stage=>p.screenshot({path:label+stage+'.png'})
 const guide=p.locator(t?'.guide':'.tut')
 await guide.waitFor()
 await shot('guide')
 if(t){
  if((await guide.innerText()).includes('Great Council')===classic)throw Error('Wrong Council rule')
  await guide.getByText('Next',{exact:true}).click()
  if(!(await guide.innerText()).includes('March one stop'))throw Error('Missing named march')
  for(let i=0;i<2;i++)await guide.getByText('Next',{exact:true}).click()
  await guide.getByText('Start playing',{exact:true}).click()
 }else{
  await guide.getByRole('button',{name:/Page 3/}).click()
  if(!(await guide.innerText()).includes('forced march'))throw Error('Missing pace choice')
  await guide.getByRole('button',{name:/Page 4/}).click()
  if(!(await guide.innerText()).includes('Weathertop'))throw Error('Missing beacons')
  await guide.getByRole('button',{name:'Close the tutorial'}).click()
 }
 await p.reload()
 await p.locator(t?'.orders:visible':'.signals:visible').first().waitFor()
 if(await guide.isVisible())throw Error('Tutorial reopened')
 await shot('')
 p.setDefaultTimeout(9000)
 const click=async re=>p.getByRole('button',{name:re}).first().click()
 try{
 if(t){
 if(width===375)await p.locator('.orders button').filter({hasText:'White Harbor'}).click()
 else await p.getByRole('button',{name:/White Harbor, held/}).click()
 await shot('pick')
 await click(/March to White Harbor/i)
 await p.locator('.stops').waitFor({state:'hidden'})
 }else{
 if(state.beacons.length!==3)throw Error('Missing beacon')
 await click(/Forced march/i)
 await click(/Break cover/i)
 await p.locator('.signals:visible').getByText(/In sight/).waitFor()
 await click(width===1280 ? /^Black Gate$/ : /^Weathertop$/)
 // Prefer the wilds so a random road event cannot interrupt the test.
 await p.locator('.gold-button:visible').filter({hasText:/March partway|Confirm/}).first().waitFor()
 const wilds=p.locator('.way-picker:visible .way-wilds')
 if(await wilds.count())await wilds.first().click()
 await shot('pick')
 if(width===1280)await click(/March partway/)
 else{
  await click(/Confirm/i)
  await click(/Rally \+2 units/)
 }
 await p.locator('.signals:visible').waitFor({state:'hidden'})
 }
 await p.waitForTimeout(600)
 const current=await (await c.request.get(root+'/'+code,{headers:{'X-Game-Seat':id}})).json()
 if(t?current.board.here!=='White Harbor':width===1280?!current.stop:!current.beacons.find(b=>b.name==='Weathertop').owner)throw Error('wrong destination')
 if(errors.length)throw Error(errors.join())
 if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Horizontal overflow')
 console.log(label,'passed')
 }catch(e){console.log(label,e.message.slice(0,400),errors.slice(0,2),(await p.locator('body').innerText()).slice(-450));process.exitCode=1}
 await shot('after')
 await c.close()
 }))) }finally{await browser.close()}
})()
