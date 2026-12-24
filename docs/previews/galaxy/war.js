'use strict'
// World indices follow the painted campaign map.
const names=['Terra','Mars','Cthonia','Tallarn','Inwit','Fenris','Macragge','Baal','Istvaan','Olympia','Bodt','Barbarus','Cadia','Hesperax','Vorlanth','Morvane','Prospero','Nuceria','Signus','Davin','Beta-Garmon','Molech','Iax','Calth']
const coords=[[48,48],[57,62],[38,62],[59,38],[44,26],[28,15],[91,51],[74,80],[24,73],[12,50],[47,86],[8,29],[23,32],[43,8],[60,12],[27,47],[7,71],[34,88],[61,89],[69,61],[71,37],[79,14],[91,29],[85,69]]
const links=[[0,1,2,3,4],[1,2,3,10,19],[2,4,8,10,15,17],[3,4,14,20],[4,5,13,14,15],[5,12,13],[6,22,23,20],[7,18,19,23],[8,9,15,16,17],[9,11,12,15,16],[10,17,18],[11,12],[12,15],[13,14],[14,20,21],[15,16],[19,18,20,23],[20,21,22],[21,22]]
const adj=names.map(()=>[])
for(const [a,...rest] of links)for(const b of rest){adj[a].push(b);adj[b].push(a)}
const forces=['Traitors','Loyalists'], gates=[1,2,3,4], prizes=[1,12,20,21]
const roster=[
 ['Sons of Horus',8,6,'Once per war, add 4 to an attack. If this Legion breaks, the war ends.','XVI'],
 ['Iron Warriors',9,5,'Siege guns add 2 against forts and Terra.','IV'],
 ['World Eaters',10,5,'Gain 2 when attacking another Legion.','XII'],
 ['Death Guard',11,5,'Ignore the first loss of troops in each round.','XIV'],
 ['Imperial Fists',4,5,'Add 2 on defense, including at Terra.','VII'],
 ['Space Wolves',5,5,'Gain 2 when attacking another Legion.','VI'],
 ['Ultramarines',6,6,'Muster one extra unit, even when cut off.','XIII'],
 ['Blood Angels',7,5,'Fly two lanes, even across hostile worlds.','IX']
]
const tactics=[
 ['Broadside','Add 3 to an attack.',1],['Shock troops','Add 5. Lose 1 unit even on a win.',1],
 ['Medicae','Restore 2 before the battle.',1],['Flanking run','Add 2 per adjacent friendly world, up to 6.',2],
 ['Shield wall','Lose no troops if repelled.',0],['Sabotage','Strip entrenchment and remove 3 defense.',1]
]
const tech=[
 ['Void shields','All Legions gain 1 defense.'],
 ['Siege trains','Add 2 against undefended worlds and Terra.'],
 ['Field hospitals','Muster one extra unit.'],
 ['Logistics','Gain 1 extra supply each round.'],
 ['Coordinated fire','Double the bonus from nearby Legions.'],
 ['Veterans','All attacks gain 1.']
]
const events=[
 ['Clear skies','All lanes are open.'],
 ['Warp surge','All Legions can cross two lanes, even over enemy worlds.'],
 ['Solar eclipse','Defenders lose 2 strength across the galaxy.'],
 ['Convoy day','Both sides receive 2 extra supply.'],
 ['Entrenched lines','Every defended world gains 1 defense.'],
 ['Blood tide','Winning by 4 or more deals an extra casualty to a defending Legion.'],
 ['Quiet foundries','Mustering costs no supply.']
]
const pick=arr=>arr[Math.floor(Math.random()*arr.length)]
const dice=()=>1+Math.floor(Math.random()*6)
const other=s=>1-s
const distinct=a=>[...new Set(a)]
let g
function note(msg){g.log.unshift([g.r,msg])}
function units(s){return g.u.filter(u=>u.n>0&&u.s===s)}
function here(w,s){return units(s).filter(u=>u.w===w)}
function owned(s){return names.map((_,i)=>i).filter(w=>g.owner[w]===s)}
function has(s,t){return g.mods[s].includes(t)}
function networks(s){
 let q=roster.map(a=>a[1]).filter(w=>g.owner[w]===s)
 if(s===1)q.push(0)
 for(const w of q)for(const j of adj[w])if(g.owner[j]===s&&!q.includes(j))q.push(j)
 return q
}
function dist(a,b,side=-1){
 let q=[a],d={[a]:0}
 for(const w of q){
 if(w===b)return d[w]
 for(const j of adj[w])if(d[j]===undefined&&(side<0||g.owner[j]===side)){q.push(j);d[j]=d[w]+1}
 }
 return 99
}
function draw(s){
 let deck=g.deck[s]
 if(!deck.length)deck.push(...tactics.map((_,i)=>i))
 g.hand[s].push(deck.splice(Math.floor(Math.random()*deck.length),1)[0])
}
function start(side=0,level=0){
 g={side,level,r:1,owner:names.map(()=>-1),u:roster.map(([name,w,n],id)=>({name,id,w,n,max:n+2,s:id<4?0:1,done:false})),
 stock:[4,4],mods:[[],[]],hand:[[],[]],deck:[[],[]],fort:[],hp:6,chaos:0,command:true,log:[],plans:[],won:null,phase:'orders',stats:[0,0],report:[],event:0}
 g.u.forEach(u=>g.owner[u.w]=u.s)
 g.owner[0]=1
 for(const s of [0,1])for(let i=0;i<3;i++)draw(s)
 note('The rebellion begins. Two of the four gates must fall to open Terra.')
 begin()
}
function end(s,why){g.won=s;g.reason=why;g.phase='end';note(why)}
function check(){
 if(!g.u[0].n)return end(1,'The Sons of Horus have broken.')
 if(!units(1).length)return end(0,'The last Loyalist Legion has fallen.')
 if(g.hp<=0)end(0,'The Imperial Palace has fallen.')
}
function gateCount(){return gates.filter(w=>g.owner[w]===0).length}
function reachable(u){
 let list=adj[u.w].slice()
 for(const j of adj[u.w]){
 if(g.event===1||u.id===7||g.owner[j]===u.s)list.push(...adj[j])
 }
 return distinct(list).filter(w=>w!==u.w&&(w!==0||u.s===1||gateCount()>=2))
}
function price(u){return g.event===6?0:1}
function recovery(u){return (networks(u.s).includes(u.w)?2:1)+Number(has(u.s,2))+Number(u.id===6)}
function nearby(s,w,exclude){
 return Math.min(2,units(s).filter(u=>u.id!==exclude&&(u.w===w||adj[w].includes(u.w))).length)*(has(s,4)?2:1)
}
function matchup(u,w,o={}){
 let s=u.s,d=g.owner[w],foes=here(w,1-s).sort((a,b)=>b.n-a.n),guard=foes[0]
 const cost=o.gift&&[6,12].includes(g.chaos+2)?1:0
 const n=Math.max(1,Math.min(u.max,u.n+(o.card===2?2:0))-cost)
 let atk={Troops:n},def={}
 if(guard)def[guard.name]=guard.n
 else def.Garrison=w===0?6:d<0?(prizes.includes(w)?4:2):3
 if(w===0&&guard)def.Palace=2
 if(w===0&&g.r<5)def.Aegis=2
 if(guard?.id===4)def.Bastion=2
 if(d>=0){
 def.Support=nearby(d,w,guard?.id)
 if(g.fort.includes(w)&&o.card!==5)def.Entrenched=3
 if(has(d,0))def.Shields=1
 if(g.event===4)def.Lines=1
 if(d!==g.side)def.Difficulty=g.level
 }
 if(g.event===2)def.Eclipse=-2
 if(u.s!==g.side)atk.Difficulty=g.level
 atk.Support=nearby(s,w,u.id)
 if(!networks(s).includes(u.w))atk.Isolated=-2
 if((!guard||w===0)&&u.id===1)atk.Artillery=2
 if((!guard||w===0)&&has(s,1))atk.Siege=2
 if(has(s,5))atk.Veterans=1
 if(guard&&[2,5].includes(u.id))atk.Hunt=2
 if(o.command)atk.Command=4
 if(o.gift)atk.Chaos=4
 if(o.card===0)atk.Broadside=3
 if(o.card===1)atk.Shock=5
 if(o.card===3)atk.Flank=Math.min(6,2*adj[w].filter(j=>g.owner[j]===s).length)
 if(o.card===5)def.Sabotage=-3
 const sum=a=>Object.values(a).reduce((x,y)=>x+y,0)
 const a=sum(atk),b=sum(def)
 return {guard,atk,def,a,b,odds:odds(a-b)}
}
const distribution=[1,2,3,4,5,6,5,4,3,2,1]
function odds(diff){
 let wins=0
 distribution.forEach((x,i)=>distribution.forEach((y,j)=>{if(i+diff>j)wins+=x*y}))
 return Math.round(wins*100/1296)
}
function hurt(u,amount){
 if(u.id===3&&!u.saved){u.saved=true;return}
 u.n=Math.max(0,u.n-amount)
}
function rout(u,w){
 const choices=owned(u.s).filter(j=>j!==w)
 if(!choices.length){u.n=0;return}
 choices.sort((a,b)=>dist(w,a)-dist(w,b)||here(a,u.s).length-here(b,u.s).length)
 u.w=choices[0];u.done=true
}
function order(id,w,kind='move',o={}){
 const u=g.u[id],s=u.s,d=g.owner[w],from=u.w
 if(g.won!==null||u.done||!u.n)return
 let msg='',battle=null
 if(kind==='muster'){
 if(g.stock[s]<price(u)||u.n>=u.max)return
 g.stock[s]-=price(u)
 const up=Math.min(u.max-u.n,recovery(u));u.n+=up
 msg=u.name+' raised '+up+' at '+names[from]+'.'
 }else if(kind==='dig'){
 if(!g.fort.includes(from))g.fort.push(from)
 msg=u.name+' entrenched at '+names[from]+'.'
 }else if(kind==='move'&&reachable(u).includes(w)){
 if(d===s){u.w=w;msg=u.name+' redeployed to '+names[w]+'.'}
 else{
 let {guard,a,b,atk,def}=matchup(u,w,o)
 if(o.card!=null){
 const ix=g.hand[s].indexOf(o.card)
 if(ix<0||g.stock[s]<tactics[o.card][2])return
 g.stock[s]-=tactics[o.card][2];g.hand[s].splice(ix,1)
 if(o.card===2)u.n=Math.min(u.max,u.n+2)
 if(o.card===5)g.fort=g.fort.filter(j=>j!==w)
 }
 if(o.command)g.command=false
 if(o.gift){
 g.chaos+=2
 if([6,12].includes(g.chaos)){
 units(0).forEach(v=>v.n=Math.max(1,v.n-1))
 note('The warp takes one troop from every Traitor Legion above one strength.')
 }
 }
 const ar=[dice(),dice()],dr=[dice(),dice()],margin=a+ar[0]+ar[1]-b-dr[0]-dr[1],win=margin>0
 battle={ar,dr,a,b,win,atk,def}
 const old=u.n,oldGuard=guard?.n
 const facts=[]
 if(win){
 g.stats[s]++
 if(guard){
 hurt(guard,1+Number(g.event===5&&margin>=4))
 if(guard.n)rout(guard,w)
 facts.push(guard.name+(guard.n?' lost '+(oldGuard-guard.n)+' and withdrew to '+names[guard.w]+'.':' broke.'))
 }
 g.fort=g.fort.filter(j=>j!==w)
 if(w===0){g.hp=Math.max(0,g.hp-1);facts.push(g.hp+' palace integrity remains.')}
 if((w!==0||!g.hp)&&!here(w,1-s).length){
 u.w=w;g.owner[w]=s;facts.push(names[w]+' captured.')
 if(prizes.includes(w)){g.stock[s]+=2;facts.push('Seized 2 supply.')}
 }else if(w!==0)facts.push('Another Legion still holds the world.')
 }else if(o.card!==4)hurt(u,1)
 if(o.card===1&&u.n)hurt(u,1)
 if(u.n!==old||!win)facts.push(u.n?u.name+' lost '+(old-u.n)+' troops.':u.name+' broke.')
 msg=u.name+' '+(win?'won':'was repelled')+' at '+names[w]+' ('+(a+ar[0]+ar[1])+'–'+(b+dr[0]+dr[1])+'). '+facts.join(' ')
 }
 }else return
 u.done=true;note(msg);check()
 return {msg,battle,from,w,id}
}


