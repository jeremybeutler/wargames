// Chrome integration check. Run with playwright-core against the local build.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const baseURL='http://127.0.0.1:'+(process.argv[2]||18491)
async function run(browser,width){
  const page=await browser.newPage({baseURL,viewport:{width,height:width===360?640:812},hasTouch:width<900})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(8000)
  await page.addInitScript(()=>{
    if(!location.pathname.includes('siege'))return
    let next,time=0,seed=416
    Math.random=()=>((seed=seed*16807%2147483647)/2147483647)
    // Drive the same frame handler in fixed intervals. Leave game state private.
    window.requestAnimationFrame=f=>{next=f;return 1}
    window.advance=frames=>{for(let i=0;i<frames;i++)next(time+=120)}
  })
  await page.goto('/')
  await page.locator('.siege-preview').click()
  await page.locator('#maps button').first().waitFor()
  const advance=n=>page.evaluate(n=>window.advance(n),n)
  const press=async sel=>page.locator(sel).dispatchEvent('click')
  for(const i of [0,1,2]){
    const side=(i+(width===1280?1:0))%2
    await press('#maps button:nth-child('+(i+1)+')')
    await press('[data-side="'+side+'"]')
    await press('#begin')
    await advance(2)
    const card=page.locator('.card').first()
    const bounds=await card.boundingBox(), target=await page.locator('canvas').boundingBox()
    assert.ok(target.height>340)
    await page.mouse.move(bounds.x+10,bounds.y+10)
    await page.mouse.down()
    await page.mouse.move(target.x+target.width*.25,target.y+target.height*.5,{steps:4})
    await page.mouse.up()
    assert.equal(await page.locator('#amount').textContent(),'4/10')
    await advance(28)
    await press('#pause')
    const then=await page.locator('time').textContent()
    await advance(10)
    assert.equal(await page.locator('time').textContent(),then)
    await press('#resume')
    await page.screenshot({path:'siege-'+width+'-'+i+'.png'})
    // Use the hand, lane buttons and ability. Continue until one side wins.
    await page.evaluate(()=>{
      for(let n=0;n<270&&document.querySelector('#modal').hidden;n++){
        const button=document.querySelector('.card:not(.poor)')
        const lane=document.querySelectorAll('#lanes button')[n%5===0?1:0]
        if(button){button.click();lane.click()}
        if(!document.querySelector('#power').disabled){document.querySelector('#power').click();lane.click()}
        window.advance(5)
      }
    })
    assert.equal(await page.locator('#modal').isVisible(),true)
    const verdict=await page.locator('#verdict').textContent()
    assert.match(verdict,/Victory|Defeat/)
    console.log(width,i,side?'attack':'defend',verdict)
    await press('#again')
    assert.equal(await page.locator('time').textContent(),'2:30')
    await press('#pause')
    await press('#back')
    assert.equal(await page.locator('#begin').isVisible(),true)
  }
  assert.deepEqual(errors,[])
  await page.close()
}
;(async()=>{
  const browser=await chromium.launch({channel:'chrome'})
  try{await Promise.all([375,1280,360].map(w=>run(browser,w)))}
  finally{await browser.close()}
})()
