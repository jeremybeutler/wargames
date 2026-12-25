// Three isolated, local trials. No requests to the campaign API or saved seats.
const mode = document.body.dataset.trial
const art = '../../frontend/public/'
const names = ['Winterfell','The Eyrie','Riverrun','Pyke','Casterly Rock','Highgarden',"Storm’s End",'Sunspear',"King’s Landing"]
const locations = [[38.8,22.5],[56.58,38.3],[28.28,44.39],[11.94,39.88],[16,54.08],[34.3,72.1],[53.2,75.16],[57.36,86.1],[52.8,56.6]]
const links = [[0,1],[0,2],[1,2],[1,8],[2,3],[2,4],[2,8],[3,4],[4,5],[5,8],[5,6],[5,7],[6,7],[6,8]]
const towers = ['Shadow Tower','Castle Black','Eastwatch']
const wall = [[27,12.9],[39.1,11.7],[50,10.4]]
const config = {
  road:['The Iron Road','01','Stark','Lannister','ned-stark','tywin-lannister',12,
    'Lead after 12 rounds. Winterfell and Casterly Rock are safe homes. Select a blue keep and raise three troops. Then spend two orders on linked keeps.',
    'Neither home can be attacked. The trailing house gets two extra soldiers at home each round. Leave one soldier behind. Attack with up to three dice, defend with two. Compare the highest pair, then the next. Each lower die loses a soldier. Defence wins ties. If you lose more than they do, that route closes until next round. Otherwise press for free or stop. A capture moves up to three soldiers in. A transfer sends up to three. At the limit, equal holdings favour the defender, Lannister.'],
  court:['A Court of Ravens','02','Tyrell','Lannister','olenna-tyrell','cersei-lannister',10,
    'Win more crowns in ten councils. Bid gold on the three keeps in play. Highest bid takes the crowns and the keep. Ties keep the peace.',
    'Each council brings seven gold. Bank up to two unspent coins. The three prizes are worth 3, 2 and 1 crown. Ties pay nothing and leave ownership unchanged. Your private mandate pays four extra crowns at the end if you still hold both named keeps. Your rival has its own hidden pair. On equal scores the most keeps wins, then the incumbent Lannister.'],
  watch:['The Last Watch','03','Stark','Baratheon','jon-snow','stannis-baratheon',12,
    'Survive twelve nights with more glory than Baratheon. Three breaches doom both houses. Send six guards across the Wall after seeing your rival’s orders.',
    'Each night one front suffers a surprise +2 attack. The raven rules out one tower. Meet the final strength with both houses combined to hold. Most guards at a held tower earn two glory, a tie earns one each. Wildfire adds two defence but no glory, four times per game. A raven can reveal the ambush three times. Spend each wisely. At equal glory Stark wins as keeper of the Wall.']
}
const [title,num,you,bot,hero,rival,limit,intro,rules] = config[mode]
const $ = id => document.getElementById(id)
const sum = a => a.reduce((n,i)=>n+i,0)
const random = n => Math.floor(Math.random()*n)
const shuffle = a => {
  a = [...a]
  for(let i=a.length-1;i>0;i--){ const j=random(i+1); [a[i],a[j]]=[a[j],a[i]] }
  return a
}
const btn = (text,action,off=false,style='') => '<button class="'+style+'" data-do="'+action+'" '+(off?'disabled':'')+'>'+text+'</button>'
let scouts, scouted, round, owner, units, source, orders, raised, closed, press, points, mine, theirs, budget, reserve, fire, threat, surprise, safe, cracks, focus, prizes, mandate, secret, info, recap, outcome, log
const held = team => owner.filter(x=>x===team).length
const neighbors = id => links.filter(edge=>edge.includes(id)).map(edge=>edge.find(x=>x!==id))
const key = (a,b) => [a,b].sort().join('-')
function start(){
  round=1
  owner=[1,0,0,0,2,0,0,0,0]
  units=[6,3,3,2,6,3,2,1,3]
  points=[0,0]
  reserve=[0,0]
  scouts=3
  fire=4
  cracks=0
  log=[]
  outcome=''
  mandate=shuffle([0,1,2,3,4,5,6,7,8]).slice(0,2)
  secret=shuffle([0,1,2,3,4,5,6,7,8].filter(i=>!mandate.includes(i))).slice(0,2)
  if(mode==='court')owner.fill(0)
  prepare()
}
function prepare(){
  info=''
  recap=false
  press=-1
  focus=-1
  scouted=false
  raised=false
  orders=2
  if(mode==='road'&&held(1)!==held(2))units[held(1)<held(2)?0:4]+=2
  source=owner.indexOf(1)
  closed=[]
  mine=[0,0,0]
  theirs=[0,0,0]
  if(mode==='court'){
    const pool=shuffle([0,1,2,3,4,5,6,7,8])
    if(round<=2)pool.unshift(...pool.splice(pool.indexOf(mandate[round-1]),1))
    prizes=pool.slice(0,3)
    budget=7+reserve[0]
    // Commit before the player sees the offers. No reading player bids.
    const purse=7+reserve[1]
    const priority=prizes.findIndex(i=>secret.includes(i) && owner[i]!==2)
    const target=priority>=0?priority:random(3)===0?1:0
    theirs[target]=3+random(3)
    const next=(target+1+random(2))%3
    theirs[next]=Math.min(purse-theirs[target],2+random(3))
    reserve[1]=Math.min(2,purse-sum(theirs))
    focus=target
  }
  if(mode==='watch'){
    budget=6
    threat=shuffle(round<=3?[1,2,3]:round<=8?[2,2,3]:[2,3,3])
    safe=random(3)
    surprise=(safe+1+random(2))%3
    const ranking=shuffle([0,1,2]).sort((a,b)=>threat[b]-threat[a])
    theirs[ranking[0]]=threat[ranking[0]]
    theirs[ranking[1]]=4-theirs[ranking[0]]
  }
  render()
}
function report(line){ log.unshift(line); info=line }
function finish(won,reason){
  outcome=won?'Victory':'Defeat'
  info=reason
}
function next(){
  if(++round>limit)return
  prepare()
}
function clash(a,b){
  const roll=n=>Array.from({length:n},()=>1+random(6)).sort((a,b)=>b-a)
  const left=roll(Math.min(3,units[a]-1)), right=roll(Math.min(2,units[b]))
  let lost=0, hits=0
  for(let i=0;i<Math.min(left.length,right.length);i++){
    if(left[i]>right[i]){units[b]--; hits++}
    else {units[a]--;lost++}
  }
  const side=owner[a]
  const captured=!units[b]
  if(captured){
    owner[b]=side
    units[b]=Math.min(units[a]-1,3)
    units[a]-=units[b]
  }
  report((side===1?'You':bot)+' at '+names[b]+' · '+left.join(' ')+' vs '+right.join(' ')+
    (captured?' · Captured!':' · Lost '+lost+', dealt '+hits))
  if(lost>hits)closed.push(key(a,b))
  return !captured && lost<=hits && units[a]>1
}
const protectedHome = i => i===0 || i===4
function enemyTurn(){
  press=-1
  closed=[]
  const targets=()=>owner.flatMap((team,a)=>team===2?neighbors(a).filter(b=>!protectedHome(b) && owner[b]!==2 && !closed.includes(key(a,b)))
    .map(b=>({a,b,priority:units[a]-units[b]+(owner[b]===1?1:0)})):[])
    .sort((x,y)=>y.priority-x.priority)
  const best=targets()[0]
  if(best)units[best.a]+=2
  const count=log.length
  for(let order=0;order<2;order++){
    const pair=targets().find(x=>units[x.a]>1)
    if(!pair)break
    while(clash(pair.a,pair.b) && units[pair.a]>2){}
  }
  if(round===limit) finish(held(1)>held(2),'Final count · '+held(1)+' to '+held(2)+' keeps.')
  else {
    info=log.slice(0,log.length-count).reverse().join(' / ')||bot+' regrouped.'
    recap=true
  }
}
function roadAction(action,i){
  if(action==='end' && raised)return enemyTurn()
  if(action==='stop'){press=-1;return}
  if(action==='raise' && !raised){
    units[source]+=3
    raised=true
    report('Three soldiers joined '+names[source]+'.')
    return
  }
  if(action==='source' && owner[i]===1){source=i;press=-1;return}
  if(!raised||units[source]<2||!neighbors(source).includes(i)||closed.includes(key(source,i)))return
  if(owner[i]!==1 && protectedHome(i))return
  if(action==='order' && orders>0)orders--
  else if(action!=='press'||press!==i)return
  press=-1
  if(owner[i]===1){
    const n=Math.min(3,units[source]-1)
    units[source]-=n
    units[i]+=n
    report('Sent '+n+' troops to '+names[i]+'.')
  }else{
    if(clash(source,i))press=i
  }
}
function council(){
  reserve[0]=Math.min(2,budget-sum(mine))
  const rows=prizes.map((id,i)=>{
    const side=mine[i]>theirs[i]?1:mine[i]<theirs[i]?2:0
    if(side){owner[id]=side;points[side-1]+=3-i}
    return names[id]+' '+mine[i]+'–'+theirs[i]+' · '+(['Tie',you,bot][side])
  })
  report(rows.join(' / '))
  recap=true
  if(round===limit){
    const bonus=mandate.every(i=>owner[i]===1)?4:0
    const rivalBonus=secret.every(i=>owner[i]===2)?4:0
    points[0]+=bonus
    points[1]+=rivalBonus
    finish(points[0]===points[1]?held(1)>held(2):points[0]>points[1],
      info+' · Mandates +'+bonus+' / +'+rivalBonus+'. '+bot+' needed '+secret.map(i=>names[i]).join(' and ')+'.')
  }
}
function night(){
  if(focus>=0)fire--
  const rows=towers.map((tower,i)=>{
    const attack=threat[i]+(surprise===i?2:0)
    const defence=mine[i]+theirs[i]+(focus===i?2:0)
    const result=defence<attack?-1:mine[i]===theirs[i]?0:mine[i]>theirs[i]?1:2
    if(result===-1)cracks++
    else if(!result){points[0]++;points[1]++}
    else points[result-1]+=2
    return tower+' '+defence+'/'+attack+' · '+(result<0?'Breach':result===0?'Shared':result===1?you:bot)
  })
  report(rows.join(' / '))
  recap=true
  if(cracks>=3)finish(false,'Three breaches. The Dead take the realm. '+info)
  else if(round===limit)finish(points[0]>=points[1],'The Wall stands. '+info)
}
function act(action,i){
  if(action==='restart')return start()
  if(outcome)return
  if(recap){if(action==='next')next();return}
  if(mode==='road')roadAction(action,i)
  else if(action==='add' && sum(mine)<budget)mine[i]++
  else if(action==='sub' && mine[i]>0)mine[i]--
  else if(action==='scout' && scouts && !scouted){scouts--;scouted=true}
  else if(action==='fire' && fire>0)focus=focus===i?-1:i
  else if(action==='resolve'){
    if(mode==='court')council()
    else night()
  }
  render()
}
function map(){
  const winter=mode==='watch', road=mode==='road'
  const places=winter?wall:locations
  const xy=i=>winter?[(places[i][0]-19)*2.5,places[i][1]*3.375]:[places[i][0]*1.14,(places[i][1]-10)*1.14]
  const paths=road?links.map(([a,b])=>{
    const [x,y]=xy(a), [xx,yy]=xy(b)
    return '<line x1="'+x+'" y1="'+y+'" x2="'+xx+'" y2="'+yy+'" class="'+([a,b].includes(source)?'active':'')+'"/>'
  }).join(''):''
  $('map').innerHTML='<svg viewBox="0 0 100 100">'+paths+'</svg>'+places.map((_,i)=>{
    const [x,y]=xy(i)
    const active=road?source===i:winter?focus===i:prizes.includes(i)
    const amount=road?units[i]:winter?threat[i]:active?'♛'+(3-prizes.indexOf(i)):'◆'
    const place=winter?towers[i]:names[i]
    const text=place+' · '+amount
    const action=road?(owner[i]===1?'source':'order'):('add')
    const target=winter||road?i:prizes.indexOf(i)
    const enabled=road?owner[i]===1||!protectedHome(i)&&raised&&orders>0&&units[source]>1&&neighbors(source).includes(i)&&!closed.includes(key(source,i))&&press<0:target>=0
    return '<button class="pin p'+(winter?2:owner[i])+(active?' current':'')+'" style="left:'+x+'%;top:'+y+'%" aria-label="'+text+'" data-do="'+action+' '+target+'" '+(!enabled||recap||outcome?'disabled':'')+'><b>'+amount+'</b><span>'+place+'</span></button>'
  }).join('')
}
function roadPanel(){
  const destinations=neighbors(source).map(i=>{
    const friendly=owner[i]===1, blocked=(!friendly && protectedHome(i)) || closed.includes(key(source,i))
    return btn((blocked?'Closed':friendly?'Move to':'Attack')+' <b>'+names[i]+'</b> · '+units[i], 'order '+i, blocked||units[source]<2||!orders)
  }).join('')
  return '<h2>'+names[source]+' · '+units[source]+'</h2>'+
    (!raised?'<p>Tap any blue keep to choose where to reinforce.</p>'+btn('Raise 3 here','raise',false,'gold'):
    press>=0?'<p>'+names[press]+' has '+units[press]+' left. Risk another clash without spending an order?</p>'+btn('Press the attack','press '+press,false,'gold')+btn('Stop here','stop'):
    '<p>'+orders+' orders left · Tap a blue keep to change source.</p><div class="routes">'+destinations+'</div>')+
    (raised&&press<0?btn('End round →','end',false,!orders?'gold':'quiet'):'')
}
function allocation(){
  const winter=mode==='watch'
  const left=budget-sum(mine)
  return '<h2>'+left+(winter?' guards left':' gold left')+'</h2><p>'+
    (winter?(scouted?'Ambush +2 at '+towers[surprise]+'. ':'Safe from ambush · '+towers[safe]+'. One other faces +2. ')+
      'Fire adds two defence ('+fire+' left). '+(scouted?'':btn('Send raven · '+scouts,'scout',!scouts)):
    bot+' favours '+names[prizes[focus]]+'. Bank up to two gold.<br>Mandate +4 · Hold '+mandate.map(i=>names[i]).join(' and ')+'.')+'</p>'+
    mine.map((n,i)=>'<div class="bid"><div><b>'+(winter?towers[i]:names[prizes[i]])+'</b><small>'+
      (winter?'Threat '+threat[i]+' · Rival '+theirs[i]:(3-i)+' ♛ · '+['Open',you,bot][owner[prizes[i]]])+'</small></div>'+
      (winter?btn(focus===i?'Lit':'Fire','fire '+i,!fire,focus===i?'lit':''):'')+
      btn('−','sub '+i,!n)+'<strong>'+n+'</strong>'+btn('+','add '+i,!left)+'</div>').join('')+
      btn(winter?'Hold the Wall':'Reveal bids','resolve',false,'gold')
}
function render(){
  const road=mode==='road',winter=mode==='watch'
  $('round').textContent=(road?'Round ':winter?'Night ':'Council ')+round+' / '+limit
  $('mine').textContent=road?held(1):points[0]
  $('enemy').textContent=road?held(2):points[1]
  $('unit').textContent=road?'Keeps':winter?'Glory':'Crowns'
  $('progress').style.width=(round/limit*100)+'%'
  $('subtitle').textContent=winter?'Breaches '+cracks+' / 3':road?'Most keeps wins':'Ten councils'
  $('events').textContent=info
  $('events').hidden=!info
  $('actions').innerHTML=outcome?'<h2>'+outcome+'</h2>'+btn('Play again','restart',false,'gold')+'<a href="index.html">Choose another trial →</a>':
    recap?'<h2>'+(road?'The enemy moved':winter?'Night report':'Bids revealed')+'</h2>'+btn('Continue →','next',false,'gold'):
    road?roadPanel():allocation()
  map()
}
document.body.innerHTML=`<header><a href="index.html">‹ Trials</a><strong>THE IRON THRONE · ${num}</strong>
<button data-do="restart">Restart</button></header>
<main><section class="land"><div id="map"></div><div class="caption"><span id="round"></span><span id="subtitle"></span></div><div id="progress"></div></section>
<section class="desk"><h1>${title}</h1><div class="score"><img src="${art}portraits/thrones/${hero}.webp" alt=""><span>${you}<small>You</small></span>
<b id="mine"></b><small id="unit"></small><b id="enemy"></b><span>${bot}<small>Bot</small></span><img src="${art}portraits/thrones/${rival}.webp" alt=""></div>
<p class="intro">${intro}</p><details><summary>How to play</summary><p>${rules}</p></details>
<div role="status" id="events"></div><div id="actions"></div></section></main>`
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-do]')
  if(!button||button.disabled)return
  const [action,id]=button.dataset.do.split(' ')
  act(action,Number(id))
})
start()