function income(s){return 1+Number(has(s,3))+prizes.filter(w=>networks(s).includes(w)).length}
function begin(){
 g.event=g.r===1?0:pick(events.map((_,i)=>i).filter(i=>i!==g.event))
 g.u.forEach(u=>{u.done=false;u.saved=false})
 for(const s of [0,1]){
 if(g.r>1){
 g.stock[s]=Math.min(12,g.stock[s]+income(s)+(g.event===3?2:0))
 while(g.hand[s].length<3)draw(s)
 }
 }
 const bot=1-g.side
 if([3,7,11].includes(g.r)){
 const left=s=>tech.map((_,i)=>i).filter(i=>!has(s,i))
 g.mods[bot].push(pick(left(bot)))
 g.choices=[]
 while(g.choices.length<3)g.choices.push(pick(left(g.side).filter(i=>!g.choices.includes(i))))
 }
 if(g.r%3===1){
 const candidates=names.map((_,i)=>i).filter(w=>w>0&&g.owner[w]!==g.side&&units(g.side).some(u=>dist(w,u.w)<=2))
 g.contract=candidates.length?pick(candidates):null
 }
 g.plans=plan(bot)
 g.phase='orders'
 note(events[g.event][0]+'. '+events[g.event][1])
}
function choose(i){
 if(!g.choices?.includes(i))return
 g.mods[g.side].push(i);g.choices=null;note('Doctrine adopted • '+tech[i][0]+'.')
}
function plan(s){
 const planned=[],reserved=[]
 for(const u of units(s)){
 let best={id:u.id,kind:'dig',w:u.w,value:u.w===0?14:2,from:u.w}
 function bid(w,kind,value){
 if(value>best.value)best={id:u.id,kind,w,value,from:u.w}
 }
 if(u.n<=u.max-2&&g.stock[s]>=price(u))bid(u.w,'muster',u.n<=2?140:u.n<=3?41:10)
 for(const w of reachable(u)){
 let d=g.owner[w],val=Math.random()*6
 const gate=gates.includes(w),friends=here(w,s).length
 if(d===s){
 const goal=s?g.u[0].w:0
 val+=7*(dist(u.w,goal)-dist(w,goal))-friends*5
 if(s&&w===0&&gateCount()>=1&&!friends)val+=22
 if(!s&&gate&&gateCount()>=2)val+=12
 if(!s&&u.w!==0&&gates.includes(u.w)&&gateCount()>=2)val-=25
 }else{
 let odds=matchup(u,w).odds
 val+=10+odds*.31
 if(prizes.includes(w))val+=6
 if(guarded(w,1-s))val+=7
 if(gate)val+=18
 if(!s)val+=9*(dist(u.w,0)-dist(w,0))
 if(!s&&w===0)val+=55
 if(s&&w===g.u[0].w)val+=13
 if(s&&d===0)val+=12
 if(odds<16)val-=17
 }
 if(w!==0&&reserved.includes(w))val-=20
 bid(w,'move',val)
 }
 reserved.push(best.w);planned.push(best)
 }
 return planned
}
function guarded(w,s){return here(w,s).length>0}
function enemyTurn(){
 const s=1-g.side
 g.report=[]
 for(const p of g.plans){
 if(g.won!==null)break
 const u=g.u[p.id]
 if(!u.n||u.done){g.report.push({msg:u.name+' could not carry out its orders.'});continue}
 let o={}
 if(p.kind==='move'&&g.owner[p.w]!==s){
 const odds=matchup(u,p.w).odds
 if(odds<79||p.w===0){
 const card=g.hand[s].filter(k=>tactics[k][2]<=g.stock[s]).sort((a,b)=>matchup(u,p.w,{card:b}).a-matchup(u,p.w,{card:a}).a)[0]
 if(card!=null)o.card=card
 if(!s&&u.id===0&&g.command){o.command=true}
 else if(!s&&g.chaos<12&&(p.w===0||odds<39))o.gift=true
 }
 }
 const r=order(p.id,p.w,p.kind,o)||order(p.id,u.w,'dig')
 if(r)g.report.push(r)
 }
 if(g.won!==null)return
 if(g.r===14)return end(1,'The relief fleets have reached Terra.')
 if(g.contract!=null&&g.owner[g.contract]===g.side){
 const text=names[g.contract]+' secured. +3 supply and a bonus tactic.'
 g.stock[g.side]+=3;draw(g.side);g.contract=null;note(text);g.report.push({msg:text})
 }
 g.fort=g.fort.filter(w=>g.owner[w]!==g.side)
 g.r++;begin();g.phase='brief'
}
function finishRound(){
 g.fort=g.fort.filter(w=>g.owner[w]===g.side)
 enemyTurn()
}
function legalGift(u){return !u.s&&g.chaos<12}
function duel(){
 if(g.wager||g.side!==1||!gates.includes(g.u[0].w)||!here(0,1).some(u=>!u.done))return
 g.wager=true
 const roll=n=>Array.from({length:n},dice),a=roll(4),b=roll(3+Math.floor(g.chaos/3))
 const sum=v=>v.reduce((x,y)=>x+y,0)
 end(sum(a)>sum(b)?1:0,'The final duel. Terra rolled '+a.join(' + ')+' = '+sum(a)+'. The Warmaster rolled '+b.join(' + ')+' = '+sum(b)+'. Ties favor the Warmaster.')
}


