// Run from the repository root with playwright-core and Chrome.
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const mode of ['road','court','watch'])await Promise.all([375,1280].map(async width=>{
  const p=await browser.newPage({viewport:{width,height:812},hasTouch:width===375})
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  await p.goto(pathToFileURL('docs/previews/index.html').href)
  await p.locator('a[href="'+mode+'.html"]').click()
  const click=async action=>p.locator('[data-do="'+action+'"]:visible').last().click({timeout:3000})
  await p.waitForTimeout(300)
  const label='backend/target/check/'+mode+width
  await p.screenshot({path:label+'.png',fullPage:true})
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.equal(await p.evaluate(()=>[...document.images].every(e=>e.naturalWidth>0)),true)
  for(let n=0;n<110;n++){
   const state=await p.evaluate(()=>({round,recap,outcome,mine,theirs,units,owner,raised,orders,source,press,closed,fire,threat,safe,budget}))
   if(state.outcome){console.log(mode,width,state.round,state.outcome,await p.locator('#events').innerText());break}
   if(state.recap){await click('next');continue}
   if(mode==='road'){
     if(state.press>=0){await click('press '+state.press);continue}
     let best=await p.evaluate(()=>owner.flatMap((team,a)=>team!==1?[]:neighbors(a).filter(b=>!protectedHome(b)&&owner[b]!==1&&!closed.includes(key(a,b))).map(b=>({a,b,d:units[a]-units[b]}))).sort((x,y)=>y.d-x.d)[0])
     if(!best&&!state.raised){await click('raise');continue}
     if(!best||!state.orders||(state.raised&&state.units[best.a]<2)){await click('end');continue}
     if(best.a!==state.source)await click('source '+best.a)
     if(!state.raised)await click('raise')
     else await click('order '+best.b)
   }else{
     const amounts=mode==='court'?[4,3,0]:state.threat.map((v,i)=>v-state.theirs[i])
     if(mode==='watch'){
       if(state.round>=9&&state.round<=11)await click('scout')
       const targets=await p.evaluate(()=>scouted?[surprise]:[0,1,2].filter(i=>i!==safe))
       for(const i of targets){
         if(amounts.reduce((a,b)=>a+b,0)<=4)amounts[i]+=2
         else if(state.fire>0){await click('fire '+i);break}
       }
       while(amounts.reduce((a,b)=>a+b,0)<6)amounts[state.safe]++
     }
     for(let i=0;i<3;i++)for(let j=0;j<amounts[i];j++)await click('add '+i)
     await click('resolve')
   }
  }
  assert.ok(await p.evaluate(()=>outcome))
  await p.screenshot({path:label+'end.png',fullPage:true})
  await click('restart')
  assert.ok(await p.evaluate(()=>round===1&&!outcome&&log.length===0))
  assert.deepEqual(errors,[])
  await p.close()
 }))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
