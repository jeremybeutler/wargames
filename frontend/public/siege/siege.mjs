import {forts,deck,skill,skillText,start,play,tick,duration} from './engine.mjs'
const $=s=>document.querySelector(s)
const canvas=$('canvas'), ctx=canvas.getContext('2d')
const field=new Image(),art=new Image()
field.src='fields.png'
art.src='units.png'
const mobile=matchMedia('(max-width:940px),(max-height:580px)')
const motion=!matchMedia('(prefers-reduced-motion:reduce)').matches
let g,fort=0,side=1,slot=0,mode='setup',fx=[],messageUntil=0,last=0
let dragging=null
const color=s=>s===side?'#42bdff':'#ff564d'
const player=()=>g.sides[side]
const sprite=id=>'<i style="--x:'+id%3*50+'%;--y:'+Math.floor(id/3)*100+'%"></i>'
function label(t,seconds=1.65){
  $('#call').textContent=t
  messageUntil=g.time+seconds
}
function makeButton(parent,text,action){
  const b=document.createElement('button')
  b.innerHTML=text
  b.onclick=action
  $(parent).append(b)
  return b
}
const maps=forts.map(([name],i)=>{
  const b=makeButton('#maps',name,()=>{fort=i;setup()})
  b.style.setProperty('--col',i*50+'%')
  return b
})
const cards=[0,1,2,3].map(i=>{
  const b=makeButton('#cards','',()=>choose(i))
  b.className='card'
  b.onpointerdown=e=>{
    if(mode!=='battle'||e.button!==0)return
    b.setPointerCapture(e.pointerId)
    dragging={id:e.pointerId,lane:-1}
  }
  b.onpointermove=e=>{
    if(dragging?.id!==e.pointerId)return
    const rect=canvas.getBoundingClientRect()
    dragging.lane=e.clientY<rect.top||e.clientY>rect.bottom||e.clientX<rect.left||e.clientX>rect.right
      ? -1 : Number(e.clientX>rect.left+rect.width/2)
  }
  b.onpointerup=e=>{
    if(dragging?.id!==e.pointerId)return
    if(dragging.lane>=0){
      const lane=dragging.lane
      choose(i)
      deploy(lane)
      // A captured pointer also generates a click on the now-replaced card.
      const suppress=ev=>ev.stopImmediatePropagation()
      b.addEventListener('click',suppress,{capture:true,once:true})
      setTimeout(()=>b.removeEventListener('click',suppress,true),0)
    }
    dragging=null
  }
  b.onpointercancel=()=>{dragging=null}
  return b
})
document.querySelectorAll('[data-side]').forEach(b=>b.onclick=()=>{side=Number(b.dataset.side);setup()})
document.querySelectorAll('[data-lane]').forEach(b=>b.onclick=()=>deploy(Number(b.dataset.lane)))
function reset(){
  g=start(fort,side)
  slot=0
  dragging=null
  fx=[]
  $('#modal').hidden=true
  $('#call').textContent=''
  $('#pause').textContent='Pause'
  update()
}
function setup(){
  mode='setup'
  document.body.className='setup'
  reset()
  maps.forEach((b,i)=>b.setAttribute('aria-pressed',fort===i))
  document.querySelectorAll('[data-side]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.side)===side))
  $('#name').textContent=forts[fort][0]
  $('#trait').textContent=forts[fort][1]
  $('#rule').textContent=forts[fort][2]
  $('#goal').textContent=side?'You are blue. From the camp below, break either gate and destroy the keep within 2:30.':'You are blue. Hold the keep above for 2:30 or destroy the enemy camp first.'
  $('#you').textContent=side?'Attack · Blue':'Defend · Blue'
  $('#pause').disabled=true
  $('#begin').textContent=side?'Begin assault':'Defend the walls'
  $('#brief').scrollTop=0
  draw()
}
function begin(){
  document.body.className=''
  mode='battle'
  reset()
  $('#pause').disabled=false
  label(side?'Take a gate, then the keep!':'Hold the keep for 2:30!')
}
function pause(){
  if(mode==='pause'){
    mode='battle'
    $('#modal').hidden=true
    $('#pause').textContent='Pause'
    return
  }
  if(mode!=='battle')return
  mode='pause'
  $('#pause').textContent='Resume'
  $('#result').textContent=forts[fort][0]
  $('#verdict').textContent='Battle paused'
  $('#detail').textContent=$('#goal').textContent+' '+$('#rule').textContent
  $('#resume').hidden=false
  $('#again').textContent='Restart'
  $('#modal').hidden=false
}
function end(){
  mode='end'
  $('#pause').disabled=true
  $('#result').textContent=forts[fort][0]
  $('#verdict').textContent=g.winner===side?'Victory':'Defeat'
  $('#detail').textContent=(g.time>=duration?'Time ran out. The walls held.':g.winner?'The keep has fallen.':'The siege camp was overrun.')+
    ' You defeated '+g.kills[side]+' troops in '+Math.floor(g.time)+' seconds.'
  $('#resume').hidden=true
  $('#again').textContent='Rematch'
  $('#modal').hidden=false
}
function choose(i){
  if(mode==='end'||mode==='pause'||(i===4&&player().power))return
  slot=i
  update()
  if(mobile.matches&&mode==='battle')label($('#hint').textContent,2)
}
function deploy(lane){
  if(mode!=='battle')return
  if(!play(g,side,slot,lane)){label('Waiting for supply',.8);return}
  if(slot===4)slot=0
  $('#call').textContent=''
  update()
}
$('#pause').onclick=$('#resume').onclick=pause
$('#begin').onclick=$('#again').onclick=$('#restart').onclick=begin
$('#back').onclick=setup
$('#power').onclick=()=>choose(4)
canvas.onclick=e=>deploy(Number(e.offsetX>=canvas.clientWidth/2))
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='battle')pause()})
document.addEventListener('keydown',e=>{
  if(e.repeat)return
  if(e.key==='Escape')pause()
  if(mode!=='battle')return
  if(e.key===' '){e.preventDefault();choose(4)}
  if(/^[1-4]$/.test(e.key))choose(Number(e.key)-1)
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();deploy(Number(e.key==='ArrowRight'))}
})
const change=(el,v)=>{if(el.textContent!==v)el.textContent=v}
function update(){
  const me=player(),t=Math.max(0,Math.ceil(duration-g.time))
  change($('time'),Math.floor(t/60)+':'+String(t%60).padStart(2,'0'))
  $('time').classList.toggle('rush',t<=40)
  change($('#score'),g.kills[side]+' defeated')
  change($('#amount'),Math.floor(me.supply)+'/10')
  $('.meter i').style.width=me.supply*10+'%'
  cards.forEach((b,i)=>{
    const id=me.hand[i],d=deck[id]
    if(b.dataset.id!==String(id)){
      b.innerHTML=sprite(id)+'<b>'+d[1]+'</b><strong>'+d[0]+'</strong>'
      b.dataset.id=id
      b.title=d[7]
      b.setAttribute('aria-label',d[0]+', '+d[1]+' supply')
    }
    b.setAttribute('aria-pressed',slot===i)
    b.classList.toggle('poor',me.supply<d[1])
  })
  const next=me.hand[4]
  if($('#next').dataset.id!==String(next)){
    $('#next').innerHTML=sprite(next)
    $('#next').dataset.id=next
    $('#next').title='Next · '+deck[next][0]
  }
  change($('#hint'),slot===4?skillText[side]:deck[me.hand[slot]][7])
  $('#power').disabled=me.power>0
  $('#power').setAttribute('aria-pressed',slot===4)
  change($('#power'),skill[side]+(me.power?' · '+Math.ceil(me.power)+'s':' · Ready'))
  if(g.time>messageUntil)$('#call').textContent=''
}
function point(o){
  const lane=o.lane
  const x=lane===-1?256:(lane?400:110)
  const converge=lane<0?0:Math.max(0,(22-o.y)/14,(o.y-78)/16)
  const shift=o.offset||0
  return [x+(256-x)*converge+shift,o.y*10.24]
}
function box(x,y,w,h,fill,r=5){
  ctx.fillStyle=fill
  ctx.beginPath()
  ctx.roundRect(x,y,w,h,r)
  ctx.fill()
}
function line(x,y,a,b,c,w){
  ctx.strokeStyle=c;ctx.lineWidth=w
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke()
}
function disc(x,y,r,c,stroke=0){
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI)
  if(stroke){ctx.strokeStyle=c;ctx.lineWidth=stroke;ctx.stroke()}
  else{ctx.fillStyle=c;ctx.fill()}
}
function health(o){
  let [x,y]=point(o)
  y-=o.side?20:46
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(1,Math.min(1.65,canvas.clientWidth/canvas.clientHeight*2))
  x=y=0
  const core=o.lane<0
  const w=core?156:116
  box(x-w/2,y-21,w,46,'#060d16e6',9)
  ctx.font='bold 17px system-ui';ctx.textAlign='center'
  ctx.fillStyle=o.hp?'#fff':'#ffcc79'
  const name=core?(o.side?'CAMP':'KEEP'):(o.side?'POST':'GATE')
  ctx.fillText(o.hp?name+'  '+Math.ceil(o.hp):'BREACH',x,y)
  box(x-w/2+7,y+7,w-14,10,'#353339')
  if(o.hp)box(x-w/2+7,y+7,(w-14)*o.hp/o.max,10,color(o.side))
  ctx.restore()
}
function unit(u){
  let [x,y]=point(u)
  const r=u.id===3?30:23
  const lunge=motion?Math.max(0,1-(g.time-(u.attack??-1))*4):0
  y+=(u.side?-1:1)*lunge*11
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(1,Math.min(1.65,canvas.clientWidth/canvas.clientHeight*2))
  disc(0,3,r+4,'#0009')
  disc(0,0,r+3,color(u.side))
  disc(0,0,r,'#112333')
  ctx.save()
  ctx.clip()
  if(art.naturalWidth)ctx.drawImage(art,u.id%3*512,Math.floor(u.id/3)*512,512,512,-r,-r,r*2,r*2)
  if(g.time-u.last<.13)disc(0,0,r,'#fff8')
  ctx.restore()
  box(-r,-r-12,r*2,8,'#09121e')
  box(-r+1,-r-11,(r*2-2)*u.hp/u.max,6,color(u.side))
  if(u.stun)disc(0,0,r+6,'#a6faff',3)
  ctx.restore()
}
function draw(){
  if(!field.naturalWidth)return
  ctx.setTransform(1.5,0,0,1.5,0,0)
  ctx.drawImage(field,fort*512,0,512,1024,0,0,512,1024)
  for(let l=0;l<2;l++){
    const x=l?400:110
    if(g.fire[l]){
      box(x-46,210,92,280,'#ff3b0088',24)
      for(let i=0;i<48;i++){
        const age=(i*.27+g.time*1.6)%1
        disc(x-40+(i*37)%80,240+(i*29)%250-age*36,11*(1-age),'#ffe065cc')
      }
    }
    if(!fort)box(x-31,465,62,98,'#80deff55',12)
    if(mode==='battle'&&(slot===4||dragging?.lane===l))box(x-50,200,100,610,'#ffcd4044',40)
    if(mode==='battle'){
      const y=side?858:298
      disc(x,y,19,'#071524ac')
      line(x-9,y,x+9,y,'#fce6ac',4)
      line(x,y-9,x,y+9,'#fce6ac',4)
    }
  }
  if(!fort&&motion)for(let i=0;i<56;i++)disc((i*173+g.time*11)%512,(i*143+g.time*36)%1024,1+i%3,'#fffd')
  for(const team of g.sides)for(const wall of [team.core,...team.posts])health(wall)
  for(const u of g.units)unit(u)
  for(const f of fx){
    const [x,y]=point(f.from),[a,b]=point(f.to),p=(g.time-f.born)/f.life
    ctx.globalAlpha=1-p
    const c=f.type==='heal'?'#7aff9d':f.type==='frost'?'#8de7ff':f.type==='spawn'?color(f.from.side):'#ffcc68'
    if(f.type==='arrow'||f.type==='heal'){
      const k=Math.min(1,p*1.45),m=x+(a-x)*k+20*Math.sin(k*Math.PI),n=y+(b-y)*k
      line(m,n,m-8,n+(y>b?20:-20),c,4)
      disc(m,n,5,c)
    }else if(f.type==='blast'||f.type==='frost'){
      box(x-44,205,88,610,c,40)
    }else{
      const size=f.type==='ruin'?100:35
      disc(x,y,6+size*p,c,5)
      if(motion)for(let i=0;i<9;i++)disc(x+Math.cos(i*2.4)*p*size,y+Math.sin(i*2.4)*p*size,4,c)
    }
    ctx.globalAlpha=1
  }
}
function frame(now){
  const dt=Math.min(.12,(now-last)/1000)
  last=now
  if(mode==='battle'){
    const before=g.time
    for(let time=dt;time>0;time-=1/30)tick(g,Math.min(time,1/30))
    if(before<duration-40&&g.time>=duration-40)label('Final push · Faster supply')
    for(const f of g.events){
      if(f.type==='ruin'&&f.from.lane>=0)label((f.from.lane?'East':'West')+(f.from.side?' post lost':fort===1?' wildfire!':' gate breached'))
      fx.push({...f,born:g.time,life:f.type==='ruin'?.8:.34})
    }
    g.events.length=0
    fx=fx.filter(f=>g.time-f.born<f.life)
    if(g.winner!==null)end()
    update()
    draw()
  }
  requestAnimationFrame(frame)
}
field.onload=draw
setup()
draw()
requestAnimationFrame(frame)