// Three one-time campaign decisions, resolved before issuing the round's orders.
function dilemma(){
 const s=g.side,weak=units(s).filter(u=>u.n<u.max).sort((a,b)=>a.n-b.n)[0]
 const enemy=units(1-s).sort((a,b)=>a.n-b.n)[0]
 const take=n=>()=>{g.stock[s]+=n}
 const card=()=>draw(s)
 const reserve=['Salvage the wrecks','Recover 3 supply.',take(3)]
 if(g.r===4)return ['The lost convoy','A convoy emerges from the warp under fire. Your escorts have time for one rescue.',
 weak?['Rescue the survivors','Send up to 3 troops to the '+weak.name+' at '+names[weak.w]+'.',()=>{weak.n=Math.min(weak.max,weak.n+3)}]:['Recover the codes','Draw two tactics.',()=>{card();card()}],
 reserve]
 if(g.r===8)return ['The silent fleet','Your scouts have found the enemy command frequency. You can use it once before they switch channels.',
 ['Forge a retreat order','Cancel the next order of the '+enemy.name+' at '+names[enemy.w]+'.',()=>{enemy.done=true}],
 ['Steal their battle plans','Draw two tactics and gain 1 supply.',()=>{card();card();take(1)()}]]
 if(g.r===12)return ['The last reserve','Your commanders await orders for the last uncommitted squadrons.',
 s?['Shield the palace','Restore one broken seal, up to six. Fortify Terra for this round.',()=>{g.hp=Math.min(6,g.hp+1);if(!g.fort.includes(0))g.fort.push(0)}]:
 ['Send the reserve to Terra','Break one seal if you hold two gates. The final seal still needs an assault.',()=>{g.hp=Math.max(1,g.hp-1)},gateCount()<2||g.hp===1],
 ['Reinforce the front','Restore one troop to each surviving Legion, up to its cap.',()=>units(s).forEach(u=>u.n=Math.min(u.max,u.n+1))]]
}


